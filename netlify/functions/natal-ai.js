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
    modelo: "calumira_natal_basico_v2",
    prompt: "Lectura natal básica generada con reglas simbólicas locales y respuesta al enfoque del consultante.",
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
    etapa: "natal_basic_generated_v2",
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
    etapa: "natal_deep_generated_v1",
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
      version: "calumira_natal_v2",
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
        temperature: 0.72,
        max_tokens: 1900,
        messages: [
          {
            role: "system",
            content:
              "Eres el motor simbólico de Calumira. Escribes en español, con tono claro, profundo, sobrio y orientador. Respondes el enfoque concreto de la persona sin inventar hechos verificables ni afirmar destinos absolutos. No das asesoría médica, legal, financiera ni psicológica. No mencionas sistemas internos, IA, Groq, Supabase ni PayPal.",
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

Tu energía solar se expresa a través de ${signo.name} ${signo.symbol}, un signo de elemento ${signo.element.toLowerCase()} y modalidad ${signo.modality.toLowerCase()}.

${signo.basic}

Tu número de vida es ${numeroVida}. ${getLifePathMeaning(numeroVida)}

Tu año personal actual es ${anioPersonal}. ${getPersonalYearMeaning(anioPersonal)}

${enfoqueRespuesta}

Orientación inicial:
Esta carta básica no busca darte una sentencia fija, sino una primera lectura simbólica de tu energía. Te muestra el punto de partida: cómo tiendes a moverte, qué patrón debes observar y desde dónde puedes tomar una mejor decisión.

Para profundizar:
El Análisis Natal Profundo amplía esta lectura hacia misión, propósito, amor, karma, vocación, patrones repetitivos y ciclo actual.`;
}

function buildBasicFocusResponse({ enfoque, signo, numeroVida, anioPersonal }) {
  const cleanFocus = String(enfoque || "").trim();

  if (!cleanFocus) {
    return `Mensaje central:
Tu mapa inicial sugiere que ahora necesitas observar cómo tu energía solar, tu número de vida y tu ciclo actual se combinan. No se trata solo de saber “quién eres”, sino de mirar qué parte de ti necesita dirección, orden o apertura.`;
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
    return `Respuesta simbólica a tu enfoque:
Preguntas: “${cleanFocus}”.

Esta carta básica no puede decirte el nombre exacto de la persona con quien te casarás ni fijar un destino cerrado. Lo que sí muestra es el tipo de vínculo que tu energía tiende a buscar y el aprendizaje que debes mirar antes de elegir desde el corazón.

Desde ${signo.name}, tu forma de amar necesita coherencia con tu identidad real. Si una relación te obliga a apagar tu centro, perseguir validación o sostener una versión falsa de ti, no es un vínculo que te ordene. Tu número de vida ${numeroVida} añade una clave importante: tus relaciones deben ayudarte a crecer, no solo a sentir intensidad.

El amor que más te conviene no es necesariamente el más dramático ni el más inmediato, sino el que te permite actuar con más claridad, madurez y paz interna. En tu ciclo actual, marcado por el año personal ${anioPersonal}, la señal no está en forzar una respuesta, sino en observar qué vínculos te muestran reciprocidad, estabilidad emocional y dirección compartida.`;
  }

  if (isPurpose) {
    return `Respuesta simbólica a tu enfoque:
Preguntas: “${cleanFocus}”.

Desde ${signo.name}, tu propósito no aparece como una sola etiqueta, sino como una forma de usar tu energía. Tu mapa inicial sugiere que tu camino se abre cuando dejas de preguntarte únicamente “qué debo hacer” y empiezas a mirar “desde qué parte de mí debo construir”.

Tu número de vida ${numeroVida} señala un aprendizaje central que se repite en tus decisiones, vínculos y proyectos. El año personal ${anioPersonal} muestra el clima de etapa: no define todo tu futuro, pero sí marca qué tipo de movimiento te conviene priorizar ahora.

La orientación es clara: busca aquello que combine identidad, utilidad y dirección. Si algo te expande pero te desordena, todavía necesita estructura. Si algo te da seguridad pero te apaga, quizá ya cumplió su ciclo.`;
  }

  if (isWork) {
    return `Respuesta simbólica a tu enfoque:
Preguntas: “${cleanFocus}”.

En trabajo y vocación, ${signo.name} muestra cómo tiendes a avanzar, decidir y sostener tu energía. Esta carta básica sugiere que tu camino profesional mejora cuando alineas tu forma natural de actuar con una estructura que te permita crecer sin traicionarte.

Tu número de vida ${numeroVida} habla de una lección profunda alrededor de tu manera de construir resultados. El año personal ${anioPersonal} indica el tono del ciclo actual: puede pedir inicio, orden, cierre, expansión o revisión, según la etapa en la que estés.

La clave no es elegir solo por presión externa. La clave es mirar qué actividad te permite usar mejor tus talentos, sostener tu energía y avanzar con más claridad.`;
  }

  return `Respuesta simbólica a tu enfoque:
Preguntas: “${cleanFocus}”.

Tu carta básica no responde con una sentencia absoluta, pero sí ofrece una orientación inicial. Desde ${signo.name}, tu energía necesita mirar esta situación desde la identidad: qué parte de ti está actuando con claridad y qué parte está reaccionando desde miedo, urgencia o costumbre.

Tu número de vida ${numeroVida} muestra el aprendizaje de fondo. El año personal ${anioPersonal} señala el clima actual de tu proceso. Juntos sugieren que la respuesta no está solo en lo externo, sino en cómo estás interpretando lo que ocurre y desde dónde estás tomando decisiones.

La señal principal es esta: no fuerces una respuesta antes de ordenar tu centro. Observa qué te da paz, qué te drena, qué se repite y qué decisión te devuelve poder personal.`;
}

function buildDeepNatalPrompt(payload, profile) {
  const signo = profile.signo;
  const numerologia = profile.numerologia;

  return `
Genera un Análisis Natal Profundo para Calumira.

Datos de nacimiento:
- Nombre: ${profile.nombre}
- Fecha de nacimiento: ${payload.fecha_nacimiento}
- Hora de nacimiento: ${payload.hora_nacimiento || "No indicada"}
- Lugar de nacimiento: ${payload.lugar_nacimiento || "No indicado"}
- Pregunta o enfoque personal: ${payload.pregunta || "No indicado"}

Base simbólica calculada:
- Signo solar aproximado: ${signo.name}
- Símbolo: ${signo.symbol}
- Elemento: ${signo.element}
- Modalidad: ${signo.modality}
- Número de vida: ${numerologia.numeroVida}
- Año personal actual: ${numerologia.anioPersonal}

Instrucciones:
Escribe una lectura profunda, directa y útil para la persona.
Responde de forma clara el enfoque personal indicado, sin evadirlo.
Habla en segunda persona: tú, tu, te.
No uses "nosotros", "podemos", "en este espacio" ni frases genéricas de relleno.
No afirmes destino fijo ni predicciones absolutas.
No prometas nombres exactos, fechas exactas, matrimonio seguro, embarazo, muerte, enfermedad, riqueza ni hechos verificables que no puedan saberse.
No digas que calculaste casas, grados exactos, ascendente o luna exacta.
Puedes trabajar con la hora y el lugar como contexto simbólico, pero no como cálculo astronómico exacto.
No menciones IA, sistemas, bases de datos, PayPal ni tecnología.
No des consejos médicos, legales, financieros ni psicológicos.
No uses terror, amenaza, culpa ni fatalismo al hablar de karma.
"Karma" debe entenderse como patrón repetitivo, aprendizaje, tendencia heredada o dinámica que la persona puede observar y transformar.

Si el enfoque trata sobre amor, pareja, matrimonio, "con quién me voy a casar", vínculos o futuro sentimental:
- No inventes una persona específica.
- No prometas matrimonio.
- Interpreta el tipo de vínculo que la persona tiende a atraer.
- Explica qué señales buscar.
- Explica qué patrón afectivo debe revisar.
- Da una orientación clara sobre madurez, reciprocidad, coherencia y elección consciente.

Extensión aproximada:
900 a 1300 palabras.

Estructura obligatoria:

1. Apertura del mapa
Breve introducción personalizada.

2. Núcleo solar
Interpreta el signo solar, elemento y modalidad.

3. Respuesta al enfoque personal
Responde directamente la pregunta o tema indicado por la persona.

4. Misión personal
Explica qué tipo de camino vital parece abrirse desde esta combinación simbólica.

5. Numerología de vida
Interpreta el número de vida y cómo complementa el signo solar.

6. Propósito y talentos
Describe dones, fortalezas, capacidades naturales y forma de aportar.

7. Amor y vínculos
Orienta sobre patrones afectivos, forma de amar, necesidades y aprendizajes en relaciones.

8. Karma y patrones repetitivos
Habla de tensiones, repeticiones, bloqueos o aprendizajes sin afirmar condenas ni destinos fijos.

9. Trabajo, vocación y dirección
Da orientación simbólica sobre trabajo, vocación, estilo de avance y decisiones.

10. Ciclo actual
Interpreta el año personal actual como clima de etapa.

11. Orientación práctica
Da 5 recomendaciones concretas y sobrias.

12. Cierre simbólico
Cierra con un mensaje poderoso, claro y accionable para la persona.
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
  const basics = {
    Aries:
      "Tu energía busca iniciar, decidir y abrir camino. Hay impulso, valentía y necesidad de actuar con dirección.",
    Tauro:
      "Tu energía busca construir estabilidad, seguridad y valor propio. Hay capacidad de sostener procesos y volver real lo que deseas.",
    Géminis:
      "Tu energía busca comprender, comunicar y conectar ideas. Hay curiosidad, agilidad mental y necesidad de movimiento.",
    Cáncer:
      "Tu energía busca cuidar, sentir y proteger lo importante. Hay memoria emocional, sensibilidad y profundidad vincular.",
    Leo:
      "Tu energía busca crear, expresar y liderar desde el corazón. Hay brillo, presencia y necesidad de autenticidad.",
    Virgo:
      "Tu energía busca ordenar, mejorar y volver útil lo complejo. Hay análisis, precisión y sentido de servicio.",
    Libra:
      "Tu energía busca armonía, belleza y equilibrio en los vínculos. Hay sensibilidad para acuerdos, justicia y proporción.",
    Escorpio:
      "Tu energía busca profundidad, transformación y verdad emocional. Hay intensidad, intuición y capacidad de renacer.",
    Sagitario:
      "Tu energía busca expansión, sentido y libertad. Hay visión, búsqueda espiritual y necesidad de horizonte.",
    Capricornio:
      "Tu energía busca estructura, madurez y construcción a largo plazo. Hay disciplina, enfoque y deseo de logro.",
    Acuario:
      "Tu energía busca libertad, visión y autenticidad. Hay pensamiento propio, diferencia y orientación hacia el futuro.",
    Piscis:
      "Tu energía busca sensibilidad, intuición y conexión con lo invisible. Hay imaginación, empatía y mundo interno amplio.",
  };

  return {
    name,
    symbol,
    element,
    modality,
    basic: basics[name],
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
  const personalYearRaw = sumDigits(day) + sumDigits(month) + sumDigits(currentYear);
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