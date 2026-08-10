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

const ZODIAC_ORDER = [
  "Aries",
  "Tauro",
  "Géminis",
  "Cáncer",
  "Leo",
  "Virgo",
  "Libra",
  "Escorpio",
  "Sagitario",
  "Capricornio",
  "Acuario",
  "Piscis",
];

const BLOCKS = [
  {
    id: "identidad_sombra",
    maxTokens: 3300,
    retryTokens: 2300,
    sections: [
      "1. Lectura de los ejes centrales",
      "2. Núcleo emocional e identidad",
      "3. Persona, máscara y defensa interna",
      "4. Sombra principal e integración",
    ],
    instruction:
      "Profundiza identidad, emoción, presencia, raíz, vocación, vínculo, autonomía, Persona, máscara, sombra e integración. No repitas la ficha visual: interpreta cómo se vive en la vida concreta.",
  },
  {
    id: "patrones_vinculos",
    maxTokens: 3600,
    retryTokens: 2500,
    sections: [
      "5. Patrones centrales del mapa",
      "6. Amor, deseo y patrones vinculares",
      "7. Mente, palabra y estrategia",
      "8. Fortalezas psicológicas del mapa",
    ],
    instruction:
      "Convierte aspectos y posiciones en patrones humanos: elección afectiva, deseo, mente, acción, palabra, defensa, fortaleza y decisión concreta. No listes datos.",
  },
  {
    id: "proposito_integracion",
    maxTokens: 3900,
    retryTokens: 2700,
    sections: [
      "9. Propósito de vida según tu mapa",
      "10. Vocación aplicada y dirección profesional",
      "11. Ciclo actual y patrón de evolución",
      "12. Mapa de integración personal",
      "13. Cierre del mapa",
    ],
    instruction:
      "Responde la pregunta guía con fuerza. Desarrolla propósito, vocación, ambientes favorables, ambientes que drenan, ciclo actual, 7 acciones de integración y un cierre editorial amplio.",
  },
];

const SIGN_INFO = {
  Aries: [
    "Marte",
    "Yang / activa",
    "Casa I: identidad, impulso, inicio",
    "Tu energía busca iniciar, decidir y abrir camino. Hay impulso, valentía y necesidad de actuar con dirección.",
  ],
  Tauro: [
    "Venus",
    "Yin / receptiva",
    "Casa II: valor propio, recursos, cuerpo y seguridad",
    "Tu energía busca construir estabilidad, seguridad y valor propio. Hay capacidad de sostener procesos y volver real lo que deseas.",
  ],
  Géminis: [
    "Mercurio",
    "Yang / activa",
    "Casa III: mente, palabra, aprendizaje y entorno cercano",
    "Tu energía busca comprender, comunicar y conectar ideas. Hay curiosidad, agilidad mental y necesidad de movimiento.",
  ],
  Cáncer: [
    "Luna",
    "Yin / receptiva",
    "Casa IV: raíces, hogar, memoria emocional y pertenencia",
    "Tu energía busca cuidar, sentir y proteger lo importante. Hay memoria emocional, sensibilidad y profundidad vincular.",
  ],
  Leo: [
    "Sol",
    "Yang / activa",
    "Casa V: creatividad, brillo, expresión y deseo vital",
    "Tu energía busca crear, expresar y liderar desde el corazón. Hay brillo, presencia y necesidad de autenticidad.",
  ],
  Virgo: [
    "Mercurio",
    "Yin / receptiva",
    "Casa VI: método, salud cotidiana, oficio, servicio y mejora",
    "Tu energía busca ordenar, mejorar y volver útil lo complejo. Hay análisis, precisión y sentido de servicio.",
  ],
  Libra: [
    "Venus",
    "Yang / activa",
    "Casa VII: vínculos, acuerdos, espejo y elección",
    "Tu energía busca armonía, belleza y equilibrio en los vínculos. Hay sensibilidad para acuerdos, justicia y proporción.",
  ],
  Escorpio: [
    "Marte y Plutón",
    "Yin / receptiva",
    "Casa VIII: intimidad, sombra, transformación, deseo y poder compartido",
    "Tu energía busca profundidad, transformación y verdad emocional. Hay intensidad, intuición y capacidad de renacer.",
  ],
  Sagitario: [
    "Júpiter",
    "Yang / activa",
    "Casa IX: sentido, expansión, fe, viajes y conocimiento superior",
    "Tu energía busca expansión, sentido y libertad. Hay visión, búsqueda espiritual y necesidad de horizonte.",
  ],
  Capricornio: [
    "Saturno",
    "Yin / receptiva",
    "Casa X: vocación, estructura, autoridad, logro y legado",
    "Tu energía busca estructura, madurez y construcción a largo plazo. Hay disciplina, enfoque y deseo de logro.",
  ],
  Acuario: [
    "Saturno y Urano",
    "Yang / activa",
    "Casa XI: visión, comunidad, futuro, redes y diferencia",
    "Tu energía busca libertad, visión y autenticidad. Hay pensamiento propio, diferencia y orientación hacia el futuro.",
  ],
  Piscis: [
    "Júpiter y Neptuno",
    "Yin / receptiva",
    "Casa XII: inconsciente, espiritualidad, cierre, compasión y mundo invisible",
    "Tu energía busca sensibilidad, intuición y conexión con lo invisible. Hay imaginación, empatía y mundo interno amplio.",
  ],
};

const ARCHETYPE_BY_SIGN = {
  Aries: {
    archetype: "La Iniciadora",
    shadow: "impulso que actúa antes de escuchar",
    strength: "coraje para abrir camino",
    integration: "convertir urgencia en dirección consciente",
  },
  Tauro: {
    archetype: "La Constructora",
    shadow: "apego a lo seguro aunque ya no nutra",
    strength: "estabilidad, presencia y constancia",
    integration: "construir sin endurecerte",
  },
  Géminis: {
    archetype: "La Mensajera",
    shadow: "dispersión mental o palabra usada como defensa",
    strength: "agilidad, conexión y lectura rápida de información",
    integration: "usar la palabra para ordenar, no para escapar",
  },
  Cáncer: {
    archetype: "La Guardiana",
    shadow: "protección excesiva o memoria emocional que retiene",
    strength: "cuidado, intuición y pertenencia",
    integration: "cuidar sin absorberlo todo",
  },
  Leo: {
    archetype: "La Creadora Visible",
    shadow: "orgullo herido o búsqueda de reconocimiento externo",
    strength: "presencia, creatividad y liderazgo emocional",
    integration: "brillar sin depender de aprobación",
  },
  Virgo: {
    archetype: "La Ordenadora",
    shadow: "control, crítica o perfeccionismo defensivo",
    strength: "discernimiento, método y mejora",
    integration: "servir sin reducirte a exigencia",
  },
  Libra: {
    archetype: "La Mediadora",
    shadow: "complacer para no confrontar",
    strength: "armonía, belleza y sentido de justicia",
    integration: "elegir sin perderte en el espejo del otro",
  },
  Escorpio: {
    archetype: "La Alquimista",
    shadow: "control emocional, desconfianza o apego a la intensidad",
    strength: "profundidad, magnetismo y capacidad de transformación",
    integration: "usar la intensidad para sanar patrones, no para retenerlos",
  },
  Sagitario: {
    archetype: "La Buscadora",
    shadow: "huida hacia la promesa de algo más grande",
    strength: "visión, fe y expansión",
    integration: "hacer de la libertad una dirección, no una evasión",
  },
  Capricornio: {
    archetype: "La Arquitecta",
    shadow: "exigencia, dureza o miedo a fallar",
    strength: "estructura, madurez y construcción",
    integration: "construir sin convertirte en carga para ti misma",
  },
  Acuario: {
    archetype: "La Visionaria",
    shadow: "distancia emocional o rechazo a pertenecer",
    strength: "originalidad, visión y pensamiento propio",
    integration: "ser diferente sin aislarte",
  },
  Piscis: {
    archetype: "La Mística",
    shadow: "evasión, idealización o falta de borde",
    strength: "sensibilidad, imaginación y compasión",
    integration: "abrir la intuición sin perder suelo",
  },
};

const LIFE_PATH_MEANINGS = {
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

const PERSONAL_YEAR_MEANINGS = {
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

    const payload = normalizeInput(parseBody(event.body));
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

function assertGroqEnvironment() {
  if (!CONFIG.groqApiKey) {
    throw appError(500, "MISSING_GROQ_API_KEY", "Falta GROQ_API_KEY.");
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
    modelo: "calumira_natal_basico_v9",
    prompt:
      "Mapa natal básico generado con reglas de lectura natal y respuesta al enfoque del consultante.",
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
    etapa: "natal_basic_generated_v9",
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
  const aiResult = await generateDeepReadingByBlocks({
    payload,
    profile,
    astralChart,
  });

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
    prompt: aiResult.prompt,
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
      prompt_version: "calumira_mapa_astral_profundo_v12_mapa_interior_premium",
      signo_solar: astralChart?.planets?.sun?.sign || profile.signo.name,
      signo_lunar: astralChart?.planets?.moon?.sign || null,
      ascendente: astralChart?.ascendant?.sign?.name || null,
      dominante_elemento: astralChart?.dominant?.dominant_element || null,
      dominante_modalidad: astralChart?.dominant?.dominant_modality || null,
      numero_vida: profile.numerologia.numeroVida,
      numero_anio_personal: profile.numerologia.anioPersonal,
      generacion: "ejes_sombra_arquetipos_fortalezas_integracion_premium",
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
    etapa: "natal_deep_generated_v12_mapa_interior_premium",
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
    visual: buildVisualPayload({
      payload,
      profile,
      astralChart,
    }),
    interpretacion: {
      id: interpretacion.id,
      modelo: interpretacion.modelo,
      texto: aiResult.texto,
      tokens: aiResult.tokens,
      duracion_ms: interpretacion.duracion_ms,
    },
  });
}

async function calculateAstralChart(payload) {
  const result = await natalChartHandler({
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
  });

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
      visual: astralChart
        ? buildVisualPayload({
            payload,
            profile,
            astralChart,
          })
        : null,
      version: astralChart
        ? "calumira_mapa_astral_v12_mapa_interior_premium"
        : "calumira_natal_basico_v9",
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

async function generateDeepReadingByBlocks({
  payload,
  profile,
  astralChart,
}) {
  const sharedContext = buildSharedAstrologyContext({
    payload,
    profile,
    astralChart,
  });

  const internalGuide = buildInternalReadingGuide({
    payload,
    profile,
    astralChart,
  });

  const clientOpening = buildClientOpeningLayer({
    payload,
    profile,
    astralChart,
  });

  const prompts = BLOCKS.map((block) =>
    buildBlockPrompt({
      block,
      sharedContext,
      internalGuide,
    })
  );

  const results = [];

  for (let index = 0; index < BLOCKS.length; index += 1) {
    const block = BLOCKS[index];
    const prompt = prompts[index];

    const result = await generateBlockWithRetry({
      block,
      prompt,
      payload,
      profile,
      astralChart,
    });

    results.push(result);
    await wait(650);
  }

  const texto = sanitizePremiumText(
    [clientOpening, ...results.map((result) => result.texto)].join("\n\n")
  );

  return {
    texto,
    modelo:
      uniqueValues(results.map((result) => result.modelo)).join(" + ") ||
      CONFIG.groqModel,
    tokens:
      results.reduce((sum, result) => sum + (Number(result.tokens) || 0), 0) ||
      null,
    prompt: [
      "GUÍA INTERNA DE LECTURA — NO VISIBLE AL CLIENTE:",
      internalGuide,
      "\n--- PROMPTS DE BLOQUES ---\n",
      prompts.join("\n\n--- BLOQUE SIGUIENTE ---\n\n"),
    ].join("\n\n"),
  };
}

async function generateBlockWithRetry({
  block,
  prompt,
  payload,
  profile,
  astralChart,
}) {
  try {
    console.log(`[natal-ai] Generando ${block.id} intento 1`);

    return await callGroq(prompt, {
      maxTokens: block.maxTokens,
      temperature: 0.44,
    });
  } catch (firstError) {
    console.error(`[natal-ai] Falló ${block.id} intento 1`, firstError);
    await wait(800);

    try {
      console.log(`[natal-ai] Generando ${block.id} intento 2`);

      return await callGroq(prompt, {
        maxTokens: block.retryTokens || 2300,
        temperature: 0.34,
      });
    } catch (secondError) {
      console.error(`[natal-ai] Falló ${block.id} intento 2`, secondError);

      return {
        texto: buildLocalFallbackBlock({
          block,
          payload,
          profile,
          astralChart,
        }),
        modelo: `${CONFIG.groqModel}_fallback_local`,
        tokens: 0,
      };
    }
  }
}

async function callGroq(prompt, options = {}) {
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
        temperature: options.temperature ?? 0.42,
        max_tokens: options.maxTokens || 3000,
        messages: [
          {
            role: "system",
            content:
              "Eres un astrólogo profesional especializado en cartas natales profundas con enfoque de mapa interior junguiano no clínico. Interpretas datos calculados: Sol, Luna, Ascendente, planetas, casas por signo completo, aspectos mayores, elementos dominantes y modalidades dominantes. Puedes usar lenguaje de Persona, Sombra, arquetipo, polaridad interna, máscara, integración y fortaleza, siempre como autoconocimiento, nunca como diagnóstico psicológico. Escribes en español con tono profundo, elegante, sobrio, directo, editorial y útil. No haces horóscopos genéricos. No usas frases de relleno. No inventas datos. No afirmas destino absoluto. No prometes matrimonio, riqueza, embarazo, fechas exactas, nombres ni eventos verificables. No das asesoría médica, legal, financiera ni psicológica. No menciones IA, sistemas internos, Groq, Supabase, bases de datos, PayPal ni el nombre de la marca dentro de la lectura.",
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

function getFocusProfile(rawFocus) {
  const focus = normalizeSignName(rawFocus);

  const loveTerms = [
    "amor",
    "pareja",
    "casar",
    "casarme",
    "matrimonio",
    "relacion",
    "vinculo",
    "destino amoroso",
    "me quiere",
    "me ama",
    "sexualidad",
  ];

  const purposeTerms = [
    "proposito",
    "mision",
    "vida",
    "camino",
    "destino",
    "sentido",
    "vocacion",
    "para que",
    "direccion",
  ];

  const workTerms = [
    "trabajo",
    "profesion",
    "carrera",
    "negocio",
    "dinero",
    "finanzas",
    "empresa",
    "empleo",
  ];

  if (loveTerms.some((term) => focus.includes(term))) {
    return {
      type: "amor",
      label: "amor y vínculos",
      instruction:
        "Da más peso a Venus, Marte, Luna, Casa VII, Casa VIII, patrones de elección, deseo, apego, reciprocidad, pareja espejo y pareja de evolución. No prometas matrimonio ni describas una persona exacta como destino fijo; habla de tipo de vínculo, señales de madurez, sombra vincular y elección consciente.",
    };
  }

  if (workTerms.some((term) => focus.includes(term))) {
    return {
      type: "vocacion",
      label: "vocación, trabajo y dirección material",
      instruction:
        "Da más peso al Sol, Casa X, Saturno, Mercurio, Marte, elemento dominante, rutinas, liderazgo, trabajo útil, territorios profesionales favorables y ambientes que drenan la energía.",
    };
  }

  if (purposeTerms.some((term) => focus.includes(term))) {
    return {
      type: "proposito",
      label: "propósito, misión y dirección de vida",
      instruction:
        "Da más peso al Sol, Luna, Ascendente, Casa X, Saturno, Plutón, elemento dominante, número de vida y año personal. Desarrolla propósito como dirección, transformación, talentos, servicio, voz propia, decisiones y ambientes favorables. Evita respuestas genéricas.",
    };
  }

  return {
    type: "general",
    label: "lectura integral",
    instruction:
      "Integra identidad, vínculos, propósito, vocación, sombra, fortalezas y ciclo actual sin forzar un tema único.",
  };
}

function buildSharedAstrologyContext({
  payload,
  profile,
  astralChart,
}) {
  const n = profile.numerologia;
  const p = astralChart.planets || {};
  const asc = astralChart.ascendant || {};
  const houses = Array.isArray(astralChart.houses)
    ? astralChart.houses
    : [];
  const aspects = Array.isArray(astralChart.aspects)
    ? astralChart.aspects
    : [];
  const d = astralChart.dominant || {};
  const focusProfile = getFocusProfile(payload.pregunta || payload.enfoque || "");

  return `
DATOS DE NACIMIENTO
- Nombre: ${profile.nombre}
- Fecha: ${payload.fecha_nacimiento}
- Hora: ${payload.hora_nacimiento}
- Precisión de hora: ${payload.hora_precision || "exacta"}
- Lugar: ${payload.lugar_nacimiento}
- Enfoque de la persona: ${payload.pregunta || "No indicado"}
- Tema prioritario detectado: ${focusProfile.label}
- Instrucción de enfoque: ${focusProfile.instruction}

CARTA ASTRAL CALCULADA
- Sistema: ${astralChart?.system?.calculation || "Astronomy Engine + zodíaco tropical"}
- Sistema de casas: casas por signo completo a partir del Ascendente calculado.
- Ascendente: ${asc.formatted || "No calculado"} (${asc.sign?.element || ""}, ${asc.sign?.modality || ""})
- Elemento dominante: ${d?.dominant_element?.name || "No identificado"} (${d?.dominant_element?.count || 0})
- Modalidad dominante: ${d?.dominant_modality?.name || "No identificada"} (${d?.dominant_modality?.count || 0})

PLANETAS Y CASAS DERIVADAS
${formatPlanetLines(p, asc)}

CASAS POR SIGNO COMPLETO
${formatHouseLines(houses)}

ASPECTOS PRINCIPALES ORDENADOS POR ORBE
${formatAspectLines(aspects)}

NUMEROLOGÍA COMPLEMENTARIA
- Número de vida: ${n.numeroVida}. ${getLifePathMeaning(n.numeroVida)}
- Año personal actual: ${n.anioPersonal}. ${getPersonalYearMeaning(n.anioPersonal)}
`.trim();
}

function buildBlockPrompt({
  block,
  sharedContext,
  internalGuide,
}) {
  return `
Genera únicamente este bloque del MAPA ASTRAL PROFUNDO: ${block.id}

La persona compró una lectura personal. No expliques el producto. No vendas la marca. Entrégale una interpretación profunda, concreta, humana y aplicable.

No repitas la síntesis inicial. No vuelvas a listar posiciones como inventario. No copies literalmente la guía interna. No repitas ejes, patrones o casas si ya aparecen como resumen visual. El cuerpo del informe debe profundizar: cómo se vive, cómo se defiende, cómo ama, cómo decide, cómo trabaja, qué patrón repite, qué debe integrar y qué acción concreta puede tomar.

Usa astrología + mapa interior de inspiración junguiana sin hacerlo clínico. Puedes usar términos como Persona, Sombra, arquetipo, máscara, polaridad interna, patrón, fortaleza e integración. No uses la palabra “simbólico” como etiqueta del informe.

${sharedContext}

GUÍA INTERNA DE LECTURA — NO COPIAR LITERALMENTE
${internalGuide}

SECCIONES QUE DEBES GENERAR
${block.sections.map((section) => `- **${section}**`).join("\n")}

INSTRUCCIÓN ESPECÍFICA DEL BLOQUE
${block.instruction}

REGLAS DE CALIDAD
- Escribe en segunda persona: tú, tu, te.
- Usa tono íntimo, claro, sobrio, editorial y elegante.
- Usa símbolos astrológicos con moderación cuando aporten estructura: ☉ Sol, ☾ Luna, ASC, ♀ Venus, ♂ Marte, ♄ Saturno, ♇ Plutón.
- No uses frases de autoayuda básica.
- No uses “al entrar en tu mapa”, “aquí te presento”, “en resumen”, “en conclusión”, “sigue tu pasión”, “sigue tu corazón”, “conecta con los demás”, “lo divino”, “no tengas miedo”, “eres una persona muy especial”, “tu futuro es brillante”.
- No uses “gran capacidad”. Explica cómo opera cada fuerza en la vida concreta.
- No uses el patrón “X sugiere que...” ni “X indica que...” en cada párrafo.
- No escribas como Wikipedia ni como manual académico.
- No inventes planetas, casas, aspectos ni posiciones que no estén en los datos.
- No afirmes destino fijo ni predicciones absolutas.
- No prometas matrimonio, riqueza, embarazo, fechas exactas, nombres ni eventos verificables.
- No des asesoría médica, psicológica, legal ni financiera.
- No menciones IA, modelos, sistemas internos, bases de datos, Groq, Supabase, PayPal ni el nombre de la marca dentro de la interpretación.
- No uses “tienes trauma”, “padeces”, “diagnóstico”, “patología”, “enfermedad” ni etiquetas clínicas.
- Sombra significa parte no integrada, patrón defensivo, impulso inconsciente o potencial no reconocido. Nunca fatalismo.
- Patrón significa dinámica repetitiva de lectura, no diagnóstico clínico.
- Cada sección debe aportar una capa nueva.
- Usa párrafos amplios, ejemplos concretos, señales de sombra, señales de integración y decisiones prácticas.
- Si la pregunta es de propósito, vocación o vida, desarrolla con especial profundidad las secciones 9, 10, 11 y 12.
- Si la pregunta es de amor o pareja, desarrolla con especial profundidad las secciones 6 y 12.

FORMATO
Usa títulos en negrita exactamente como aparecen en la lista de secciones.
Escribe entre 1200 y 1800 palabras para este bloque.
`.trim();
}

function buildInternalReadingGuide({
  payload,
  profile,
  astralChart,
}) {
  const p = astralChart.planets || {};
  const asc = astralChart.ascendant || {};
  const houses = Array.isArray(astralChart.houses)
    ? astralChart.houses
    : [];
  const aspects = Array.isArray(astralChart.aspects)
    ? astralChart.aspects
    : [];
  const d = astralChart.dominant || {};
  const n = profile.numerologia;
  const focusProfile = getFocusProfile(payload.pregunta || payload.enfoque || "");
  const axes = buildCoreAxes({
    planets: p,
    ascendant: asc,
    houses,
  });
  const knots = buildAspectKnots(aspects);
  const psychology = buildPsychologyMap({
    planets: p,
    ascendant: asc,
    dominant: d,
    numerologia: n,
  });

  return `
ARQUITECTURA INTERNA
- Núcleo solar: ${formatPlanetBrief(p.sun)}.
- Necesidad emocional: ${formatPlanetBrief(p.moon)}.
- Ruta de entrada al mundo: ${asc?.formatted || "Ascendente no calculado"}.
- Elemento dominante: ${d?.dominant_element?.name || "No identificado"}.
- Modalidad dominante: ${d?.dominant_modality?.name || "No identificada"}.
- Número de vida: ${n.numeroVida}.
- Año personal: ${n.anioPersonal}.
- Enfoque prioritario: ${focusProfile.label}. ${focusProfile.instruction}

MAPA INTERIOR
- Persona / máscara: ${psychology.persona}
- Sombra principal: ${psychology.shadow}
- Fortaleza interna: ${psychology.strength}
- Integración recomendada: ${psychology.integration}
- Arquetipos activos: ${psychology.archetypes.map((item) => `${item.label}: ${item.archetype}`).join(" | ")}

EJES CENTRALES
${axes.map((axis) => `- ${axis.title}: ${axis.summary}`).join("\n")}

PATRONES CENTRALES
${knots.map((knot) => `- ${knot.title}: ${knot.aspects.join(" + ") || "sin aspectos suficientes"}. ${knot.focus}`).join("\n")}

CASAS CLAVE
${formatKeyHouseValueLines(houses)}

INTEGRACIÓN
- Pregunta guía: ${payload.pregunta || "No indicada"}.
- Tensión principal: ${buildMainTensionLine({
    sun: p.sun,
    moon: p.moon,
    ascendant: asc,
    topAspects: aspects.slice(0, 7),
  })}
- Don disponible: ${buildGiftLine({
    mercury: p.mercury,
    venus: p.venus,
    mars: p.mars,
    dominant: d,
  })}
- Riesgo de sombra: ${buildShadowLine({ dominant: d })}
- Movimiento recomendado: ${buildMovementLine({
    ascendant: asc,
    saturn: p.saturn,
    numerologia: n,
  })}
`.trim();
}

function buildClientOpeningLayer({
  payload,
  profile,
  astralChart,
}) {
  const p = astralChart.planets || {};
  const asc = astralChart.ascendant || {};
  const d = astralChart.dominant || {};
  const n = profile.numerologia;
  const focusProfile = getFocusProfile(payload.pregunta || payload.enfoque || "");

  return `
**Síntesis inicial del mapa**

Tu carta abre con una combinación central: ${formatPlanetBrief(p.sun)}, ${formatPlanetBrief(p.moon)} y Ascendente en ${asc?.formatted || "posición no disponible"}. Esta mezcla une identidad, mundo emocional y forma de presentarte ante la vida.

El elemento dominante ${d?.dominant_element?.name || "no identificado"} marca el tono principal de tu energía. La modalidad dominante ${d?.dominant_modality?.name || "no identificada"} muestra tu manera de sostener, resistir, iniciar o transformar procesos.

Tu número de vida ${n.numeroVida} y tu año personal ${n.anioPersonal} funcionan como una capa complementaria: ayudan a leer el momento actual, pero la base de este informe está en la carta astral completa.

La pregunta guía de esta lectura es: “${payload.pregunta || "No indicada"}”. El enfoque prioritario es ${focusProfile.label}. Por eso, el mapa no se leerá solo como descripción de rasgos, sino como una guía de dirección, integración y decisiones concretas.
`.trim();
}

function buildVisualPayload({
  payload,
  profile,
  astralChart,
}) {
  const p = astralChart.planets || {};
  const asc = astralChart.ascendant || {};
  const houses = Array.isArray(astralChart.houses)
    ? astralChart.houses
    : [];
  const aspects = Array.isArray(astralChart.aspects)
    ? astralChart.aspects
    : [];
  const d = astralChart.dominant || {};
  const axes = buildCoreAxes({
    planets: p,
    ascendant: asc,
    houses,
  });
  const aspectKnots = buildAspectKnots(aspects);
  const psychology = buildPsychologyMap({
    planets: p,
    ascendant: asc,
    dominant: d,
    numerologia: profile.numerologia,
  });

  return {
    title: "Mapa Astral Profundo",
    subtitle: payload.pregunta || "Lectura natal personalizada",
    glyphs: {
      sun: "☉",
      moon: "☾",
      ascendant: "ASC",
      mercury: "☿",
      venus: "♀",
      mars: "♂",
      jupiter: "♃",
      saturn: "♄",
      uranus: "♅",
      neptune: "♆",
      pluto: "♇",
    },
    mandala: {
      center: p.sun?.sign || profile.signo.name,
      inner_ring: [p.sun?.sign, p.moon?.sign, asc?.sign?.name].filter(Boolean),
      outer_ring: axes.map((axis) => axis.short),
    },
    cards: [
      {
        label: "Sol",
        value: p.sun?.formatted || profile.signo.name,
        glyph: "☉",
      },
      {
        label: "Luna",
        value: p.moon?.formatted || "No calculada",
        glyph: "☾",
      },
      {
        label: "Ascendente",
        value: asc?.formatted || "No calculado",
        glyph: "ASC",
      },
      {
        label: "Dominante",
        value: d?.dominant_element?.name || "No identificado",
        glyph: "◆",
      },
      {
        label: "Modalidad",
        value: d?.dominant_modality?.name || "No identificada",
        glyph: "◇",
      },
      {
        label: "Número de vida",
        value: String(profile.numerologia.numeroVida),
        glyph: "✦",
      },
    ],
    psychology,
    axes,
    aspect_knots: aspectKnots,
    key_houses: [1, 4, 7, 10]
      .map((number) => houses.find((house) => house.house === number))
      .filter(Boolean),
  };
}

function buildCoreAxes({
  planets,
  ascendant,
  houses,
}) {
  const h1 = houses.find((house) => house.house === 1);
  const h4 = houses.find((house) => house.house === 4);
  const h7 = houses.find((house) => house.house === 7);
  const h10 = houses.find((house) => house.house === 10);

  return [
    {
      short: "Identidad / presencia",
      title: "Eje identidad-presencia",
      summary: `☉ ${planets.sun?.sign || "Sol"}, ☾ ${planets.moon?.sign || "Luna"} y ASC ${ascendant?.sign?.name || "no calculado"} muestran cómo se cruzan voluntad, emoción y presencia. Este eje habla de cómo ocupas espacio, cómo te reconoces y qué parte de ti pide dejar de esconderse.`,
    },
    {
      short: "Profundidad emocional",
      title: "Eje de profundidad emocional",
      summary:
        "La concentración en signos y casas de agua o intensidad emocional muestra dónde buscas verdad, intimidad y transformación. Aquí se observa qué parte de ti no tolera lo superficial y necesita vivir con coherencia interna.",
    },
    {
      short: "Raíz / vocación",
      title: "Eje raíz-vocación",
      summary: `Casa IV ${h4?.sign || "no calculada"} frente a Casa X ${h10?.sign || "no calculada"}: este eje muestra cómo tu historia, tu sensación de pertenencia y tu ambición se responden entre sí. La vocación no se construye negando la raíz, sino dándole una forma madura.`,
    },
    {
      short: "Vínculo / libertad",
      title: "Eje vínculo-libertad",
      summary: `Casa I ${h1?.sign || ascendant?.sign?.name || "no calculada"} frente a Casa VII ${h7?.sign || "no calculada"}: aquí aparece la tensión entre ser tú, elegir al otro y no perder centro en el vínculo.`,
    },
  ];
}

function buildAspectKnots(aspects) {
  const list = Array.isArray(aspects) ? aspects : [];

  const love = list
    .filter((aspect) =>
      includesAny(aspect.description, ["Venus", "Luna", "Marte"])
    )
    .slice(0, 4);

  const identity = list
    .filter((aspect) =>
      includesAny(aspect.description, ["Sol", "Plutón", "Saturno"])
    )
    .slice(0, 4);

  const action = list
    .filter((aspect) =>
      includesAny(aspect.description, ["Marte", "Mercurio", "Júpiter", "Urano"])
    )
    .slice(0, 4);

  return [
    {
      title: "Patrón central 1: amor, intensidad y valor propio",
      aspects: love.map((aspect) => aspect.description),
      focus:
        "Este patrón muestra cómo se combinan deseo, necesidad emocional, lealtad y autoestima. No se interpreta como destino afectivo fijo, sino como forma de elegir, apegarte, protegerte y aprender a sostener reciprocidad.",
    },
    {
      title: "Patrón central 2: identidad, poder y transformación",
      aspects: identity.map((aspect) => aspect.description),
      focus:
        "Este patrón muestra dónde tu identidad se fortalece al dejar de reaccionar desde defensa, orgullo o control. Habla de recuperar poder personal sin endurecerte y de transformar intensidad en autoridad interna.",
    },
    {
      title: "Patrón central 3: acción, palabra y expansión",
      aspects: action.map((aspect) => aspect.description),
      focus:
        "Este patrón muestra cómo convertir impulso, palabra e ideas en movimiento concreto. La clave no es hacer más, sino actuar con dirección, estrategia y continuidad.",
    },
  ];
}

function buildPsychologyMap({
  planets,
  ascendant,
  dominant,
  numerologia,
}) {
  const sunSign = planets.sun?.sign || "";
  const moonSign = planets.moon?.sign || "";
  const ascSign = ascendant?.sign?.name || "";
  const venusSign = planets.venus?.sign || "";
  const marsSign = planets.mars?.sign || "";
  const mercurySign = planets.mercury?.sign || "";

  const sunArchetype = getArchetypeForSign(sunSign);
  const moonArchetype = getArchetypeForSign(moonSign);
  const ascArchetype = getArchetypeForSign(ascSign);
  const venusArchetype = getArchetypeForSign(venusSign);
  const marsArchetype = getArchetypeForSign(marsSign);
  const mercuryArchetype = getArchetypeForSign(mercurySign);

  const modality = dominant?.dominant_modality?.name || "";
  const element = dominant?.dominant_element?.name || "";

  return {
    persona:
      ascArchetype.archetype !== "Arquetipo no calculado"
        ? `Tu Persona se expresa a través de ${ascSign}: ${ascArchetype.archetype}. La imagen externa tiende a protegerse mostrando ${ascArchetype.strength}, aunque la sombra puede aparecer como ${ascArchetype.shadow}.`
        : "La Persona no pudo calcularse con precisión porque falta el Ascendente.",
    shadow: buildInnerShadow({
      sunSign,
      moonSign,
      ascSign,
      modality,
      element,
    }),
    strength: buildInnerStrength({
      element,
      sunArchetype,
      moonArchetype,
      ascArchetype,
    }),
    integration: buildInnerIntegration({
      modality,
      numerologia,
      sunArchetype,
      ascArchetype,
    }),
    archetypes: [
      {
        label: "☉ Sol",
        sign: sunSign,
        archetype: sunArchetype.archetype,
        shadow: sunArchetype.shadow,
        strength: sunArchetype.strength,
        integration: sunArchetype.integration,
      },
      {
        label: "☾ Luna",
        sign: moonSign,
        archetype: moonArchetype.archetype,
        shadow: moonArchetype.shadow,
        strength: moonArchetype.strength,
        integration: moonArchetype.integration,
      },
      {
        label: "ASC",
        sign: ascSign,
        archetype: ascArchetype.archetype,
        shadow: ascArchetype.shadow,
        strength: ascArchetype.strength,
        integration: ascArchetype.integration,
      },
      {
        label: "♀ Venus",
        sign: venusSign,
        archetype: venusArchetype.archetype,
        shadow: venusArchetype.shadow,
        strength: venusArchetype.strength,
        integration: venusArchetype.integration,
      },
      {
        label: "♂ Marte",
        sign: marsSign,
        archetype: marsArchetype.archetype,
        shadow: marsArchetype.shadow,
        strength: marsArchetype.strength,
        integration: marsArchetype.integration,
      },
      {
        label: "☿ Mercurio",
        sign: mercurySign,
        archetype: mercuryArchetype.archetype,
        shadow: mercuryArchetype.shadow,
        strength: mercuryArchetype.strength,
        integration: mercuryArchetype.integration,
      },
    ],
  };
}

function getArchetypeForSign(signName) {
  const normalized = normalizeSignName(signName);
  const key = Object.keys(ARCHETYPE_BY_SIGN).find((sign) => {
    return normalizeSignName(sign) === normalized;
  });

  if (!key) {
    return {
      archetype: "Arquetipo no calculado",
      shadow: "sombra no calculada",
      strength: "fortaleza no calculada",
      integration: "integración no calculada",
    };
  }

  return ARCHETYPE_BY_SIGN[key];
}

function buildInnerShadow({
  sunSign,
  moonSign,
  ascSign,
  modality,
  element,
}) {
  if (normalizeSignName(sunSign) === "escorpio") {
    return "La sombra puede aparecer como control emocional, desconfianza, apego a la intensidad o necesidad de probar la lealtad de los demás antes de mostrar vulnerabilidad.";
  }

  if (normalizeSignName(moonSign) === "leo" || normalizeSignName(ascSign) === "leo") {
    return "La sombra puede aparecer como orgullo herido, búsqueda de reconocimiento o dificultad para mostrar necesidad sin sentir que se pierde dignidad.";
  }

  if (modality === "Fija") {
    return "La sombra puede aparecer como resistencia a soltar una identidad, vínculo o forma de vida que ya cumplió su función.";
  }

  if (element === "Agua") {
    return "La sombra puede aparecer como absorción emocional, intensidad acumulada o tendencia a leer señales donde también hace falta claridad concreta.";
  }

  return "La sombra aparece cuando una parte de tu energía intenta protegerse repitiendo patrones antiguos en lugar de integrarlos con conciencia.";
}

function buildInnerStrength({
  element,
  sunArchetype,
  moonArchetype,
  ascArchetype,
}) {
  if (element === "Agua") {
    return "Tu fortaleza interna está en leer atmósferas, percibir lo no dicho y transformar intensidad emocional en criterio.";
  }

  if (element === "Fuego") {
    return "Tu fortaleza interna está en activar movimiento, presencia y coraje cuando algo necesita nacer.";
  }

  if (element === "Tierra") {
    return "Tu fortaleza interna está en construir estabilidad, dar forma a lo complejo y sostener procesos con paciencia.";
  }

  if (element === "Aire") {
    return "Tu fortaleza interna está en comprender patrones, traducir ideas y abrir perspectiva donde había confusión.";
  }

  return `Tus fortalezas se organizan entre ${sunArchetype.strength}, ${moonArchetype.strength} y ${ascArchetype.strength}.`;
}

function buildInnerIntegration({
  modality,
  numerologia,
  sunArchetype,
  ascArchetype,
}) {
  if (modality === "Fija") {
    return `La integración ocurre cuando sostienes tu centro sin quedarte atrapada en una forma antigua. Tu número de vida ${numerologia.numeroVida} pide expresar lo que antes contenías y convertirlo en dirección.`;
  }

  if (modality === "Mutable") {
    return `La integración ocurre cuando dejas de adaptarte a todo y eliges una dirección. Tu número de vida ${numerologia.numeroVida} pide darle forma a lo que percibes.`;
  }

  if (modality === "Cardinal") {
    return `La integración ocurre cuando conviertes impulso en continuidad. Tu número de vida ${numerologia.numeroVida} pide iniciar desde conciencia, no desde urgencia.`;
  }

  return `La integración ocurre cuando unes ${sunArchetype.integration} con ${ascArchetype.integration}.`;
}

function buildLocalFallbackBlock({
  block,
  payload,
  profile,
  astralChart,
}) {
  const p = astralChart.planets || {};
  const asc = astralChart.ascendant || {};
  const houses = Array.isArray(astralChart.houses)
    ? astralChart.houses
    : [];
  const aspects = Array.isArray(astralChart.aspects)
    ? astralChart.aspects
    : [];
  const axes = buildCoreAxes({
    planets: p,
    ascendant: asc,
    houses,
  });
  const knots = buildAspectKnots(aspects);
  const psychology = buildPsychologyMap({
    planets: p,
    ascendant: asc,
    dominant: astralChart.dominant || {},
    numerologia: profile.numerologia,
  });
  const focusProfile = getFocusProfile(payload.pregunta || payload.enfoque || "");
  const h10 = houses.find((house) => house.house === 10);

  if (block.id === "identidad_sombra") {
    return `
**1. Lectura de los ejes centrales**

El mapa visual ya muestra la arquitectura general. Aquí la lectura va un paso más adentro: los ejes no son adornos, son tensiones vivas. En tu caso, ${formatPlanetBrief(p.sun)}, ${formatPlanetBrief(p.moon)} y Ascendente en ${asc?.formatted || "posición no disponible"} forman una combinación intensa entre voluntad, emoción y presencia. Hay una parte de ti que necesita profundidad, otra que necesita ser vista y otra que aprende a entrar en la vida con fuerza, dignidad y control de imagen.

**${axes[0]?.title || "Eje identidad-presencia"}**
${axes[0]?.summary || "Este eje muestra cómo se organiza tu identidad visible y tu manera de ocupar espacio."} Cuando este eje está integrado, no necesitas demostrar fuerza todo el tiempo: tu presencia habla por sí misma. Cuando está en sombra, puedes sentir que debes sostener una versión demasiado firme de ti, incluso cuando por dentro necesitas pausa, ternura o contención.

**${axes[1]?.title || "Eje de profundidad emocional"}**
${axes[1]?.summary || "Este eje muestra cómo se expresa tu mundo interno y qué tipo de verdad emocional buscas."} Tu energía no se satisface con explicaciones livianas. Necesitas comprender el fondo de las cosas: lo que se calla, lo que se repite, lo que se desea, lo que se teme. Este don puede darte una lectura fina de personas y situaciones, pero también puede volverse carga si intentas descifrarlo todo antes de permitirte vivir.

**${axes[2]?.title || "Eje raíz-vocación"}**
${axes[2]?.summary || "Este eje conecta memoria, raíz, dirección profesional y construcción de una vida con sentido."} La vocación no aparece como una etiqueta única. Aparece como una forma de madurar tu historia: tomar lo que te hizo intensa, perceptiva y resistente, y convertirlo en criterio, método, voz o servicio.

**${axes[3]?.title || "Eje vínculo-libertad"}**
${axes[3]?.summary || "Este eje muestra cómo se cruzan identidad, relación y necesidad de autonomía."} Este eje pide una lección clara: no perderte en el vínculo, pero tampoco esconderte detrás de una autosuficiencia rígida. El equilibrio está en elegir relaciones, trabajos y proyectos donde puedas estar presente sin tener que defender tu valor a cada momento.

**2. Núcleo emocional e identidad**

Tu identidad solar se organiza desde ${formatPlanetBrief(p.sun)}. El Sol describe dónde buscas centro, dirección y sentido de vida. En esta posición, el propósito rara vez nace de lo superficial: nace de atravesar procesos, mirar verdades incómodas, transformar etapas y desarrollar una mirada que no se asusta ante lo profundo.

Tu mundo emocional se lee desde ${formatPlanetBrief(p.moon)}. La Luna muestra lo que necesitas para sentirte viva por dentro. Aquí aparece una necesidad de reconocimiento emocional, expresión y dignidad afectiva. No se trata solo de “querer atención”; se trata de necesitar que tu mundo interno tenga un lugar visible, noble y respetado.

El Ascendente en ${asc?.formatted || "posición no disponible"} muestra cómo empiezas los ciclos y cómo los demás suelen percibir tu energía. Esta entrada al mundo puede darte presencia, magnetismo y autoridad natural. Pero también puede exigirte demasiado: como si tuvieras que verte fuerte, clara o segura incluso cuando estás procesando algo complejo por dentro.

La tarea central es unir estas tres capas: profundidad del Sol, expresión lunar y presencia ascendente. Cuando estas piezas se separan, puedes sentir intensidad interna, necesidad de ser vista y defensa externa funcionando en direcciones distintas. Cuando se integran, aparece una identidad madura: intensa sin ser reactiva, visible sin depender de aprobación, profunda sin vivir atrapada en control.

**3. Persona, máscara y defensa interna**

${psychology.persona}

La máscara no es falsa por sí misma. Es una forma de protección y adaptación. El problema aparece cuando esa máscara se vuelve una armadura y ya no permite que tu mundo interno respire. En tu mapa, la defensa interna puede aparecer como fortaleza externa, reserva emocional, ironía, control de lo que muestras o necesidad de observar mucho antes de confiar.

Esta defensa suele activarse cuando algo toca vulnerabilidad: rechazo, pérdida de control, falta de reciprocidad, exposición emocional o sensación de no ser reconocida. En esos momentos, la Persona intenta protegerte mostrando presencia, distancia o autosuficiencia. La integración consiste en no castigar esa defensa, sino preguntarte qué está intentando cuidar.

Una Persona madura no oculta tu sensibilidad: la administra. Te permite estar en el mundo con elegancia, límites y presencia, sin negar que también necesitas descanso, ternura, validación interna y espacios donde no tengas que demostrar nada.

**4. Sombra principal e integración**

${psychology.shadow}

La sombra no es un defecto. Es una parte de tu energía que todavía no encontró una forma consciente de expresarse. En tu caso, puede aparecer cuando la intensidad se mezcla con miedo a perder poder, cuando el deseo se vuelve apego, cuando el orgullo impide pedir lo que necesitas o cuando la desconfianza intenta proteger una sensibilidad que no quiere volver a ser herida.

La integración no consiste en negar esa sombra, sino en reconocer cuándo aparece, qué intenta proteger y qué parte de ti necesita madurar. ${psychology.integration}

Una señal de integración es que dejas de necesitar pruebas constantes para confiar en tu dirección. Otra señal es que puedes sostener una emoción intensa sin convertirla de inmediato en decisión, sospecha, distancia o control. La sombra se vuelve aliada cuando aprendes a leerla como información: te muestra dónde hay miedo, dónde hay deseo, dónde hay una necesidad no nombrada y dónde tu poder necesita una forma más limpia.
`.trim();
  }

  if (block.id === "patrones_vinculos") {
    return `
**5. Patrones centrales del mapa**

**${knots[0]?.title || "Patrón central 1: amor, intensidad y valor propio"}**
Aspectos integrados: ${knots[0]?.aspects?.join(" · ") || "sin aspectos suficientes"}. ${knots[0]?.focus || ""}

Este patrón puede vivirse como una tensión entre deseo profundo, necesidad de lealtad y miedo a no recibir la misma intensidad que entregas. No habla de un destino afectivo cerrado; habla de cómo eliges, cómo te vinculas, cómo pruebas la solidez del otro y cómo aprendes a distinguir profundidad real de apego emocional.

**${knots[1]?.title || "Patrón central 2: identidad, poder y transformación"}**
Aspectos integrados: ${knots[1]?.aspects?.join(" · ") || "sin aspectos suficientes"}. ${knots[1]?.focus || ""}

Este patrón muestra una zona de poder personal. Puede darte resistencia, magnetismo y una capacidad fuerte para renacer después de etapas difíciles. En sombra, puede volverse control, orgullo defensivo o dificultad para soltar versiones antiguas de ti. Integrado, se convierte en autoridad interna: sabes cuándo cerrar, cuándo transformar y cuándo dejar de justificar lo que ya no sostiene tu vida.

**${knots[2]?.title || "Patrón central 3: acción, palabra y expansión"}**
Aspectos integrados: ${knots[2]?.aspects?.join(" · ") || "sin aspectos suficientes"}. ${knots[2]?.focus || ""}

Este patrón muestra cómo tu mente, tu impulso y tu deseo de avanzar pueden trabajar juntos. En sombra, puede sentirse como dispersión, exceso de análisis o acciones tomadas desde urgencia. Integrado, te da estrategia: puedes nombrar lo complejo, moverte con inteligencia y convertir una visión interna en pasos concretos.

**6. Amor, deseo y patrones vinculares**

${formatPlanetBrief(p.venus)} y ${formatPlanetBrief(p.mars)} describen una forma de amar que no se sostiene con tibieza. Venus muestra cómo eliges, qué te atrae, cómo recibes afecto y qué tipo de vínculo despierta tu deseo de profundidad. Marte muestra cómo actúas cuando deseas algo, cómo persigues una respuesta y cómo defiendes tu impulso.

En tu mapa, el amor no puede sostenerse solo con promesas bonitas. Necesitas coherencia, presencia y una sensación de verdad. La atracción puede nacer de la intensidad, pero la estabilidad necesita algo más: reciprocidad emocional, palabra clara, deseo con dirección y una persona capaz de sostener conversaciones reales, no solo momentos intensos.

La sombra vincular aparece cuando confundes profundidad con fusión, lealtad con aguante o deseo con destino. Una relación puede sentirse muy fuerte y aun así no ser sana para tu centro. Tu mapa pide aprender a distinguir entre pareja espejo y pareja de evolución. La pareja espejo activa tu herida, tu orgullo, tu ansiedad o tu necesidad de control. La pareja de evolución también puede tocar zonas profundas, pero no te obliga a traicionarte para sostener el vínculo.

Si la pregunta gira en torno a amor o pareja, la clave no es pedirle al mapa un nombre exacto. La clave es mirar el patrón: quién te devuelve centro, quién te hace actuar desde miedo, quién te ofrece presencia real y quién solo intensifica una parte tuya que ya necesita madurar.

**7. Mente, palabra y estrategia**

Con ${formatPlanetBrief(p.mercury)}, tu mente necesita leer debajo de la superficie. No procesa solo datos: busca intención, motivo, grieta, patrón. Esta lucidez puede ser una herramienta poderosa cuando la usas para ordenar, estudiar, crear estrategia o nombrar lo que estaba confuso.

Tu palabra puede tener filo, precisión y magnetismo. Cuando estás centrada, puedes decir lo que otros rodean, detectar contradicciones y convertir una intuición en argumento. Cuando estás en sombra, puedes callar demasiado hasta acumular intensidad, o hablar desde defensa cuando algo toca una zona sensible.

La estrategia está en no usar tu mente solo para protegerte. También puede servirte para construir: método, escritura, análisis, consultoría, investigación, comunicación profunda, gestión de crisis, lectura de procesos o creación de sistemas. Tu mente funciona mejor cuando tiene una pregunta potente y un objetivo claro.

**8. Fortalezas psicológicas del mapa**

${psychology.strength}

Tus fortalezas no son solo cualidades bonitas: son recursos de integración. Cuando aparecen con conciencia, te ayudan a transformar intensidad en criterio, presencia en liderazgo y sensibilidad en dirección. Cuando aparecen sin conciencia, pueden convertirse en defensa, orgullo, control o agotamiento.

Entre tus fortalezas principales aparece la capacidad de leer lo que no se dice. Eso puede servirte en relaciones, trabajo, creación, estrategia y toma de decisiones. También aparece una fuerza de presencia: cuando decides ocupar tu lugar, tu energía no pasa desapercibida. La tercera fortaleza es la resiliencia transformadora: no se trata de aguantar por aguantar, sino de convertir experiencia en comprensión y comprensión en dirección.

La pregunta práctica es esta: ¿dónde estás usando tus dones solo para sobrevivir, y dónde puedes empezar a usarlos para construir algo con forma? Ahí está una diferencia importante. El mismo mapa que te hace intensa también puede hacerte precisa. El mismo mapa que te hace sensible también puede hacerte estratégica. El mismo mapa que te vuelve profunda también puede ayudarte a crear una vida con más poder propio.
`.trim();
  }

  const purposeExtra =
    focusProfile.type === "proposito"
      ? "Como tu pregunta apunta a propósito, el mapa debe leerse como una brújula de dirección. No busca darte una profesión única, sino mostrar qué tipo de energía vienes a ordenar y ofrecer. Tu propósito aparece cuando unes profundidad, expresión y utilidad: mirar lo que otros evitan, darle lenguaje a lo complejo y convertir experiencia en una forma de guía, creación, método o transformación."
      : "";

  const loveExtra =
    focusProfile.type === "amor"
      ? "Como tu pregunta apunta a vínculos, este mapa pide leer propósito también desde la forma en que amas. Hay relaciones que despiertan intensidad pero no dirección; otras te devuelven centro. El propósito afectivo no está en encontrar a alguien que complete tu historia, sino en elegir desde una identidad más completa."
      : "";

  return `
**9. Propósito de vida según tu mapa**

Tu propósito no se reduce a una profesión. Se expresa como una forma de estar en el mundo: convertir intensidad en criterio, experiencia en voz propia y sensibilidad en dirección. Con el número de vida ${profile.numerologia.numeroVida}, tu camino también pide expresión; con el año personal ${profile.numerologia.anioPersonal}, el ciclo actual abre una etapa donde comunicar, crear y mostrarte tiene más peso.

${purposeExtra}

${loveExtra}

Lo que vienes a transformar no es solo una situación externa, sino la forma en que reaccionas cuando sientes que pierdes control, reconocimiento o claridad. Tu mapa pide transformar la intensidad en lucidez, la sensibilidad en criterio y la necesidad de reconocimiento en presencia propia.

Lo que vienes a expresar es una voz más precisa. Una forma de mirar lo complejo sin huir de ello. Una capacidad para convertir experiencias intensas en comprensión útil. Esto puede manifestarse en creación, análisis, liderazgo, enseñanza, escritura, orientación, gestión de procesos, investigación, trabajo con crisis, transformación personal o construcción de proyectos con identidad propia.

Los territorios favorables son aquellos donde hay profundidad, autonomía, estrategia, comunicación, transformación y posibilidad de construir algo con sello personal. Los ambientes que activan tu energía son los que te permiten pensar, decidir, crear y tener una función real. Los ambientes que la apagan son los que te obligan a reducir tu percepción, callar tu criterio o sostener una versión demasiado pequeña de ti.

**10. Vocación aplicada y dirección profesional**

Tu mapa favorece roles donde puedas leer lo que no está dicho, investigar causas, transformar procesos, comunicar con intensidad, sostener criterio propio, trabajar con temas complejos y construir algo estable desde una visión personal.

La Casa X en ${h10?.sign || "posición no disponible"} habla de dirección profesional, reputación y legado. No marca una sola carrera; marca un estilo de construcción. Tu vocación necesita forma, constancia y valor tangible. No basta con sentir intensidad o tener visión: el mapa pide convertir eso en estructura, oferta, método, lenguaje, servicio o proyecto.

Mercurio muestra la forma en que piensas y comunicas. Marte muestra cómo actúas. Saturno muestra dónde debes madurar. Cuando estas fuerzas trabajan juntas, aparece una ruta profesional más clara: observar, ordenar, decidir, comunicar y sostener. Tu trabajo ideal no debería vaciarte para probar tu valor; debería permitirte usar tu profundidad con estrategia.

Los ambientes adecuados para ti son aquellos con autonomía, responsabilidad real, posibilidad de análisis y margen para mejorar algo. Los ambientes menos favorables son los excesivamente superficiales, caóticos sin propósito, rígidos sin sentido o donde tu percepción se vuelve amenaza para quienes prefieren no mirar el fondo de las cosas.

**11. Ciclo actual y patrón de evolución**

El año personal ${profile.numerologia.anioPersonal} marca un clima de expresión, visibilidad y movimiento creativo. Este ciclo te pide poner en palabras lo que antes cargabas en silencio, probar una forma más clara de mostrarte y revisar qué elecciones realmente acompañan la identidad que estás construyendo.

La evolución de este momento no consiste en acelerar todo. Consiste en elegir mejor dónde pones tu energía. Un año personal 3 puede abrir comunicación, exposición, creatividad, vínculos, movimiento y oportunidades de mostrar una versión más expresiva de ti. Pero también puede dispersarte si no hay dirección.

El patrón de evolución es este: dejar de vivir la intensidad como algo que solo se siente y empezar a usarla como algo que construye. No todo lo que te mueve merece tu entrega. No todo lo que te atrae merece tu tiempo. No todo lo que sabes percibir necesita convertirse en carga. Tu ciclo actual pide seleccionar.

**12. Mapa de integración personal**

1. **☾ Luna: arquetipo emocional.** Sombra: buscar reconocimiento donde tienes que encogerte. Integración: expresarte sin pedir permiso emocional. Práctica: observa dónde te vuelves pequeña para ser aceptada. Señal de avance: te expresas sin negociar tu dignidad.

2. **♀ Venus: arquetipo vincular.** Sombra: confundir profundidad con apego. Integración: amar sin convertir intensidad en deuda. Práctica: separa deseo, lealtad y miedo a perder. Señal de avance: eliges vínculos por coherencia, no por ansiedad.

3. **♂ Marte: arquetipo de acción.** Sombra: responder desde impulso o dispersión. Integración: ordenar la palabra antes de actuar. Práctica: escribe primero lo que quieres defender. Señal de avance: tus acciones tienen dirección, no solo fuerza.

4. **♄ Saturno: arquetipo de madurez.** Sombra: convertir exigencia en castigo. Integración: construir con ritmo y estructura. Práctica: define un paso semanal medible. Señal de avance: avanzas sin agotarte por demostrar.

5. **Casa X: arquetipo vocacional.** Sombra: querer intensidad sin forma. Integración: construir una vocación estable. Práctica: traduce tu visión en oferta, método o sistema. Señal de avance: tu trabajo se vuelve más claro.

6. **Casa VII: arquetipo del espejo.** Sombra: sostener vínculos por historia, culpa o promesa. Integración: elegir compañía desde conciencia. Práctica: identifica qué relación te expande y cuál te drena. Señal de avance: eliges sin culpa automática.

7. **☉ Sol: arquetipo central.** Sombra: alimentar una identidad que ya no te representa. Integración: cerrar una versión antigua. Práctica: nombra qué conducta vas a retirar. Señal de avance: sientes más coherencia que nostalgia.

**13. Cierre del mapa**

Tu mapa no te pide ser más intensa; te pide ser más precisa con tu intensidad. No te pide apagar la sensibilidad; te pide darle forma. No te pide esperar una señal perfecta; te pide reconocer dónde tu energía ya sabe.

La dirección aparece cuando dejas de justificar lo que te fragmenta y empiezas a construir desde lo que te devuelve centro. Tu carta muestra una fuerza que no nació para vivir en superficie: nació para mirar, transformar, expresar y construir una vida con más coherencia interna.

El cierre real de este mapa no es una frase bonita. Es una decisión: dejar de usar tu profundidad solo para resistir y empezar a usarla para elegir. Cuando tu presencia, tu deseo, tu palabra y tu vocación se alinean, tu energía deja de sentirse como peso y empieza a sentirse como camino.
`.trim();
}

function formatPlanetBrief(planet) {
  if (!planet) {
    return "No calculado";
  }

  return `${planet.label || "Planeta"} en ${planet.formatted || planet.sign || "posición no disponible"}`;
}

function formatKeyHouseValueLines(houses) {
  const selected = [1, 4, 7, 10]
    .map((number) => houses.find((house) => house.house === number))
    .filter(Boolean);

  if (!selected.length) {
    return "- Casas principales no disponibles.";
  }

  return selected
    .map((house) => `- Casa ${house.house} en ${house.sign}: ${house.meaning}.`)
    .join("\n");
}

function buildMainTensionLine({
  sun,
  moon,
  ascendant,
  topAspects,
}) {
  const firstTense = topAspects.find((aspect) => {
    const name = String(aspect.aspect || "").toLowerCase();

    return (
      name.includes("cuadratura") ||
      name.includes("oposición") ||
      name.includes("conjunción")
    );
  });

  if (firstTense) {
    return `${firstTense.description} muestra una tensión que debe traducirse en decisión consciente, no en reacción automática.`;
  }

  return `La combinación de ${sun?.sign || "tu Sol"}, ${moon?.sign || "tu Luna"} y Ascendente ${ascendant?.sign?.name || ""} pide coherencia entre intensidad interna, necesidad emocional y presencia externa.`;
}

function buildGiftLine({
  mercury,
  venus,
  mars,
  dominant,
}) {
  const element = dominant?.dominant_element?.name || "";

  if (element === "Agua") {
    return "leer atmósferas, detectar verdades emocionales y convertir intensidad en criterio.";
  }

  if (element === "Tierra") {
    return "volver concreto lo complejo y construir estabilidad sin perder sensibilidad.";
  }

  if (element === "Aire") {
    return "nombrar patrones, conectar ideas y abrir conversación donde había confusión.";
  }

  if (element === "Fuego") {
    return "activar movimiento, sostener coraje y encender dirección en momentos de estancamiento.";
  }

  return `usar tu mente (${mercury?.sign || "Mercurio"}), tu deseo (${mars?.sign || "Marte"}) y tu forma de valorar (${venus?.sign || "Venus"}) como brújula práctica.`;
}

function buildShadowLine({
  dominant,
}) {
  const modality = dominant?.dominant_modality?.name || "";

  if (modality === "Fija") {
    return "quedarte demasiado tiempo sosteniendo una forma, vínculo o identidad que ya pidió transformación.";
  }

  if (modality === "Mutable") {
    return "adaptarte tanto que tu energía se disperse antes de tomar posición.";
  }

  if (modality === "Cardinal") {
    return "empezar desde urgencia y abandonar el proceso cuando exige paciencia.";
  }

  return "confundir intensidad con dirección y reacción con verdad.";
}

function buildMovementLine({
  ascendant,
  saturn,
  numerologia,
}) {
  const ascSign = ascendant?.sign?.name || "tu Ascendente";
  const saturnSign = saturn?.sign || "Saturno";

  return `tomar tu presencia ${ascSign} como punto de partida, ordenar la exigencia de ${saturnSign} y usar el año personal ${numerologia.anioPersonal} como ciclo de práctica consciente.`;
}

function sanitizePremiumText(text) {
  return String(text || "")
    .replace(/en conclusión,?/gi, "")
    .replace(/en resumen,?/gi, "")
    .replace(/aquí te presento/gi, "")
    .replace(/lectura simbólica/gi, "lectura profunda")
    .replace(/psicología simbólica/gi, "mapa interior")
    .replace(/complejos simbólicos/gi, "patrones centrales")
    .replace(/complejo simbólico/gi, "patrón central")
    .replace(/defensa simbólica/gi, "defensa interna")
    .replace(/sombra simbólica/gi, "sombra")
    .replace(/karma simbólico/gi, "patrones repetitivos")
    .replace(/simbólico/gi, "interior")
    .replace(/simbólica/gi, "interna")
    .replace(/diagnóstico/gi, "lectura profunda")
    .replace(/trauma/gi, "herida interna")
    .replace(/patología/gi, "patrón")
    .replace(/enfermedad/gi, "tensión")
    .replace(/\n{3,}/g, "\n\n")
    .replace(/[ \t]{2,}/g, " ")
    .replace(/ +\n/g, "\n")
    .replace(/\n +/g, "\n")
    .trim();
}

function buildNatalProfile(payload) {
  const signo = getSunSign(payload.fecha_nacimiento);

  return {
    nombre: payload.nombre || "Consultante",
    fecha_nacimiento: payload.fecha_nacimiento,
    hora_nacimiento: payload.hora_nacimiento || null,
    lugar_nacimiento: payload.lugar_nacimiento || null,
    signo,
    numerologia: buildNumerology(payload.fecha_nacimiento),
    birthParts: getBirthParts(payload.fecha_nacimiento),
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
  const enfoqueRespuesta = buildBasicFocusResponse({
    enfoque: payload.pregunta || payload.enfoque || "",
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

Esta es una lectura inicial. El Mapa Astral Profundo abre Sol, Luna, Ascendente, planetas personales, casas, aspectos, misión, vínculos, vocación, sombra, fortalezas internas, arquetipos y ciclo actual.`;
}

function buildBasicFocusResponse({
  enfoque,
  signo,
  numeroVida,
  anioPersonal,
}) {
  const cleanFocus = String(enfoque || "").trim();

  if (!cleanFocus) {
    return `Tu puerta de entrada:
Tu mapa muestra una energía que necesita dirección. No se trata solo de saber tu signo, sino de entender desde dónde decides, qué parte de ti está lista para madurar y qué ciclo se está abriendo ahora.`;
  }

  const lower = cleanFocus.toLowerCase();

  const isLove = [
    "amor",
    "pareja",
    "casar",
    "casarme",
    "matrimonio",
    "relación",
    "relacion",
    "vínculo",
    "vinculo",
    "me quiere",
    "me ama",
  ].some((word) => lower.includes(word));

  const isPurpose = [
    "propósito",
    "proposito",
    "misión",
    "mision",
    "camino",
    "destino",
    "vida",
  ].some((word) => lower.includes(word));

  const isWork = [
    "trabajo",
    "vocación",
    "vocacion",
    "carrera",
    "dinero",
    "negocio",
    "profesión",
    "profesion",
  ].some((word) => lower.includes(word));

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

function formatPlanetLines(planets, ascendant) {
  return [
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
  ]
    .map((key) => {
      const planet = planets[key];

      if (!planet) {
        return null;
      }

      const houseNumber = deriveWholeSignHouse(planet.sign, ascendant);

      return `- ${planet.label}: ${planet.formatted} | Elemento: ${planet.element} | Modalidad: ${planet.modality}${houseNumber ? ` | Casa derivada: Casa ${houseNumber}` : ""}`;
    })
    .filter(Boolean)
    .join("\n");
}

function deriveWholeSignHouse(signName, ascendant) {
  const ascendantIndex = ascendant?.sign?.index;
  const planetIndex = getZodiacIndex(signName);

  if (typeof ascendantIndex !== "number" || typeof planetIndex !== "number") {
    return null;
  }

  return ((planetIndex - ascendantIndex + 12) % 12) + 1;
}

function getZodiacIndex(signName) {
  const normalized = normalizeSignName(signName);
  const index = ZODIAC_ORDER.findIndex((item) => {
    return normalizeSignName(item) === normalized;
  });

  return index >= 0 ? index : null;
}

function normalizeSignName(value) {
  return String(value || "")
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

function formatHouseLines(houses) {
  if (!houses.length) {
    return "- No hay casas calculadas.";
  }

  return houses
    .map((house) => {
      return `- Casa ${house.house}: ${house.sign} ${house.symbol} | ${house.meaning}`;
    })
    .join("\n");
}

function formatAspectLines(aspects) {
  if (!aspects.length) {
    return "- No se detectaron aspectos mayores principales dentro del orbe definido.";
  }

  return aspects
    .slice(0, 12)
    .map((aspect) => {
      return `- ${aspect.description} | Orbe: ${aspect.orb}° | Distancia: ${aspect.distance}°`;
    })
    .join("\n");
}

function includesAny(value, terms) {
  const normalized = normalizeSignName(value);

  return terms.some((term) => {
    return normalized.includes(normalizeSignName(term));
  });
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
  const [ruler, polarity, naturalHouse, basic] = SIGN_INFO[name];

  return {
    name,
    symbol,
    element,
    modality,
    ruler,
    polarity,
    naturalHouse,
    basic,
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
  return (
    LIFE_PATH_MEANINGS[number] ||
    "Habla de un camino de autoconocimiento y evolución personal."
  );
}

function getPersonalYearMeaning(number) {
  return (
    PERSONAL_YEAR_MEANINGS[number] ||
    "Es una etapa de revisión y crecimiento."
  );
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

function uniqueValues(values) {
  return [...new Set(values.filter(Boolean))];
}

function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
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