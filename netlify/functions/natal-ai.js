const { createClient } = require("@supabase/supabase-js");
const { handler: natalChartHandler } = require("./natal-chart.js");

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

  const ciudad = cleanText(
    input.ciudad_nacimiento ||
      input.ciudadNacimiento ||
      input.ciudad ||
      ""
  );

  const pais = cleanText(
    input.pais_nacimiento ||
      input.paisNacimiento ||
      input.pais ||
      ""
  );

  const lugar =
    cleanText(
      input.lugar_nacimiento ||
        input.lugarNacimiento ||
        input.lugar ||
        input.place ||
        ""
    ) || [ciudad, pais].filter(Boolean).join(", ");

  return {
    nombre: cleanText(input.nombre || input.name || ""),
    fecha_nacimiento: cleanText(
      input.fecha_nacimiento ||
        input.fechaNacimiento ||
        input.fecha ||
        input.birth_date ||
        ""
    ),
    dia_nacimiento: cleanText(input.dia_nacimiento || input.diaNacimiento || ""),
    mes_nacimiento: cleanText(input.mes_nacimiento || input.mesNacimiento || ""),
    anio_nacimiento: cleanText(input.anio_nacimiento || input.anioNacimiento || ""),
    hora_nacimiento: cleanText(
      input.hora_nacimiento ||
        input.horaNacimiento ||
        input.hora ||
        input.birth_time ||
        ""
    ),
    hora_precision: cleanText(input.hora_precision || input.horaPrecision || "exacta"),
    pais_nacimiento: pais,
    ciudad_nacimiento: ciudad,
    lugar_nacimiento: lugar,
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

  if (payload.tipo_lectura === "profundo") {
    if (!payload.hora_nacimiento) {
      throw appError(
        400,
        "MISSING_BIRTH_TIME",
        "Para el Mapa Astral Profundo ingresa tu hora de nacimiento."
      );
    }

    if (!payload.ciudad_nacimiento || !payload.pais_nacimiento) {
      throw appError(
        400,
        "MISSING_BIRTH_PLACE",
        "Para el Mapa Astral Profundo ingresa ciudad y país de nacimiento."
      );
    }

    if (!payload.paypal_order_id) {
      throw appError(
        400,
        "MISSING_PAYPAL_ORDER_ID",
        "Falta paypal_order_id para generar el análisis profundo."
      );
    }
  }
}

async function handleBasicReading({ payload, profile, startedAt }) {
  const texto = buildBasicNatalText(payload, profile);

  const consulta = await saveNatalConsulta({
    payload,
    profile,
    astralChart: null,
    tipoLectura: "basica",
    productoId: null,
    paypalOrderId: null,
  });

  const interpretacion = await saveNatalInterpretation({
    consultaId: consulta.id,
    proveedorIa: "local",
    modelo: "calumira_natal_basico_v5",
    prompt:
      "Mapa natal básico generado con reglas simbólicas locales, tono Calumira y respuesta al enfoque del consultante.",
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
    etapa: "natal_basic_generated_v5",
    consulta_id: consulta.id,
    tipo_lectura: "basica",
    natal: publicNatalProfile(profile, null),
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
  const astralChart = await calculateAstralChart(payload);

  const prompt = buildDeepNatalPrompt(payload, profile, astralChart);
  const aiResult = await callGroq(prompt);

  const consulta = await saveNatalConsulta({
    payload,
    profile,
    astralChart,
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
      pregunta: payload.pregunta || null,
      formato: "pantalla_pdf",
      motor_astrologico: "natal-chart-v1",
      signo_solar: astralChart?.planets?.sun?.sign || profile.signo.name,
      signo_lunar: astralChart?.planets?.moon?.sign || null,
      ascendente: astralChart?.ascendant?.sign?.name || null,
      dominante_elemento: astralChart?.dominant?.dominant_element || null,
      dominante_modalidad: astralChart?.dominant?.dominant_modality || null,
      numero_vida: profile.numerologia.numeroVida,
      numero_anio_personal: profile.numerologia.anioPersonal,
      astral_chart: astralChart,
    },
  });

  await markPaymentAsUsed({
    paypalOrderId: payload.paypal_order_id,
    natalConsultaId: consulta.id,
    previousMetadata: pago.metadata,
  });

  return response(200, {
    ok: true,
    etapa: "natal_deep_generated_v3_astrological",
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
    natal: publicNatalProfile(profile, astralChart),
    chart: astralChart,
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

async function calculateAstralChart(payload) {
  const chartEvent = {
    httpMethod: "POST",
    body: JSON.stringify({
      nombre: payload.nombre,
      fecha_nacimiento: payload.fecha_nacimiento,
      hora_nacimiento: payload.hora_nacimiento,
      hora_precision: payload.hora_precision,
      ciudad_nacimiento: payload.ciudad_nacimiento,
      pais_nacimiento: payload.pais_nacimiento,
      lugar_nacimiento: payload.lugar_nacimiento,
      enfoque: payload.enfoque,
      pregunta: payload.pregunta,
    }),
  };

  const result = await natalChartHandler(chartEvent);
  const data = JSON.parse(result.body || "{}");

  if (result.statusCode >= 400 || !data.ok) {
    throw appError(
      result.statusCode || 400,
      data.error || "NATAL_CHART_FAILED",
      data.message || "No se pudo calcular el mapa astral."
    );
  }

  return data.chart;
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
      "Este pago no corresponde al Mapa Astral Profundo."
    );
  }

  if (data.natal_consulta_id) {
    throw appError(
      409,
      "PAYMENT_ALREADY_USED",
      "Este pago ya fue utilizado para generar un mapa astral."
    );
  }

  return data;
}

async function saveNatalConsulta({
  payload,
  profile,
  astralChart,
  tipoLectura,
  productoId,
  paypalOrderId,
}) {
  const sun = astralChart?.planets?.sun;
  const insertPayload = {
    nombre: payload.nombre || null,
    fecha_nacimiento: payload.fecha_nacimiento,
    hora_nacimiento: payload.hora_nacimiento || null,
    lugar_nacimiento: payload.lugar_nacimiento || null,

    pregunta: payload.pregunta || null,
    enfoque: payload.enfoque || null,
    tipo_lectura: tipoLectura,

    signo_solar: sun?.sign || profile.signo.name,
    elemento: sun?.element || profile.signo.element,
    modalidad: sun?.modality || profile.signo.modality,
    numero_vida: profile.numerologia.numeroVida,

    producto_id: productoId,
    paypal_order_id: paypalOrderId,
    sesion_id: payload.sesion_id || null,

    datos: {
      perfil: profile,
      astral_chart: astralChart || null,
      version: astralChart ? "calumira_mapa_astral_v1" : "calumira_natal_basico_v5",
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
      "No se pudo asociar el pago al mapa astral."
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
        temperature: 0.62,
        max_tokens: 5200,
        messages: [
          {
            role: "system",
            content:
              "Eres el motor astrológico profesional de Calumira. Interpretas cartas natales a partir de datos astrológicos ya calculados: Sol, Luna, Ascendente, planetas, casas, aspectos, elementos y modalidades dominantes. Escribes en español con tono profundo, elegante, claro, directo y útil. No escribes como horóscopo genérico. No dices 'parece que', 'podemos ver', 'querida', 'sigue tu corazón' ni frases de relleno. No inventas datos no incluidos. No afirmas destino absoluto. No das asesoría médica, legal, financiera ni psicológica. No mencionas sistemas internos, IA, Groq, Supabase ni PayPal.",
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
      "No se pudo generar el mapa astral."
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

function publicNatalProfile(profile, astralChart) {
  const sun = astralChart?.planets?.sun;
  const moon = astralChart?.planets?.moon;
  const asc = astralChart?.ascendant;
  const dominant = astralChart?.dominant;

  return {
    nombre: profile.nombre,
    fecha_nacimiento: profile.fecha_nacimiento,
    hora_nacimiento: profile.hora_nacimiento,
    lugar_nacimiento: profile.lugar_nacimiento,

    signo_solar: sun?.sign || profile.signo.name,
    simbolo: sun?.symbol || profile.signo.symbol,
    elemento: sun?.element || profile.signo.element,
    modalidad: sun?.modality || profile.signo.modality,

    luna: moon?.formatted || null,
    signo_lunar: moon?.sign || null,
    ascendente: asc?.formatted || null,
    signo_ascendente: asc?.sign?.name || null,

    regente: profile.signo.ruler,
    polaridad: profile.signo.polarity,
    casa_natural: profile.signo.naturalHouse,

    elemento_dominante: dominant?.dominant_element?.name || null,
    modalidad_dominante: dominant?.dominant_modality?.name || null,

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

Esta es una lectura inicial. El Mapa Astral Profundo abre Sol, Luna, Ascendente, planetas personales, casas, aspectos, misión, vínculos, vocación, karma simbólico y ciclo actual.`;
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

Tu mapa básico no señala una persona con nombre y apellido. Señala el tipo de vínculo que puede sostenerte sin apagar tu fuerza.

Desde ${signo.name}, el amor necesita coherencia con tu identidad real. No se trata solo de sentir intensidad, sino de reconocer qué vínculo te permite estar en paz, crecer y elegir sin perder tu centro.

Tu número de vida ${numeroVida} muestra que el amor más importante para ti no es el que solo despierta deseo o ilusión, sino el que también te ayuda a expresarte y reconocerte con más claridad.

La señal no está en perseguir a alguien ni en esperar una promesa absoluta. La señal está en observar quién te ofrece reciprocidad, coherencia y presencia.`;
  }

  if (isPurpose) {
    return `Sobre lo que preguntas:
“${cleanFocus}”.

Tu propósito no aparece como una sola profesión, etiqueta o destino fijo. Aparece como una forma de usar tu energía.

Desde ${signo.name}, tu camino se fortalece cuando dejas de vivir en automático y empiezas a elegir desde verdad interna. Tu número de vida ${numeroVida} marca una forma natural de crecer y aportar.

En este año personal ${anioPersonal}, la pregunta no es únicamente “qué debo hacer”, sino “qué parte de mí está lista para tomar el mando”.`;
  }

  if (isWork) {
    return `Sobre lo que preguntas:
“${cleanFocus}”.

En trabajo y vocación, tu mapa básico pide dirección. Desde ${signo.name}, necesitas sentir que lo que haces tiene sentido, estructura y capacidad de expresar algo propio.

Tu número de vida ${numeroVida} muestra que tus talentos no deben quedarse escondidos ni dispersos. Necesitan una vía concreta para crecer y generar valor.

La clave no es elegir desde presión externa. La clave es preguntarte qué camino te permite usar mejor tu energía sin vaciarte por dentro.`;
  }

  return `Sobre lo que preguntas:
“${cleanFocus}”.

Tu mapa básico no entrega una sentencia cerrada, pero sí muestra una dirección. Desde ${signo.name}, esta situación debe mirarse desde el centro, no desde ansiedad ni impulso.

Tu número de vida ${numeroVida} habla del aprendizaje que se repite detrás de tus decisiones. El año personal ${anioPersonal} muestra el clima de este momento. La pregunta de fondo es esta: ¿esto te acerca a tu centro o te aleja de ti?`;
}

function buildDeepNatalPrompt(payload, profile, astralChart) {
  const numerologia = profile.numerologia;
  const planets = astralChart.planets || {};
  const ascendant = astralChart.ascendant || {};
  const houses = Array.isArray(astralChart.houses) ? astralChart.houses : [];
  const aspects = Array.isArray(astralChart.aspects) ? astralChart.aspects : [];
  const dominant = astralChart.dominant || {};

  return `
Genera el MAPA ASTRAL PROFUNDO CALUMIRA.

Este producto debe sentirse premium, sustancioso y profesional.
No hagas un texto corto.
No hagas una lectura genérica.
No repitas ideas.
No uses lenguaje de relleno.
No digas que “no puedes calcular” nada.
Interpreta únicamente los datos astrológicos calculados que aparecen abajo.

DATOS DE NACIMIENTO
- Nombre: ${profile.nombre}
- Fecha: ${payload.fecha_nacimiento}
- Hora: ${payload.hora_nacimiento}
- Precisión de hora: ${payload.hora_precision || "exacta"}
- Lugar: ${payload.lugar_nacimiento}
- Enfoque de la persona: ${payload.pregunta || "No indicado"}

CARTA ASTRAL CALCULADA
- Sistema: ${astralChart?.system?.calculation || "Astronomy Engine + zodíaco tropical"}
- Ascendente: ${ascendant.formatted || "No calculado"} (${ascendant.sign?.element || ""}, ${ascendant.sign?.modality || ""})
- Elemento dominante: ${dominant?.dominant_element?.name || "No identificado"} (${dominant?.dominant_element?.count || 0})
- Modalidad dominante: ${dominant?.dominant_modality?.name || "No identificada"} (${dominant?.dominant_modality?.count || 0})

PLANETAS
${formatPlanetLines(planets)}

CASAS POR SIGNO COMPLETO
${formatHouseLines(houses)}

ASPECTOS PRINCIPALES
${formatAspectLines(aspects)}

NUMEROLOGÍA COMPLEMENTARIA
- Número de vida: ${numerologia.numeroVida}. ${getLifePathMeaning(numerologia.numeroVida)}
- Año personal actual: ${numerologia.anioPersonal}. ${getPersonalYearMeaning(numerologia.anioPersonal)}

REGLAS DE ESTILO
- Escribe como Calumira: profundo, claro, sobrio, elegante y directo.
- Usa segunda persona: tú, tu, te.
- No uses “podemos ver”, “parece que”, “querida”, “sigue tu corazón”, “es importante que” como muletillas.
- No uses tono académico seco.
- No uses tono de horóscopo genérico.
- Cada sección debe aportar una capa nueva.
- Si mencionas un planeta, explica qué significa en la vida real de la persona.
- Si mencionas una casa, tradúcela en área de vida concreta.
- Si mencionas un aspecto, explica tensión, don o aprendizaje.
- No inventes eventos, nombres, fechas exactas ni promesas absolutas.
- No des asesoría médica, legal, financiera ni psicológica.
- No menciones IA, sistemas internos, PayPal, Groq, Supabase ni bases de datos.
- Karma significa patrón repetitivo, memoria emocional, aprendizaje o dinámica transformable.

EXTENSIÓN
Escribe entre 2500 y 3600 palabras.
Debe sentirse como un PDF de pago.
El cierre debe estar completo.

ESTRUCTURA OBLIGATORIA

1. Apertura del mapa
Presenta el clima general de la carta usando Sol, Luna, Ascendente, elemento dominante y modalidad dominante.

2. Resumen ejecutivo del mapa
Da una síntesis clara en 6 a 8 puntos. Debe ayudar a la persona a entender rápidamente su mapa.

3. Sol: identidad, propósito consciente y dirección vital
Interpreta el Sol por signo y su función en el mapa.

4. Luna: mundo emocional, necesidad interna y refugio
Interpreta la Luna por signo. Explica cómo siente, qué necesita, cómo se protege y qué la regula.

5. Ascendente: presencia, camino de vida y forma de entrar al mundo
Interpreta el Ascendente calculado. Explica cómo inicia procesos, cómo la perciben y qué camino de desarrollo abre.

6. Mercurio: mente, palabra y toma de decisiones
Interpreta Mercurio por signo. Relaciónalo con comunicación, estudio, estrategia y claridad mental.

7. Venus: amor, placer, autoestima y forma de vincularse
Interpreta Venus por signo. Incluye vínculos, amor, atracción, valor propio y forma de recibir afecto.

8. Marte: deseo, acción, conflicto y fuerza vital
Interpreta Marte por signo. Explica cómo actúa, pelea, desea, se defiende y toma iniciativa.

9. Júpiter y Saturno: expansión, límites y madurez
Interpreta ambos como eje de crecimiento y estructura.

10. Urano, Neptuno y Plutón: capas profundas y generacionales
Interpreta estos planetas de forma sobria, sin exagerar. Relaciónalos con patrones de cambio, visión y transformación.

11. Casas principales: I, IV, VII y X
Interpreta las casas 1, 4, 7 y 10 desde la lista calculada. Habla de identidad, raíces, pareja y vocación.

12. Aspectos principales del mapa
Elige los aspectos más relevantes de la lista. Explica cómo se sienten, qué tensión o don activan y cómo trabajarlos.

13. Elementos y modalidades dominantes
Explica qué significa que domine ese elemento y esa modalidad. Incluye fortalezas y riesgos.

14. Misión personal y propósito
Integra Sol, Ascendente, casa X, dominante elemental, número de vida y enfoque personal.

15. Amor y vínculos
Integra Venus, Marte, Luna, casa VII y el enfoque de la persona si habla de amor.

16. Vocación, dinero y dirección profesional
Integra casa X, Saturno, Júpiter, Mercurio y dominante elemental. No prometas riqueza. Habla de dirección, estilo de trabajo y construcción.

17. Karma simbólico y patrones repetitivos
Integra Luna, Saturno, Plutón, casa IV/casa VIII si aparecen relevantes, aspectos tensos y número de vida. Sin fatalismo.

18. Ciclo actual
Interpreta el año personal actual y cómo dialoga con el mapa natal.

19. Recomendaciones prácticas
Da 7 recomendaciones concretas. Cada una debe tener título y explicación breve.

20. Cierre del mapa
Cierra con 6 a 8 frases potentes, completas y memorables. Debe sonar como cierre premium de Calumira.
`.trim();
}

function formatPlanetLines(planets) {
  const order = [
    "sun",
    "moon",
    "mercury",
    "venus",
    "mars",
    "jupiter",
    "saturn",
    "uranus",
    "neptune",
    "pluto",
  ];

  return order
    .map((key) => {
      const planet = planets[key];
      if (!planet) return null;

      return `- ${planet.label}: ${planet.formatted} | Elemento: ${planet.element} | Modalidad: ${planet.modality}`;
    })
    .filter(Boolean)
    .join("\n");
}

function formatHouseLines(houses) {
  if (!houses.length) return "- No hay casas calculadas.";

  return houses
    .map((house) => {
      return `- Casa ${house.house}: ${house.sign} ${house.symbol} | ${house.meaning}`;
    })
    .join("\n");
}

function formatAspectLines(aspects) {
  if (!aspects.length) return "- No se detectaron aspectos mayores principales dentro del orbe definido.";

  return aspects
    .slice(0, 12)
    .map((aspect) => {
      return `- ${aspect.description} | Orbe: ${aspect.orb}°`;
    })
    .join("\n");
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
      basic:
        "Tu energía busca iniciar, decidir y abrir camino. Hay impulso, valentía y necesidad de actuar con dirección.",
    },
    Tauro: {
      ruler: "Venus",
      polarity: "Yin / receptiva",
      naturalHouse: "Casa II: valor propio, recursos, cuerpo y seguridad",
      basic:
        "Tu energía busca construir estabilidad, seguridad y valor propio. Hay capacidad de sostener procesos y volver real lo que deseas.",
    },
    Géminis: {
      ruler: "Mercurio",
      polarity: "Yang / activa",
      naturalHouse: "Casa III: mente, palabra, aprendizaje y entorno cercano",
      basic:
        "Tu energía busca comprender, comunicar y conectar ideas. Hay curiosidad, agilidad mental y necesidad de movimiento.",
    },
    Cáncer: {
      ruler: "Luna",
      polarity: "Yin / receptiva",
      naturalHouse: "Casa IV: raíces, hogar, memoria emocional y pertenencia",
      basic:
        "Tu energía busca cuidar, sentir y proteger lo importante. Hay memoria emocional, sensibilidad y profundidad vincular.",
    },
    Leo: {
      ruler: "Sol",
      polarity: "Yang / activa",
      naturalHouse: "Casa V: creatividad, brillo, expresión y deseo vital",
      basic:
        "Tu energía busca crear, expresar y liderar desde el corazón. Hay brillo, presencia y necesidad de autenticidad.",
    },
    Virgo: {
      ruler: "Mercurio",
      polarity: "Yin / receptiva",
      naturalHouse: "Casa VI: método, salud cotidiana, oficio, servicio y mejora",
      basic:
        "Tu energía busca ordenar, mejorar y volver útil lo complejo. Hay análisis, precisión y sentido de servicio.",
    },
    Libra: {
      ruler: "Venus",
      polarity: "Yang / activa",
      naturalHouse: "Casa VII: vínculos, acuerdos, espejo y elección",
      basic:
        "Tu energía busca armonía, belleza y equilibrio en los vínculos. Hay sensibilidad para acuerdos, justicia y proporción.",
    },
    Escorpio: {
      ruler: "Marte y Plutón",
      polarity: "Yin / receptiva",
      naturalHouse: "Casa VIII: intimidad, sombra, transformación, deseo y poder compartido",
      basic:
        "Tu energía busca profundidad, transformación y verdad emocional. Hay intensidad, intuición y capacidad de renacer.",
    },
    Sagitario: {
      ruler: "Júpiter",
      polarity: "Yang / activa",
      naturalHouse: "Casa IX: sentido, expansión, fe, viajes y conocimiento superior",
      basic:
        "Tu energía busca expansión, sentido y libertad. Hay visión, búsqueda espiritual y necesidad de horizonte.",
    },
    Capricornio: {
      ruler: "Saturno",
      polarity: "Yin / receptiva",
      naturalHouse: "Casa X: vocación, estructura, autoridad, logro y legado",
      basic:
        "Tu energía busca estructura, madurez y construcción a largo plazo. Hay disciplina, enfoque y deseo de logro.",
    },
    Acuario: {
      ruler: "Saturno y Urano",
      polarity: "Yang / activa",
      naturalHouse: "Casa XI: visión, comunidad, futuro, redes y diferencia",
      basic:
        "Tu energía busca libertad, visión y autenticidad. Hay pensamiento propio, diferencia y orientación hacia el futuro.",
    },
    Piscis: {
      ruler: "Júpiter y Neptuno",
      polarity: "Yin / receptiva",
      naturalHouse: "Casa XII: inconsciente, espiritualidad, cierre, compasión y mundo invisible",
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

  const [yearRaw, monthRaw, dayRaw] = String(value).split("-");
  const year = Number(yearRaw);
  const month = Number(monthRaw);
  const day = Number(dayRaw);
  const date = new Date(year, month - 1, day);

  return (
    date.getFullYear() === year &&
    date.getMonth() === month - 1 &&
    date.getDate() === day
  );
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