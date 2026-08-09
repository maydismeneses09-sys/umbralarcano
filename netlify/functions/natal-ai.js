const { createClient } = require("@supabase/supabase-js");

const HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json",
};

const CONFIG = {
  supabaseUrl: process.env.SUPABASE_URL,
  supabaseKey:
    process.env.SUPABASE_SERVICE_KEY ||
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.SUPABASE_ANON_KEY,

  groqApiKey: process.env.GROQ_API_KEY,
  groqModel: process.env.GROQ_MODEL || "llama-3.3-70b-versatile",
};

const PRODUCTO_NATAL = "analisis_natal_profundo";
const supabase = createSupabaseClient();

exports.handler = async function handler(event) {
  const startedAt = Date.now();

  try {
    if (event.httpMethod === "OPTIONS") {
      return response(200, { ok: true });
    }

    if (event.httpMethod !== "POST") {
      return response(405, {
        ok: false,
        error: "METHOD_NOT_ALLOWED",
        message: "Solo se permite POST.",
      });
    }

    assertEnvironment();

    const input = parseBody(event.body);
    const payload = normalizeInput(input);

    validateBirthData(payload);

    const profile = buildNatalProfile(payload);

    if (payload.tipo_lectura === "profundo") {
      return await handleDeepReading({
        payload,
        profile,
        startedAt,
      });
    }

    return await handleBasicReading({
      payload,
      profile,
      startedAt,
    });
  } catch (error) {
    console.error("[natal-ai-error]", error);

    return response(error.statusCode || 500, {
      ok: false,
      error: error.code || "INTERNAL_ERROR",
      message: error.publicMessage || "No se pudo generar la lectura natal.",
    });
  }
};

function createSupabaseClient() {
  if (!CONFIG.supabaseUrl || !CONFIG.supabaseKey) {
    return null;
  }

  return createClient(CONFIG.supabaseUrl, CONFIG.supabaseKey, {
    auth: {
      persistSession: false,
    },
  });
}

function assertEnvironment() {
  if (!CONFIG.supabaseUrl) {
    throw appError(500, "MISSING_SUPABASE_URL", "Falta SUPABASE_URL.");
  }

  if (!CONFIG.supabaseKey) {
    throw appError(500, "MISSING_SUPABASE_KEY", "Falta SUPABASE_SERVICE_KEY.");
  }

  if (!supabase) {
    throw appError(
      500,
      "SUPABASE_CLIENT_NOT_READY",
      "Cliente Supabase no inicializado."
    );
  }
}

function parseBody(rawBody) {
  if (!rawBody) {
    throw appError(400, "EMPTY_BODY", "El cuerpo de la solicitud está vacío.");
  }

  try {
    return JSON.parse(rawBody);
  } catch {
    throw appError(400, "INVALID_JSON", "El cuerpo no es un JSON válido.");
  }
}

function normalizeInput(input) {
  const tipoLectura = String(
    input.tipo_lectura ||
      input.tipoLectura ||
      input.tipo ||
      "basica"
  )
    .trim()
    .toLowerCase();

  return {
    nombre: cleanText(input.nombre || input.name || ""),
    fecha_nacimiento: cleanText(
      input.fecha_nacimiento ||
        input.fechaNacimiento ||
        input.fecha ||
        input.birth_date ||
        ""
    ),
    hora_nacimiento: cleanText(
      input.hora_nacimiento ||
        input.horaNacimiento ||
        input.hora ||
        input.birth_time ||
        ""
    ),
    lugar_nacimiento: cleanText(
      input.lugar_nacimiento ||
        input.lugarNacimiento ||
        input.lugar ||
        input.ciudad ||
        input.place ||
        ""
    ),
    pregunta: cleanText(input.pregunta || input.enfoque || input.question || ""),
    enfoque: cleanText(input.enfoque || input.pregunta || ""),
    paypal_order_id: cleanText(
      input.paypal_order_id ||
        input.paypalOrderId ||
        input.orderID ||
        input.order_id ||
        ""
    ),
    tipo_lectura: tipoLectura === "profundo" ? "profundo" : "basica",
    sesion_id: cleanText(input.sesion_id || input.session_id || ""),
  };
}

function validateBirthData(payload) {
  if (!payload.fecha_nacimiento) {
    throw appError(
      400,
      "MISSING_BIRTH_DATE",
      "Ingresa tu fecha de nacimiento."
    );
  }

  if (!isValidDate(payload.fecha_nacimiento)) {
    throw appError(
      400,
      "INVALID_BIRTH_DATE",
      "La fecha de nacimiento no es válida."
    );
  }

  if (payload.tipo_lectura === "profundo" && !payload.paypal_order_id) {
    throw appError(
      400,
      "MISSING_PAYPAL_ORDER_ID",
      "Falta paypal_order_id para generar el análisis profundo."
    );
  }
}

async function handleBasicReading({ payload, profile, startedAt }) {
  const texto = buildBasicNatalText(payload, profile);

  const consulta = await saveNatalConsulta({
    payload,
    profile,
    tipoLectura: "basica",
    productoId: null,
    paypalOrderId: null,
  });

  const interpretacion = await saveNatalInterpretation({
    consultaId: consulta.id,
    proveedorIa: "local",
    modelo: "calumira_natal_basico_v4",
    prompt:
      "Lectura natal básica generada con reglas simbólicas locales, tono Calumira y respuesta al enfoque del consultante.",
    respuesta: texto,
    tokens: null,
    duracionMs: Date.now() - startedAt,
    metadata: {
      tipo_lectura: "basica",
      signo_solar: profile.signo.name,
      numero_vida: profile.numerologia.numeroVida,
      numero_anio_personal: profile.numerologia.anioPersonal,
      pregunta: payload.pregunta || null,
    },
  });

  return response(200, {
    ok: true,
    etapa: "natal_basic_generated_v4",
    consulta_id: consulta.id,
    tipo_lectura: "basica",
    natal: publicNatalProfile(profile),
    interpretacion: {
      id: interpretacion.id,
      modelo: interpretacion.modelo,
      texto,
      duracion_ms: interpretacion.duracion_ms,
    },
  });
}

async function handleDeepReading({ payload, profile, startedAt }) {
  assertGroqEnvironment();

  const pago = await validateNatalPayment(payload.paypal_order_id);

  const prompt = buildDeepNatalPrompt(payload, profile);

  const aiResult = await callGroq(prompt);

  const consulta = await saveNatalConsulta({
    payload,
    profile,
    tipoLectura: "profundo",
    productoId: PRODUCTO_NATAL,
    paypalOrderId: payload.paypal_order_id,
  });

  const interpretacion = await saveNatalInterpretation({
    consultaId: consulta.id,
    proveedorIa: "groq",
    modelo: aiResult.modelo,
    prompt,
    respuesta: aiResult.texto,
    tokens: aiResult.tokens,
    duracionMs: Date.now() - startedAt,
    metadata: {
      tipo_lectura: "profundo",
      producto_id: PRODUCTO_NATAL,
      pago_id: pago.id,
      paypal_order_id: payload.paypal_order_id,
      signo_solar: profile.signo.name,
      regente: profile.signo.ruler,
      elemento: profile.signo.element,
      modalidad: profile.signo.modality,
      polaridad: profile.signo.polarity,
      casa_natural: profile.signo.naturalHouse,
      numero_vida: profile.numerologia.numeroVida,
      numero_anio_personal: profile.numerologia.anioPersonal,
      pregunta: payload.pregunta || null,
      formato: "pantalla_pdf",
    },
  });

  await markPaymentAsUsed({
    paypalOrderId: payload.paypal_order_id,
    natalConsultaId: consulta.id,
    previousMetadata: pago.metadata,
  });

  return response(200, {
    ok: true,
    etapa: "natal_deep_generated_v2",
    consulta_id: consulta.id,
    tipo_lectura: "profundo",
    producto_id: PRODUCTO_NATAL,
    pago: {
      id: pago.id,
      estado: pago.estado,
      producto_id: pago.producto_id,
      paypal_order_id: pago.paypal_order_id,
      paypal_capture_id: pago.paypal_capture_id,
    },
    natal: publicNatalProfile(profile),
    interpretacion: {
      id: interpretacion.id,
      modelo: interpretacion.modelo,
      texto: aiResult.texto,
      tokens: aiResult.tokens,
      duracion_ms: interpretacion.duracion_ms,
    },
  });
}

function assertGroqEnvironment() {
  if (!CONFIG.groqApiKey) {
    throw appError(500, "MISSING_GROQ_API_KEY", "Falta GROQ_API_KEY.");
  }
}

async function validateNatalPayment(paypalOrderId) {
  const { data, error } = await supabase
    .from("pagos")
    .select("*")
    .eq("paypal_order_id", paypalOrderId)
    .single();

  if (error || !data) {
    console.error("[natal-payment-not-found]", error);

    throw appError(
      404,
      "PAYMENT_NOT_FOUND",
      "No se encontró el pago asociado a esta orden."
    );
  }

  if (data.estado !== "aprobado") {
    throw appError(
      402,
      "PAYMENT_NOT_APPROVED",
      "El pago todavía no aparece aprobado."
    );
  }

  if (data.producto_id !== PRODUCTO_NATAL) {
    throw appError(
      400,
      "INVALID_PRODUCT_PAYMENT",
      "Este pago no corresponde al Análisis Natal Profundo."
    );
  }

  if (data.natal_consulta_id) {
    throw appError(
      409,
      "PAYMENT_ALREADY_USED",
      "Este pago ya fue utilizado para generar un análisis natal."
    );
  }

  return data;
}

async function saveNatalConsulta({
  payload,
  profile,
  tipoLectura,
  productoId,
  paypalOrderId,
}) {
  const insertPayload = {
    nombre: payload.nombre || null,
    fecha_nacimiento: payload.fecha_nacimiento,
    hora_nacimiento: payload.hora_nacimiento || null,
    lugar_nacimiento: payload.lugar_nacimiento || null,

    pregunta: payload.pregunta || null,
    enfoque: payload.enfoque || null,
    tipo_lectura: tipoLectura,

    signo_solar: profile.signo.name,
    elemento: profile.signo.element,
    modalidad: profile.signo.modality,
    numero_vida: profile.numerologia.numeroVida,

    producto_id: productoId,
    paypal_order_id: paypalOrderId,
    sesion_id: payload.sesion_id || null,

    datos: {
      perfil: profile,
      version: "calumira_natal_v4",
    },
  };

  const { data, error } = await supabase
    .from("natal_consultas")
    .insert(insertPayload)
    .select()
    .single();

  if (error) {
    console.error("[natal-consulta-insert-error]", error);

    throw appError(
      500,
      "NATAL_CONSULTA_INSERT_FAILED",
      "No se pudo guardar la consulta natal."
    );
  }

  return data;
}

async function saveNatalInterpretation({
  consultaId,
  proveedorIa,
  modelo,
  prompt,
  respuesta,
  tokens,
  duracionMs,
  metadata,
}) {
  const { data, error } = await supabase
    .from("natal_interpretaciones")
    .insert({
      consulta_id: consultaId,
      proveedor_ia: proveedorIa,
      modelo,
      prompt,
      respuesta,
      tokens,
      duracion_ms: duracionMs,
      metadata,
    })
    .select()
    .single();

  if (error) {
    console.error("[natal-interpretacion-insert-error]", error);

    throw appError(
      500,
      "NATAL_INTERPRETATION_INSERT_FAILED",
      "No se pudo guardar la interpretación natal."
    );
  }

  return data;
}

async function markPaymentAsUsed({
  paypalOrderId,
  natalConsultaId,
  previousMetadata,
}) {
  const metadata =
    previousMetadata && typeof previousMetadata === "object"
      ? previousMetadata
      : {};

  const { error } = await supabase
    .from("pagos")
    .update({
      natal_consulta_id: natalConsultaId,
      metadata: {
        ...metadata,
        natal_consulta_id: natalConsultaId,
        natal_generado: true,
        natal_generated_at: new Date().toISOString(),
      },
      updated_at: new Date().toISOString(),
    })
    .eq("paypal_order_id", paypalOrderId);

  if (error) {
    console.error("[natal-payment-update-error]", error);

    throw appError(
      500,
      "PAYMENT_NATAL_UPDATE_FAILED",
      "No se pudo asociar el pago al análisis natal."
    );
  }
}

async function callGroq(prompt) {
  const groqResponse = await fetch(
    "https://api.groq.com/openai/v1/chat/completions",
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${CONFIG.groqApiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: CONFIG.groqModel,
        temperature: 0.68,
        max_tokens: 2800,
        messages: [
          {
            role: "system",
            content:
              "Eres el motor astrológico simbólico de Calumira. Escribes en español con tono profundo, claro, elegante y directo. Tu estilo no es académico ni genérico. No usas frases vacías como 'sigue tu corazón', 'parece que', 'podemos ver', 'querida' o 'conecta con los demás' de forma repetitiva. Respondes el enfoque concreto de la persona sin inventar hechos verificables ni afirmar destinos absolutos. No das asesoría médica, legal, financiera ni psicológica. No mencionas sistemas internos, IA, Groq, Supabase ni PayPal.",
          },
          {
            role: "user",
            content: prompt,
          },
        ],
      }),
    }
  );

  if (!groqResponse.ok) {
    const errorText = await groqResponse.text();
    console.error("[groq-natal-error]", errorText);

    throw appError(
      502,
      "GROQ_REQUEST_FAILED",
      "No se pudo generar el análisis natal."
    );
  }

  const data = await groqResponse.json();
  const texto = data?.choices?.[0]?.message?.content?.trim();

  if (!texto) {
    console.error("[groq-natal-empty]", data);

    throw appError(
      502,
      "GROQ_EMPTY_RESPONSE",
      "El motor no devolvió una interpretación."
    );
  }

  return {
    texto,
    modelo: data.model || CONFIG.groqModel,
    tokens: data?.usage?.total_tokens || null,
  };
}

function buildNatalProfile(payload) {
  const signo = getSunSign(payload.fecha_nacimiento);
  const numerologia = buildNumerology(payload.fecha_nacimiento);
  const birthParts = getBirthParts(payload.fecha_nacimiento);

  return {
    nombre: payload.nombre || "Consultante",
    fecha_nacimiento: payload.fecha_nacimiento,
    hora_nacimiento: payload.hora_nacimiento || null,
    lugar_nacimiento: payload.lugar_nacimiento || null,
    signo,
    numerologia,
    birthParts,
  };
}

function publicNatalProfile(profile) {
  return {
    nombre: profile.nombre,
    fecha_nacimiento: profile.fecha_nacimiento,
    hora_nacimiento: profile.hora_nacimiento,
    lugar_nacimiento: profile.lugar_nacimiento,
    signo_solar: profile.signo.name,
    simbolo: profile.signo.symbol,
    elemento: profile.signo.element,
    modalidad: profile.signo.modality,
    regente: profile.signo.ruler,
    polaridad: profile.signo.polarity,
    casa_natural: profile.signo.naturalHouse,
    numero_vida: profile.numerologia.numeroVida,
    numero_anio_personal: profile.numerologia.anioPersonal,
  };
}

function buildBasicNatalText(payload, profile) {
  const signo = profile.signo;
  const numeroVida = profile.numerologia.numeroVida;
  const anioPersonal = profile.numerologia.anioPersonal;
  const enfoque = payload.pregunta || payload.enfoque || "";

  const enfoqueRespuesta = buildBasicFocusResponse({
    enfoque,
    signo,
    numeroVida,
    anioPersonal,
  });

  return `Visión inicial de ${profile.nombre}

Tu energía solar se expresa a través de ${signo.name} ${signo.symbol}: elemento ${signo.element.toLowerCase()}, modalidad ${signo.modality.toLowerCase()}, regencia de ${signo.ruler} y una forma particular de mirar, sentir y decidir.

${signo.basic}

Tu número de vida es ${numeroVida}. ${getLifePathMeaning(numeroVida)}

Tu año personal actual es ${anioPersonal}. ${getPersonalYearMeaning(anioPersonal)}

${enfoqueRespuesta}

Lo que tu mapa te pide mirar:
No necesitas forzar una respuesta inmediata. Necesitas observar qué se repite, qué te da paz, qué te consume y qué elección te devuelve centro.

Esta es una lectura inicial. Si quieres ir más hondo, el Análisis Natal Profundo abre misión, propósito, amor, karma, vocación, patrones repetitivos y ciclo actual.`;
}

function buildBasicFocusResponse({ enfoque, signo, numeroVida, anioPersonal }) {
  const cleanFocus = String(enfoque || "").trim();

  if (!cleanFocus) {
    return `Tu puerta de entrada:
Tu mapa muestra una energía que necesita dirección. No se trata solo de saber tu signo, sino de entender desde dónde decides, qué parte de ti está lista para madurar y qué ciclo se está abriendo ahora.`;
  }

  const lower = cleanFocus.toLowerCase();

  const isLove =
    lower.includes("amor") ||
    lower.includes("pareja") ||
    lower.includes("casar") ||
    lower.includes("casarme") ||
    lower.includes("matrimonio") ||
    lower.includes("relación") ||
    lower.includes("relacion") ||
    lower.includes("vínculo") ||
    lower.includes("vinculo") ||
    lower.includes("me quiere") ||
    lower.includes("me ama");

  const isPurpose =
    lower.includes("propósito") ||
    lower.includes("proposito") ||
    lower.includes("misión") ||
    lower.includes("mision") ||
    lower.includes("camino") ||
    lower.includes("destino") ||
    lower.includes("vida");

  const isWork =
    lower.includes("trabajo") ||
    lower.includes("vocación") ||
    lower.includes("vocacion") ||
    lower.includes("carrera") ||
    lower.includes("dinero") ||
    lower.includes("negocio") ||
    lower.includes("profesión") ||
    lower.includes("profesion");

  if (isLove) {
    return `Sobre lo que preguntas:
“${cleanFocus}”.

Tu mapa no señala una persona con nombre y apellido. Señala el tipo de vínculo que puede sostenerte sin apagar tu fuerza.

Desde ${signo.name}, el amor no puede quedarse en lo tibio ni en lo superficial. Necesitas una conexión donde exista profundidad, lealtad emocional y verdad. Pero esa misma intensidad también te pide cuidado: no todo lo que se siente fuerte es necesariamente estable.

Tu número de vida ${numeroVida} muestra que el amor más importante para ti no es el que solo despierta deseo o ilusión, sino el que también te ayuda a crecer, expresarte y reconocerte con más claridad.

La señal no está en perseguir a alguien ni en esperar una promesa absoluta. La señal está en observar quién te ofrece reciprocidad, coherencia y paz. Si tienes que perder tu centro para sostener un vínculo, ese no es el camino que tu energía necesita.

En este ciclo personal ${anioPersonal}, el amor te pide mirar con honestidad: qué quieres construir, qué patrón ya no quieres repetir y qué tipo de persona realmente puede caminar contigo sin convertir la relación en lucha.`;
  }

  if (isPurpose) {
    return `Sobre lo que preguntas:
“${cleanFocus}”.

Tu propósito no aparece como una sola profesión, etiqueta o destino fijo. Aparece como una forma de usar tu energía.

Desde ${signo.name}, tu camino se fortalece cuando dejas de vivir en automático y empiezas a elegir desde profundidad. Tu mapa pide verdad, transformación y dirección interna.

Tu número de vida ${numeroVida} marca una forma natural de crecer y aportar. No viniste solo a cumplir tareas; viniste a darle forma a algo que tenga sentido para ti.

En este año personal ${anioPersonal}, la pregunta no es únicamente “qué debo hacer”, sino “qué parte de mí está lista para tomar el mando”. Si algo te expande pero te desordena, necesita estructura. Si algo te da seguridad pero te apaga, quizá ya cumplió su ciclo.`;
  }

  if (isWork) {
    return `Sobre lo que preguntas:
“${cleanFocus}”.

En trabajo y vocación, tu mapa pide intensidad con dirección. Desde ${signo.name}, necesitas sentir que lo que haces tiene profundidad, estrategia o capacidad de transformación.

Tu número de vida ${numeroVida} muestra que tus talentos no deben quedarse escondidos ni dispersos. Necesitan una vía concreta para expresarse, crecer y generar valor.

El año personal ${anioPersonal} indica que esta etapa pide visibilidad, movimiento creativo o una forma más auténtica de mostrar lo que sabes.

La clave no es elegir desde presión externa. La clave es preguntarte qué camino te permite usar mejor tu energía sin vaciarte por dentro.`;
  }

  return `Sobre lo que preguntas:
“${cleanFocus}”.

Tu mapa no entrega una sentencia cerrada, pero sí muestra una dirección. Desde ${signo.name}, esta situación debe mirarse con profundidad, no desde ansiedad ni impulso.

Tu número de vida ${numeroVida} habla del aprendizaje que se repite detrás de tus decisiones. El año personal ${anioPersonal} muestra el clima de este momento: una etapa donde ciertas señales empiezan a hacerse más visibles.

La pregunta de fondo es esta: ¿esto te acerca a tu centro o te aleja de ti? Si algo te drena, te confunde o te obliga a insistir demasiado, observa el patrón antes de tomar una decisión.`;
}

function buildDeepNatalPrompt(payload, profile) {
  const signo = profile.signo;
  const numerologia = profile.numerologia;

  return `
Genera un Análisis Natal Profundo para Calumira.

IMPORTANTE:
Esto es una lectura astrológica simbólica basada en signo solar, elemento, modalidad, regente simbólico, casa natural del signo, polaridad y numerología complementaria.
No afirmes que calculaste ascendente, casas reales, grados exactos, Luna exacta ni posiciones planetarias completas.
No expliques esta limitación dentro de la lectura. Solo evita afirmar cálculos que no existen.

Datos de nacimiento:
- Nombre: ${profile.nombre}
- Fecha de nacimiento: ${payload.fecha_nacimiento}
- Hora de nacimiento: ${payload.hora_nacimiento || "No indicada"}
- Lugar de nacimiento: ${payload.lugar_nacimiento || "No indicado"}
- Pregunta o enfoque personal: ${payload.pregunta || "No indicado"}

Base astrológica simbólica:
- Signo solar: ${signo.name}
- Símbolo: ${signo.symbol}
- Elemento: ${signo.element}
- Modalidad: ${signo.modality}
- Polaridad: ${signo.polarity}
- Regente tradicional/moderno: ${signo.ruler}
- Casa natural asociada: ${signo.naturalHouse}
- Arquetipo central: ${signo.archetype}
- Don principal: ${signo.gift}
- Sombra principal: ${signo.shadow}
- Amor y vínculos: ${signo.love}
- Deseo, acción y conflicto: ${signo.mars}
- Vocación simbólica: ${signo.vocation}
- Karma simbólico: ${signo.karma}
- Medicina del signo: ${signo.medicine}

Base numerológica complementaria:
- Número de vida: ${numerologia.numeroVida}
- Lectura del número de vida: ${getLifePathMeaning(numerologia.numeroVida)}
- Año personal actual: ${numerologia.anioPersonal}
- Lectura del año personal: ${getPersonalYearMeaning(numerologia.anioPersonal)}

Tono:
Escribe como Calumira: profundo, sobrio, elegante, directo y útil.
No escribas como informe académico.
No escribas como horóscopo genérico.
No repitas constantemente el signo, el elemento o el número de vida.
No uses relleno espiritual.
No uses “querida”, “parece que”, “podemos ver”, “es importante que” de forma repetitiva.
No uses frases tipo “sigue tu corazón” salvo que esté muy bien contextualizada.
Habla en segunda persona: tú, tu, te.
Cada sección debe aportar algo nuevo.

Reglas:
No afirmes destino fijo ni predicciones absolutas.
No prometas nombres exactos, fechas exactas, matrimonio seguro, embarazo, muerte, enfermedad, riqueza ni hechos verificables que no puedan saberse.
No des consejos médicos, legales, financieros ni psicológicos.
No uses terror, amenaza, culpa ni fatalismo al hablar de karma.
“Karma” debe entenderse como patrón repetitivo, memoria emocional, aprendizaje o dinámica que puede observarse y transformarse.
No menciones IA, sistemas, bases de datos, PayPal ni tecnología.

Si el enfoque trata sobre amor, pareja, matrimonio, “con quién me voy a casar”, vínculos o futuro sentimental:
- No inventes una persona específica.
- No prometas matrimonio.
- Describe el tipo de vínculo compatible con el mapa.
- Describe señales de madurez afectiva.
- Describe patrones de elección que debe revisar.
- Da orientación clara sobre reciprocidad, coherencia y elección consciente.

Extensión:
1300 a 1700 palabras.
El cierre debe estar completo. No termines con frases abiertas.

Estructura obligatoria:

1. Apertura del mapa
Abre con una lectura breve del clima natal. No uses “querida”. No uses “podemos ver”.

2. Núcleo solar y arquetipo
Interpreta el signo solar como arquetipo central, incluyendo elemento, modalidad, polaridad y regente. Debe sonar astrológico.

3. Regente, sombra y medicina del signo
Explica cómo opera el regente, cuál es la sombra y cuál es la medicina interna del signo.

4. Respuesta al enfoque personal
Responde directamente el enfoque indicado por la persona. No lo dejes para el final.

5. Misión personal
Explica misión desde signo, regente, casa natural y número de vida. Que sea específico, no motivacional genérico.

6. Numerología integrada
Interpreta el número de vida como complemento, no como centro de toda la lectura.

7. Amor, deseo y vínculos
Trabaja amor desde el arquetipo del signo, Venus simbólica, Marte simbólico, deseo, intimidad, límites y elección.

8. Karma y patrones repetitivos
Describe patrones repetitivos, lealtades invisibles, sombra emocional y aprendizaje. Sin fatalismo.

9. Trabajo, vocación y dirección
Trabaja vocación desde la casa natural asociada, talentos, estilo de poder personal y forma de construir camino.

10. Ciclo actual
Interpreta el año personal actual y relaciónalo con el momento vital.

11. Orientación práctica
Da 5 recomendaciones concretas, profundas y no genéricas. Cada recomendación debe tener una frase explicativa.

12. Cierre del mapa
Cierra con 4 a 6 frases completas, con fuerza y dirección. No dejes frases cortadas.
`.trim();
}

function getSunSign(dateValue) {
  const { month, day } = getBirthParts(dateValue);

  if ((month === 3 && day >= 21) || (month === 4 && day <= 19)) {
    return signData("Aries", "♈", "Fuego", "Cardinal");
  }

  if ((month === 4 && day >= 20) || (month === 5 && day <= 20)) {
    return signData("Tauro", "♉", "Tierra", "Fija");
  }

  if ((month === 5 && day >= 21) || (month === 6 && day <= 20)) {
    return signData("Géminis", "♊", "Aire", "Mutable");
  }

  if ((month === 6 && day >= 21) || (month === 7 && day <= 22)) {
    return signData("Cáncer", "♋", "Agua", "Cardinal");
  }

  if ((month === 7 && day >= 23) || (month === 8 && day <= 22)) {
    return signData("Leo", "♌", "Fuego", "Fija");
  }

  if ((month === 8 && day >= 23) || (month === 9 && day <= 22)) {
    return signData("Virgo", "♍", "Tierra", "Mutable");
  }

  if ((month === 9 && day >= 23) || (month === 10 && day <= 22)) {
    return signData("Libra", "♎", "Aire", "Cardinal");
  }

  if ((month === 10 && day >= 23) || (month === 11 && day <= 21)) {
    return signData("Escorpio", "♏", "Agua", "Fija");
  }

  if ((month === 11 && day >= 22) || (month === 12 && day <= 21)) {
    return signData("Sagitario", "♐", "Fuego", "Mutable");
  }

  if ((month === 12 && day >= 22) || (month === 1 && day <= 19)) {
    return signData("Capricornio", "♑", "Tierra", "Cardinal");
  }

  if ((month === 1 && day >= 20) || (month === 2 && day <= 18)) {
    return signData("Acuario", "♒", "Aire", "Fija");
  }

  return signData("Piscis", "♓", "Agua", "Mutable");
}

function signData(name, symbol, element, modality) {
  const data = {
    Aries: {
      ruler: "Marte",
      polarity: "Yang / activa",
      naturalHouse: "Casa I: identidad, impulso, inicio",
      archetype: "la chispa que abre camino",
      gift: "iniciativa, valentía y capacidad de decisión",
      shadow: "impulsividad, prisa, reacción antes de escuchar",
      love: "necesita vínculos vivos, francos y con deseo; se apaga en relaciones tibias o pasivas",
      mars: "actúa rápido, defiende lo suyo y aprende a convertir rabia en dirección",
      vocation: "liderazgo, emprendimiento, proyectos de inicio, acción y autonomía",
      karma: "aprender a actuar sin atropellarse ni confundir deseo con urgencia",
      medicine: "pausar antes de atacar, elegir batallas y sostener lo que inicia",
      basic:
        "Tu energía busca iniciar, decidir y abrir camino. Hay impulso, valentía y necesidad de actuar con dirección.",
    },
    Tauro: {
      ruler: "Venus",
      polarity: "Yin / receptiva",
      naturalHouse: "Casa II: valor propio, recursos, cuerpo y seguridad",
      archetype: "la raíz que sostiene y materializa",
      gift: "constancia, sensualidad, paciencia y capacidad de construir valor",
      shadow: "apego, resistencia al cambio, comodidad que se vuelve encierro",
      love: "necesita presencia, lealtad, contacto y estabilidad emocional",
      mars: "avanza lento pero con fuerza; cuando decide, difícilmente retrocede",
      vocation: "recursos, belleza, diseño, finanzas, tierra, bienestar, construcción estable",
      karma: "aprender a no confundir seguridad con inmovilidad",
      medicine: "soltar lo que pesa, confiar en el cambio y valorar el propio cuerpo",
      basic:
        "Tu energía busca construir estabilidad, seguridad y valor propio. Hay capacidad de sostener procesos y volver real lo que deseas.",
    },
    Géminis: {
      ruler: "Mercurio",
      polarity: "Yang / activa",
      naturalHouse: "Casa III: mente, palabra, aprendizaje y entorno cercano",
      archetype: "el mensajero que conecta mundos",
      gift: "comunicación, curiosidad, rapidez mental y adaptabilidad",
      shadow: "dispersión, evasión emocional, exceso de pensamiento",
      love: "necesita conversación, juego mental, libertad y movimiento",
      mars: "actúa desde la palabra; puede discutir antes de sentir",
      vocation: "comunicación, docencia, escritura, ventas, redes, análisis, mediación",
      karma: "aprender a profundizar sin escapar hacia otra idea",
      medicine: "escuchar el cuerpo, ordenar la mente y decir la verdad simple",
      basic:
        "Tu energía busca comprender, comunicar y conectar ideas. Hay curiosidad, agilidad mental y necesidad de movimiento.",
    },
    Cáncer: {
      ruler: "Luna",
      polarity: "Yin / receptiva",
      naturalHouse: "Casa IV: raíces, hogar, memoria emocional y pertenencia",
      archetype: "la guardiana de la memoria y el refugio",
      gift: "intuición, cuidado, sensibilidad y protección",
      shadow: "apego emocional, nostalgia, miedo a salir de la coraza",
      love: "necesita ternura, seguridad emocional y pertenencia real",
      mars: "actúa desde la emoción; protege fuerte cuando siente amenaza",
      vocation: "cuidado, hogar, nutrición, historia, acompañamiento, memoria, familia",
      karma: "aprender a cuidar sin cargar con todo",
      medicine: "crear hogar interno y no vivir atada al pasado",
      basic:
        "Tu energía busca cuidar, sentir y proteger lo importante. Hay memoria emocional, sensibilidad y profundidad vincular.",
    },
    Leo: {
      ruler: "Sol",
      polarity: "Yang / activa",
      naturalHouse: "Casa V: creatividad, brillo, expresión y deseo vital",
      archetype: "el corazón que crea y se atreve a brillar",
      gift: "presencia, generosidad, creatividad y liderazgo cálido",
      shadow: "orgullo, necesidad de reconocimiento, dramatización",
      love: "necesita admiración, juego, lealtad y expresión afectiva visible",
      mars: "actúa desde el deseo de crear, proteger y ser visto",
      vocation: "arte, liderazgo, enseñanza creativa, marca personal, dirección",
      karma: "aprender a brillar sin depender del aplauso",
      medicine: "crear desde el corazón aunque nadie mire",
      basic:
        "Tu energía busca crear, expresar y liderar desde el corazón. Hay brillo, presencia y necesidad de autenticidad.",
    },
    Virgo: {
      ruler: "Mercurio",
      polarity: "Yin / receptiva",
      naturalHouse: "Casa VI: método, salud cotidiana, oficio, servicio y mejora",
      archetype: "la alquimista del detalle y el orden",
      gift: "discernimiento, precisión, análisis y capacidad de mejorar sistemas",
      shadow: "autoexigencia, crítica, ansiedad por controlar lo imperfecto",
      love: "necesita actos concretos, cuidado práctico, respeto y coherencia",
      mars: "actúa corrigiendo, organizando y resolviendo",
      vocation: "análisis, procesos, salud, administración, escritura técnica, mejora continua",
      karma: "aprender a servir sin sacrificarse ni perseguir perfección imposible",
      medicine: "aceptar lo humano, ordenar sin endurecerse y confiar en el proceso",
      basic:
        "Tu energía busca ordenar, mejorar y volver útil lo complejo. Hay análisis, precisión y sentido de servicio.",
    },
    Libra: {
      ruler: "Venus",
      polarity: "Yang / activa",
      naturalHouse: "Casa VII: vínculos, acuerdos, espejo y elección",
      archetype: "la mediadora que busca belleza y equilibrio",
      gift: "diplomacia, estética, justicia relacional y capacidad de armonizar",
      shadow: "indecisión, complacencia, dependencia del espejo ajeno",
      love: "necesita reciprocidad, belleza, conversación y equilibrio",
      mars: "actúa negociando; puede evitar conflicto hasta acumular tensión",
      vocation: "arte, derecho, mediación, estética, alianzas, relaciones públicas",
      karma: "aprender a elegir sin perderse en el deseo del otro",
      medicine: "nombrar el deseo propio y sostener límites elegantes",
      basic:
        "Tu energía busca armonía, belleza y equilibrio en los vínculos. Hay sensibilidad para acuerdos, justicia y proporción.",
    },
    Escorpio: {
      ruler: "Marte y Plutón",
      polarity: "Yin / receptiva",
      naturalHouse: "Casa VIII: intimidad, sombra, transformación, deseo y poder compartido",
      archetype: "la iniciada que atraviesa la sombra y renace con poder",
      gift: "profundidad, intuición, magnetismo, lectura emocional y capacidad de transformación",
      shadow: "control, sospecha, intensidad sin descanso, apego al dolor o a la prueba",
      love: "necesita verdad, lealtad, intimidad emocional y vínculos que no huyan de lo profundo",
      mars: "actúa desde el deseo, la estrategia y la protección de lo vulnerable",
      vocation: "investigación, psicología simbólica, crisis, finanzas compartidas, sanación, estrategia, oculto",
      karma: "aprender a confiar sin perder poder, soltar lo que ya murió y no confundir intensidad con destino",
      medicine: "transformar control en confianza, deseo en presencia y herida en sabiduría",
      basic:
        "Tu energía busca profundidad, transformación y verdad emocional. Hay intensidad, intuición y capacidad de renacer.",
    },
    Sagitario: {
      ruler: "Júpiter",
      polarity: "Yang / activa",
      naturalHouse: "Casa IX: sentido, expansión, fe, viajes y conocimiento superior",
      archetype: "la buscadora de horizonte y verdad",
      gift: "visión, optimismo, expansión, enseñanza y búsqueda de sentido",
      shadow: "exceso, evasión, prometer más de lo que puede sostener",
      love: "necesita libertad, honestidad, aventura y crecimiento compartido",
      mars: "actúa expandiendo, explorando y defendiendo su verdad",
      vocation: "docencia, viajes, filosofía, espiritualidad, derecho, expansión internacional",
      karma: "aprender a sostener compromiso sin sentirlo como jaula",
      medicine: "convertir libertad en dirección y fe en práctica",
      basic:
        "Tu energía busca expansión, sentido y libertad. Hay visión, búsqueda espiritual y necesidad de horizonte.",
    },
    Capricornio: {
      ruler: "Saturno",
      polarity: "Yin / receptiva",
      naturalHouse: "Casa X: vocación, estructura, autoridad, logro y legado",
      archetype: "la constructora de montaña y destino",
      gift: "disciplina, madurez, estrategia, resistencia y ambición sobria",
      shadow: "rigidez, miedo al fracaso, dureza emocional, exceso de carga",
      love: "necesita compromiso, respeto, estabilidad y hechos más que promesas",
      mars: "actúa con cálculo, paciencia y resistencia",
      vocation: "dirección, gestión, estructuras, proyectos largos, autoridad, instituciones",
      karma: "aprender a construir sin perder ternura ni convertir la vida en deber",
      medicine: "permitirse recibir, descansar y vivir más allá del logro",
      basic:
        "Tu energía busca estructura, madurez y construcción a largo plazo. Hay disciplina, enfoque y deseo de logro.",
    },
    Acuario: {
      ruler: "Saturno y Urano",
      polarity: "Yang / activa",
      naturalHouse: "Casa XI: visión, comunidad, futuro, redes y diferencia",
      archetype: "la visionaria que rompe moldes",
      gift: "originalidad, pensamiento sistémico, independencia y visión futura",
      shadow: "distancia emocional, rebeldía automática, desconexión del cuerpo",
      love: "necesita libertad, amistad, mente abierta y respeto por su diferencia",
      mars: "actúa rompiendo patrones y defendiendo su autonomía",
      vocation: "tecnología, comunidad, innovación, redes, causas, pensamiento alternativo",
      karma: "aprender a pertenecer sin traicionarse y diferenciarse sin aislarse",
      medicine: "bajar la visión al cuerpo y crear comunidad real",
      basic:
        "Tu energía busca libertad, visión y autenticidad. Hay pensamiento propio, diferencia y orientación hacia el futuro.",
    },
    Piscis: {
      ruler: "Júpiter y Neptuno",
      polarity: "Yin / receptiva",
      naturalHouse: "Casa XII: inconsciente, espiritualidad, cierre, compasión y mundo invisible",
      archetype: "la mística que siente lo que no se ve",
      gift: "empatía, imaginación, intuición, sensibilidad espiritual y compasión",
      shadow: "evasión, confusión, idealización, límites débiles",
      love: "necesita ternura, conexión espiritual y cuidado de los límites",
      mars: "actúa desde inspiración; puede diluirse si no hay dirección",
      vocation: "arte, sanación simbólica, espiritualidad, acompañamiento, música, imagen, servicio",
      karma: "aprender a amar sin salvar, sentir sin absorber y soñar sin perder realidad",
      medicine: "poner límites, encarnar la intuición y elegir claridad",
      basic:
        "Tu energía busca sensibilidad, intuición y conexión con lo invisible. Hay imaginación, empatía y mundo interno amplio.",
    },
  };

  return {
    name,
    symbol,
    element,
    modality,
    ...data[name],
  };
}

function buildNumerology(dateValue) {
  const { year, month, day } = getBirthParts(dateValue);

  const digits = `${year}${String(month).padStart(2, "0")}${String(day).padStart(2, "0")}`
    .split("")
    .map(Number);

  const rawLifeSum = digits.reduce((sum, digit) => sum + digit, 0);
  const numeroVida = reduceNumerology(rawLifeSum);

  const currentYear = new Date().getFullYear();
  const personalYearRaw =
    sumDigits(day) + sumDigits(month) + sumDigits(currentYear);
  const anioPersonal = reduceNumerology(personalYearRaw);

  return {
    numeroVida,
    anioPersonal,
    rawLifeSum,
    currentYear,
  };
}

function reduceNumerology(value) {
  let number = Number(value);

  while (number > 9 && ![11, 22, 33].includes(number)) {
    number = sumDigits(number);
  }

  return number;
}

function sumDigits(value) {
  return String(value)
    .split("")
    .filter((char) => /\d/.test(char))
    .map(Number)
    .reduce((sum, digit) => sum + digit, 0);
}

function getLifePathMeaning(number) {
  const meanings = {
    1: "Habla de independencia, iniciativa y aprendizaje de liderazgo personal.",
    2: "Habla de sensibilidad, cooperación y aprendizaje a través de vínculos.",
    3: "Habla de expresión, creatividad y necesidad de comunicar lo que llevas dentro.",
    4: "Habla de estructura, disciplina y construcción paciente de seguridad.",
    5: "Habla de cambio, libertad y aprendizaje a través de movimiento y experiencia.",
    6: "Habla de amor, responsabilidad, belleza y cuidado de lo importante.",
    7: "Habla de búsqueda interior, profundidad, estudio y conexión espiritual.",
    8: "Habla de poder personal, gestión, logro y relación con el mundo material.",
    9: "Habla de cierre de ciclos, compasión, sabiduría y visión amplia.",
    11: "Habla de intuición elevada, sensibilidad espiritual e inspiración.",
    22: "Habla de construcción mayor, visión práctica y capacidad de materializar algo útil.",
    33: "Habla de servicio, amor consciente y guía desde una energía compasiva.",
  };

  return meanings[number] || "Habla de un camino de autoconocimiento y evolución personal.";
}

function getPersonalYearMeaning(number) {
  const meanings = {
    1: "Es una etapa de inicio, decisión y apertura de camino.",
    2: "Es una etapa de paciencia, cooperación y ajuste emocional.",
    3: "Es una etapa de expresión, creatividad y visibilidad.",
    4: "Es una etapa de orden, trabajo constante y estructura.",
    5: "Es una etapa de cambio, movimiento y libertad.",
    6: "Es una etapa de vínculos, responsabilidades afectivas y armonía.",
    7: "Es una etapa de introspección, estudio y búsqueda interna.",
    8: "Es una etapa de resultados, poder personal y decisiones materiales.",
    9: "Es una etapa de cierre, limpieza y preparación para un nuevo ciclo.",
    11: "Es una etapa de intuición, revelación y sensibilidad amplificada.",
    22: "Es una etapa de construcción importante y materialización.",
    33: "Es una etapa de servicio, madurez emocional y guía.",
  };

  return meanings[number] || "Es una etapa de revisión y crecimiento.";
}

function getBirthParts(dateValue) {
  const parts = String(dateValue).split("-").map(Number);

  return {
    year: parts[0],
    month: parts[1],
    day: parts[2],
  };
}

function isValidDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(value))) {
    return false;
  }

  const date = new Date(`${value}T00:00:00`);

  return !Number.isNaN(date.getTime());
}

function cleanText(value) {
  return String(value || "")
    .trim()
    .replace(/\s+/g, " ")
    .slice(0, 1200);
}

function response(statusCode, body) {
  return {
    statusCode,
    headers: HEADERS,
    body: JSON.stringify(body),
  };
}

function appError(statusCode, code, publicMessage) {
  const error = new Error(publicMessage);
  error.statusCode = statusCode;
  error.code = code;
  error.publicMessage = publicMessage;
  return error;
}