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
    id: "bloque_1_identidad",
    title: "Bloque 1 · Arquitectura de identidad",
    maxTokens: 2500,
    retryTokens: 1800,
    sections: [
      "1. Núcleo visible e identidad profunda",
      "2. Contradicciones internas principales",
      "3. Sol, Luna y Ascendente como sistema",
      "4. Lo que esta carta protege",
      "5. Lo que esta carta viene a desarrollar",
    ],
    instruction:
      "Integra Sol, Luna, Ascendente, elemento dominante y modalidad dominante como una arquitectura simbólica. No expliques cada símbolo como glosario. Traduce la combinación en decisiones, vínculos, poder personal, necesidad emocional y forma de sostener presencia. No uses 'Al entrar en tu mapa', 'En resumen', 'sugiere que tienes una capacidad' ni 'profunda conexión'.",
  },
  {
    id: "bloque_2_mecanica_astral",
    title: "Bloque 2 · Mecánica astral aplicada",
    maxTokens: 2900,
    retryTokens: 2000,
    sections: [
      "6. Mente, palabra y estrategia",
      "7. Amor, deseo y valor propio",
      "8. Acción, conflicto y dirección",
      "9. Expansión, límites y madurez",
      "10. Casas principales: identidad, raíz, vínculo y vocación",
      "11. Aspectos prioritarios del mapa",
      "12. Elemento y modalidad dominantes",
    ],
    instruction:
      "Usa Mercurio, Venus, Marte, Júpiter, Saturno, casas derivadas, casas I/IV/VII/X y aspectos por orbe. Cada aspecto debe explicarse en tres capas: cómo se siente, qué patrón activa y cómo se usa con conciencia. No repitas 'esto sugiere'. No uses 'bienestar', 'hábitos saludables' ni 'equilibrio trabajo-vida' como salida genérica.",
  },
  {
    id: "bloque_3_valor_calumira",
    title: "Bloque 3 · Integración Calumira",
    maxTokens: 3000,
    retryTokens: 2200,
    sections: [
      "13. Misión personal y propósito",
      "14. Amor y vínculos",
      "15. Vocación, dinero y dirección profesional",
      "16. Karma simbólico y patrones repetitivos",
      "17. Ciclo actual",
      "18. Mapa de acción personal",
      "19. Cierre Calumira",
    ],
    instruction:
      "Responde el enfoque de la persona. En 'Mapa de acción personal', crea 7 acciones específicas conectadas a la carta, cada una con decisión, práctica concreta y señal de avance. No menciones salud, terapia, diagnóstico, riqueza, promesas, futuro brillante, prosperidad feliz ni consejos genéricos. El cierre debe sonar como Calumira: sobrio, memorable, directo y útil.",
  },
];

const FORBIDDEN_REPLACEMENTS = [
  [/en conclusión,?/gi, ""],
  [/en resumen,?/gi, ""],
  [/aquí te presento/gi, ""],
  [/al entrar en tu mapa astral,?/gi, "Tu mapa abre con una tensión clara:"],
  [/parece que/gi, ""],
  [/podemos ver/gi, ""],
  [/esto sugiere que tienes una capacidad para/gi, "esto marca una forma de"],
  [/sugiere que tienes una capacidad para/gi, "marca una forma de"],
  [/sugiere que tienes una gran capacidad para/gi, "marca una forma intensa de"],
  [/sugiere que podrías experimentar/gi, "puede sentirse como"],
  [/sugiere que/gi, "señala que"],
  [/indica que tienes una capacidad para/gi, "marca una forma de"],
  [/tienes una gran capacidad para/gi, "puedes aprender a"],
  [/sigue tu corazón/gi, "elige con claridad"],
  [/sigue tu pasión/gi, "ordena tu deseo"],
  [/tu futuro es brillante/gi, "tu dirección se fortalece cuando actúas con conciencia"],
  [/futuro más próspero y feliz/gi, "camino más consciente y coherente"],
  [/próspero y feliz/gi, "consciente y coherente"],
  [/no tengas miedo/gi, "actúa con presencia"],
  [/lo divino/gi, "lo simbólico"],
  [/que la luz de[^.]+\./gi, ""],
  [/cuida tu salud[^.]*\./gi, "ordena tu energía cotidiana con límites, descanso y presencia."],
  [/hábitos saludables/gi, "rutinas conscientes"],
  [/límites saludables/gi, "límites claros"],
  [/bienestar y productividad/gi, "presencia, orden y dirección"],
  [/bienestar/gi, "centro interno"],
  [/gran capacidad/gi, "capacidad"],
  [/conexión profunda/gi, "vínculo real"],
  [/conectar con los demás/gi, "vincularte desde presencia"],
  [/persona muy especial/gi, "persona con una configuración particular"],
];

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
      prompt_version: "calumira_mapa_astral_profundo_v7_estable_valor",
      signo_solar: astralChart?.planets?.sun?.sign || profile.signo.name,
      signo_lunar: astralChart?.planets?.moon?.sign || null,
      ascendente: astralChart?.ascendant?.sign?.name || null,
      dominante_elemento: astralChart?.dominant?.dominant_element || null,
      dominante_modalidad: astralChart?.dominant?.dominant_modality || null,
      numero_vida: profile.numerologia.numeroVida,
      numero_anio_personal: profile.numerologia.anioPersonal,
      generacion: "bloques_paralelos_con_reintento_y_respaldo_local",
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
    etapa: "natal_deep_generated_v7_stable_value_astrological",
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
      version: astralChart
        ? "calumira_mapa_astral_v7_estable_valor"
        : "calumira_natal_basico_v5",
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

async function generateDeepReadingByBlocks({ payload, profile, astralChart }) {
  const sharedContext = buildSharedAstrologyContext({
    payload,
    profile,
    astralChart,
  });

  const valueLayer = buildCalumiraValueLayer({
    payload,
    profile,
    astralChart,
  });

  const prompts = BLOCKS.map((block) =>
    buildBlockPrompt({
      block,
      sharedContext,
      valueLayer,
    })
  );

  const results = await Promise.all(
    prompts.map((prompt, index) =>
      generateBlockWithRetry({
        block: BLOCKS[index],
        prompt,
        payload,
        profile,
        astralChart,
      })
    )
  );

  const rawText = [
    valueLayer,
    ...results.map((result) => result.texto),
  ].join("\n\n");

  const texto = sanitizePremiumText(rawText);

  return {
    texto,
    modelo:
      uniqueValues(results.map((result) => result.modelo)).join(" + ") ||
      CONFIG.groqModel,
    tokens:
      results.reduce((sum, result) => sum + (Number(result.tokens) || 0), 0) ||
      null,
    prompt: [
      "CAPA DE VALOR LOCAL CALUMIRA:",
      valueLayer,
      "\n--- PROMPTS DE BLOQUES ---\n",
      prompts.join("\n\n--- BLOQUE SIGUIENTE ---\n\n"),
    ].join("\n\n"),
  };
}

async function generateBlockWithRetry({ block, prompt, payload, profile, astralChart }) {
  try {
    console.log(`[natal-ai] Generando ${block.id} intento 1`);

    return await callGroq(prompt, {
      maxTokens: block.maxTokens,
      temperature: 0.43,
    });
  } catch (firstError) {
    console.error(`[natal-ai] Falló ${block.id} intento 1`, firstError);
    await wait(700);

    try {
      console.log(`[natal-ai] Generando ${block.id} intento 2`);

      return await callGroq(prompt, {
        maxTokens: block.retryTokens || 1800,
        temperature: 0.36,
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
        temperature: options.temperature ?? 0.43,
        max_tokens: options.maxTokens || 2600,
        messages: [
          {
            role: "system",
            content:
              "Eres el motor astrológico profesional de Calumira. Interpretas cartas natales a partir de datos astrológicos calculados: Sol, Luna, Ascendente, planetas, casas por signo completo, aspectos mayores, elementos dominantes y modalidades dominantes. Escribes en español con tono profundo, elegante, sobrio, directo y útil. No haces horóscopos genéricos. No usas frases de relleno. No inventas datos. No afirmas destino absoluto. No prometes matrimonio, riqueza, embarazo, fechas exactas, nombres ni eventos verificables. No das asesoría médica, legal, financiera ni psicológica. No mencionas IA, sistemas internos, Groq, Supabase, bases de datos ni PayPal.",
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

function buildSharedAstrologyContext({ payload, profile, astralChart }) {
  const numerologia = profile.numerologia;
  const planets = astralChart.planets || {};
  const ascendant = astralChart.ascendant || {};
  const houses = Array.isArray(astralChart.houses) ? astralChart.houses : [];
  const aspects = Array.isArray(astralChart.aspects) ? astralChart.aspects : [];
  const dominant = astralChart.dominant || {};

  return `
DATOS DE NACIMIENTO
- Nombre: ${profile.nombre}
- Fecha: ${payload.fecha_nacimiento}
- Hora: ${payload.hora_nacimiento}
- Precisión de hora: ${payload.hora_precision || "exacta"}
- Lugar: ${payload.lugar_nacimiento}
- Enfoque de la persona: ${payload.pregunta || "No indicado"}

CARTA ASTRAL CALCULADA
- Sistema: ${astralChart?.system?.calculation || "Astronomy Engine + zodíaco tropical"}
- Sistema de casas: casas por signo completo a partir del Ascendente calculado.
- Ascendente: ${ascendant.formatted || "No calculado"} (${ascendant.sign?.element || ""}, ${ascendant.sign?.modality || ""})
- Elemento dominante: ${dominant?.dominant_element?.name || "No identificado"} (${dominant?.dominant_element?.count || 0})
- Modalidad dominante: ${dominant?.dominant_modality?.name || "No identificada"} (${dominant?.dominant_modality?.count || 0})

PLANETAS Y CASAS DERIVADAS
${formatPlanetLines(planets, ascendant)}

CASAS POR SIGNO COMPLETO
${formatHouseLines(houses)}

ASPECTOS PRINCIPALES ORDENADOS POR ORBE
${formatAspectLines(aspects)}

NUMEROLOGÍA COMPLEMENTARIA
- Número de vida: ${numerologia.numeroVida}. ${getLifePathMeaning(numerologia.numeroVida)}
- Año personal actual: ${numerologia.anioPersonal}. ${getPersonalYearMeaning(numerologia.anioPersonal)}
`.trim();
}

function buildBlockPrompt({ block, sharedContext, valueLayer }) {
  return `
Genera únicamente este bloque del MAPA ASTRAL PROFUNDO CALUMIRA:
${block.title}

La persona no compró un horóscopo: compró una herramienta de lectura personal.
Este producto debe sentirse distinto a los mapas gratuitos de internet porque:
- usa la carta calculada,
- integra contradicciones internas,
- traduce símbolos en decisiones reales,
- entrega una brújula práctica,
- responde el enfoque de la persona,
- evita relleno espiritual o frases de autoayuda.

Debes escribir solo las secciones indicadas para este bloque, con los números y títulos exactos.
No incluyas introducción adicional fuera de las secciones.

${sharedContext}

CAPA DE VALOR CALUMIRA YA INCLUIDA EN EL INFORME
No repitas esta capa literalmente. Úsala como guía para profundizar:
${valueLayer}

SECCIONES QUE DEBES GENERAR
${block.sections.map((section) => `- **${section}**`).join("\n")}

INSTRUCCIÓN ESPECÍFICA DEL BLOQUE
${block.instruction}

REGLAS DE CALIDAD
- Escribe en segunda persona: tú, tu, te.
- Usa tono íntimo, claro, sobrio y elegante.
- No uses frases de autoayuda básica.
- No uses “al entrar en tu mapa”, “aquí te presento”, “en resumen”, “en conclusión”, “sigue tu pasión”, “sigue tu corazón”, “conecta con los demás”, “lo divino”, “no tengas miedo”, “eres una persona muy especial”, “tu futuro es brillante”.
- No uses “gran capacidad”. Explica cómo opera cada fuerza en la vida concreta.
- No uses el patrón “X sugiere que...” ni “X indica que...” en cada párrafo.
- No escribas como Wikipedia ni como manual académico.
- No inventes planetas, casas, aspectos ni posiciones que no estén en los datos.
- No afirmes destino fijo ni predicciones absolutas.
- No prometas matrimonio, riqueza, embarazo, fechas exactas, nombres ni eventos verificables.
- No des asesoría médica, psicológica, legal ni financiera.
- No menciones IA, modelos, sistemas internos, bases de datos, Groq, Supabase ni PayPal.
- Karma significa patrón repetitivo, memoria emocional, aprendizaje o dinámica transformable. Nunca fatalismo.
- Cada sección debe aportar una capa nueva.
- Usa párrafos amplios, con ejemplos simbólicos y decisiones concretas.
- No cierres el bloque con despedida.

FORMATO
Usa títulos en negrita exactamente así: **1. Núcleo visible e identidad profunda**
Escribe entre 900 y 1400 palabras para este bloque.
`.trim();
}

function buildCalumiraValueLayer({ payload, profile, astralChart }) {
  const planets = astralChart.planets || {};
  const ascendant = astralChart.ascendant || {};
  const houses = Array.isArray(astralChart.houses) ? astralChart.houses : [];
  const aspects = Array.isArray(astralChart.aspects) ? astralChart.aspects : [];
  const dominant = astralChart.dominant || {};
  const numerologia = profile.numerologia;

  const sun = planets.sun;
  const moon = planets.moon;
  const mercury = planets.mercury;
  const venus = planets.venus;
  const mars = planets.mars;
  const jupiter = planets.jupiter;
  const saturn = planets.saturn;
  const topAspects = aspects.slice(0, 7);

  return `
**Brújula Calumira del mapa**

Esta sección resume lo que vuelve único este informe frente a una carta natal automática: no solo enumera posiciones; ordena el mapa en ejes de decisión, tensiones prioritarias y señales prácticas.

**Arquitectura base**
- Núcleo solar: ${formatPlanetBrief(sun)}. Marca la forma en que construyes identidad, voluntad y dirección consciente.
- Necesidad emocional: ${formatPlanetBrief(moon)}. Muestra lo que tu mundo interno necesita para sentirse visto, sostenido y regulado.
- Ruta de entrada al mundo: ${ascendant?.formatted || "Ascendente no calculado"}. Describe cómo inicias ciclos, cómo te perciben y qué tipo de presencia estás aprendiendo a ocupar.
- Elemento dominante: ${dominant?.dominant_element?.name || "No identificado"}. Es el tono que más pesa en tu mapa.
- Modalidad dominante: ${dominant?.dominant_modality?.name || "No identificada"}. Describe tu forma de sostener, cambiar o iniciar procesos.
- Número de vida: ${numerologia.numeroVida}. Funciona como hilo complementario, no como sustituto de la carta.
- Año personal: ${numerologia.anioPersonal}. Señala el clima simbólico del ciclo actual.

**Matriz de lectura rápida**
- Identidad y raíz: ${formatPlanetBrief(sun)} + Casa ${deriveWholeSignHouse(sun?.sign, ascendant) || "?"}. Tu centro no se entiende solo por el signo solar; también por el área de vida donde ese Sol busca hacerse dueño de sí.
- Emoción y visibilidad: ${formatPlanetBrief(moon)} + Casa ${deriveWholeSignHouse(moon?.sign, ascendant) || "?"}. Tu necesidad emocional se activa cuando hay exposición, reconocimiento, refugio o pertenencia.
- Mente y estrategia: ${formatPlanetBrief(mercury)} + Casa ${deriveWholeSignHouse(mercury?.sign, ascendant) || "?"}. Aquí se ve cómo procesas, decides, nombras y defiendes tu lectura de la realidad.
- Amor y valor propio: ${formatPlanetBrief(venus)} + Casa ${deriveWholeSignHouse(venus?.sign, ascendant) || "?"}. Aquí aparecen patrones de deseo, elección afectiva y autoestima.
- Acción y conflicto: ${formatPlanetBrief(mars)} + Casa ${deriveWholeSignHouse(mars?.sign, ascendant) || "?"}. Este punto muestra cómo tomas iniciativa, cómo discutes, cómo deseas y cómo puedes dispersarte o enfocarte.
- Expansión y límite: ${formatPlanetBrief(jupiter)} / ${formatPlanetBrief(saturn)}. Este eje muestra dónde creces y dónde la vida te pide estructura.

**Aspectos prioritarios por orbe**
${formatTopAspectValueLines(topAspects)}

**Casas de destino práctico**
${formatKeyHouseValueLines(houses)}

**Diferencial Calumira**
- Pregunta guía del mapa: ${payload.pregunta || "No indicada"}.
- Tensión principal a observar: ${buildMainTensionLine({ sun, moon, ascendant, dominant, topAspects })}
- Don utilizable: ${buildGiftLine({ mercury, venus, mars, jupiter, dominant })}
- Riesgo de sombra: ${buildShadowLine({ sun, moon, mars, saturn, dominant })}
- Movimiento recomendado: ${buildMovementLine({ ascendant, saturn, numerologia })}
`.trim();
}

function buildLocalFallbackBlock({ block, payload, profile, astralChart }) {
  const planets = astralChart.planets || {};
  const ascendant = astralChart.ascendant || {};
  const houses = Array.isArray(astralChart.houses) ? astralChart.houses : [];
  const aspects = Array.isArray(astralChart.aspects) ? astralChart.aspects : [];
  const dominant = astralChart.dominant || {};
  const sun = planets.sun;
  const moon = planets.moon;
  const mercury = planets.mercury;
  const venus = planets.venus;
  const mars = planets.mars;
  const jupiter = planets.jupiter;
  const saturn = planets.saturn;

  if (block.id === "bloque_1_identidad") {
    return `
**1. Núcleo visible e identidad profunda**

Tu mapa se organiza alrededor de ${formatPlanetBrief(sun)}, ${formatPlanetBrief(moon)} y un Ascendente en ${ascendant?.formatted || "posición no disponible"}. Esta combinación habla de una identidad que no se conforma con respuestas superficiales: necesita vivir con intensidad, sentirse reconocida y sostener una presencia que no se esconda. El Sol muestra dónde buscas centro; la Luna muestra qué necesita tu mundo interno; el Ascendente muestra cómo empiezas los ciclos y cómo tu energía toca a los demás antes de que expliques quién eres.

El elemento dominante ${dominant?.dominant_element?.name || "no identificado"} marca el tono principal del mapa, mientras la modalidad ${dominant?.dominant_modality?.name || "no identificada"} muestra la forma en que sostienes los procesos. Esta mezcla debe leerse como una brújula: no estás aquí para copiar una ruta ajena, sino para reconocer qué partes de ti piden dirección, qué partes piden expresión y qué partes necesitan dejar de reaccionar desde viejas defensas.

**2. Contradicciones internas principales**

La tensión central no está en tener una sola identidad, sino en integrar varias necesidades a la vez. Una parte de ti busca profundidad y verdad; otra necesita ser vista, elegida o reconocida; otra aprende a ocupar espacio con más seguridad. Cuando estas fuerzas no dialogan, puedes vivir entre intensidad interna y presencia externa, entre deseo de control y necesidad de afecto, entre intuición y orgullo.

**3. Sol, Luna y Ascendente como sistema**

El Sol describe la voluntad; la Luna, la memoria emocional; el Ascendente, la puerta de entrada. Cuando estos tres puntos se integran, dejas de pedirle a una sola área de tu vida que cargue con todo. Tu centro se fortalece cuando tu emoción tiene lugar, tu presencia tiene forma y tus decisiones no se toman desde urgencia.

**4. Lo que esta carta protege**

Esta carta protege tu derecho a no vivir en automático. Protege tu sensibilidad, tu intensidad y tu necesidad de coherencia. También protege tu poder de observar lo que otros evitan mirar, pero te pide no usar esa percepción para encerrarte, probar a los demás o sostener vínculos que ya perdieron verdad.

**5. Lo que esta carta viene a desarrollar**

Viene a desarrollar una presencia más ordenada: sentir sin desbordarte, amar sin perder centro, decidir sin esperar garantías absolutas y construir una identidad que no dependa de aprobación externa. Tu avance empieza cuando lo profundo deja de ser carga y se convierte en criterio.`.trim();
  }

  if (block.id === "bloque_2_mecanica_astral") {
    return `
**6. Mente, palabra y estrategia**

Con ${formatPlanetBrief(mercury)}, tu mente necesita leer debajo de la superficie. No procesa solo datos: busca intención, motivo, grieta, patrón. Esa lucidez puede ser una herramienta poderosa cuando la usas para ordenar, estudiar, crear estrategia o nombrar lo que estaba confuso. La sombra aparece cuando la mente se queda buscando señales hasta perder paz.

**7. Amor, deseo y valor propio**

${formatPlanetBrief(venus)} y ${formatPlanetBrief(mars)} describen una forma de amar que no se sostiene con tibieza. Venus muestra cómo eliges y recibes afecto; Marte, cómo deseas, persigues o defiendes tu impulso. La clave no está en vivir vínculos más intensos, sino más conscientes: amor que no te borre, deseo que no te disperse y lealtad que no se confunda con aguantar lo que te quita centro.

**8. Acción, conflicto y dirección**

Marte muestra dónde se activa tu fuerza. Cuando esa energía no tiene dirección, puede salir como impaciencia, palabra filosa, evasión o impulso. Cuando se ordena, se vuelve capacidad para moverte, defender una idea, iniciar conversaciones necesarias y salir de la espera.

**9. Expansión, límites y madurez**

${formatPlanetBrief(jupiter)} abre posibilidades; ${formatPlanetBrief(saturn)} pide estructura. El mapa no te pide elegir entre crecer o disciplinarte: te pide unir ambas cosas. Crecer sin estructura dispersa; estructura sin visión apaga. Tu madurez aparece cuando dejas de esperar el momento perfecto y empiezas a construir con lo que ya sabes.

**10. Casas principales: identidad, raíz, vínculo y vocación**

${formatKeyHouseValueLines(houses)}

Estas casas muestran el eje práctico del mapa: quién eres, de dónde vienes, cómo te vinculas y hacia dónde construyes reputación o legado. Si una de estas áreas se desordena, las demás lo sienten.

**11. Aspectos prioritarios del mapa**

${formatTopAspectValueLines(aspects.slice(0, 7))}

Los aspectos no son sentencias; son dinámicas. Un aspecto tenso no significa fracaso: muestra dónde hay fricción que puede volverse conciencia. Un aspecto fluido no garantiza resultado: muestra un talento que necesita intención.

**12. Elemento y modalidad dominantes**

El predominio de ${dominant?.dominant_element?.name || "tu elemento dominante"} habla de la forma en que tu energía tiende a responder primero. La modalidad ${dominant?.dominant_modality?.name || "dominante"} muestra tu ritmo: cómo sostienes, cambias o inicias. El equilibrio no consiste en negar ese patrón, sino en usarlo sin que te gobierne.`.trim();
  }

  return `
**13. Misión personal y propósito**

Tu propósito no se reduce a una profesión. Se expresa como una forma de estar en el mundo: convertir intensidad en criterio, experiencia en voz propia y sensibilidad en dirección. Con el número de vida ${profile.numerologia.numeroVida}, tu camino también pide expresión; con el año personal ${profile.numerologia.anioPersonal}, el ciclo actual abre una etapa donde comunicar, crear y mostrarte tiene más peso.

**14. Amor y vínculos**

En vínculos, tu carta pide presencia y honestidad emocional. No se trata de encontrar una persona que resuelva tu mapa, sino de elegir relaciones donde tu intensidad no sea usada contra ti y donde tu necesidad de ser vista no te obligue a negociar tu centro. El vínculo compatible no es el que promete más, sino el que sostiene coherencia.

**15. Vocación, dinero y dirección profesional**

La dirección profesional se fortalece cuando unes profundidad, método y expresión. Tu mapa favorece caminos donde puedas leer patrones, transformar procesos, comunicar criterio o sostener una visión propia. No necesitas una vocación que te haga pequeña; necesitas una estructura donde tu percepción tenga utilidad concreta.

**16. Karma simbólico y patrones repetitivos**

El karma simbólico aquí se entiende como patrón: aquello que se repite hasta que lo miras con otra conciencia. Puede aparecer como sostener demasiado, reaccionar desde orgullo, querer controlar lo incierto o confundir intensidad con verdad. La salida no es negar lo que sientes, sino decidir desde un lugar menos automático.

**17. Ciclo actual**

El año personal ${profile.numerologia.anioPersonal} marca un clima de expresión, visibilidad y movimiento creativo. Este ciclo te pide poner en palabras lo que antes cargabas en silencio, probar una forma más clara de mostrarte y revisar qué elecciones realmente acompañan la identidad que estás construyendo.

**18. Mapa de acción personal**

1. **Ordena tu pregunta central.** Decisión: elige una sola pregunta por ciclo. Práctica: escríbela y responde qué decisión concreta depende de ella. Señal de avance: menos ruido mental y más claridad de acción.
2. **Separa intensidad de evidencia.** Decisión: no tomar cada emoción como prueba absoluta. Práctica: espera, observa hechos y luego decide. Señal de avance: respondes con más centro.
3. **Dale forma a tu voz.** Decisión: expresar lo que sabes sin esperar permiso. Práctica: convierte una idea en texto, servicio, conversación o proyecto. Señal de avance: tu criterio empieza a circular.
4. **Revisa tus lealtades.** Decisión: no sostener vínculos solo por historia. Práctica: identifica qué relación te expande y cuál te drena. Señal de avance: eliges sin culpa automática.
5. **Construye estructura para tu sensibilidad.** Decisión: no vivir solo desde percepción. Práctica: pon fechas, límites y pasos concretos. Señal de avance: lo intuitivo se vuelve acción.
6. **Usa el conflicto como información.** Decisión: no huir de la fricción importante. Práctica: pregunta qué valor está siendo tocado. Señal de avance: discutes menos para ganar y más para aclarar.
7. **Cierra una versión antigua.** Decisión: dejar de alimentar una identidad que ya no te representa. Práctica: nombra qué conducta vas a retirar. Señal de avance: sientes más coherencia que nostalgia.

**19. Cierre Calumira**

Tu mapa no te pide ser más intensa; te pide ser más precisa con tu intensidad. No te pide apagar la sensibilidad; te pide darle forma. No te pide esperar una señal perfecta; te pide reconocer dónde tu energía ya sabe. La dirección aparece cuando dejas de justificar lo que te fragmenta y empiezas a construir desde lo que te devuelve centro.`.trim();
}

function formatPlanetBrief(planet) {
  if (!planet) return "No calculado";
  return `${planet.label || "Planeta"} en ${planet.formatted || planet.sign || "posición no disponible"}`;
}

function formatTopAspectValueLines(aspects) {
  if (!aspects.length) {
    return "- No se detectaron aspectos mayores prioritarios dentro del orbe definido.";
  }

  return aspects
    .map((aspect, index) => {
      return `- ${index + 1}. ${aspect.description} — orbe ${aspect.orb}°. Clave Calumira: ${getAspectValueKeyword(aspect)}.`;
    })
    .join("\n");
}

function getAspectValueKeyword(aspect) {
  const name = String(aspect?.aspect || "").toLowerCase();
  const description = String(aspect?.description || "").toLowerCase();

  if (name.includes("conjunción")) {
    return "fusión de fuerzas que no puedes separar; pide conciencia para que no opere en automático";
  }

  if (name.includes("cuadratura")) {
    return "fricción interna que se vuelve motor cuando deja de vivirse como sabotaje";
  }

  if (name.includes("oposición")) {
    return "polaridad que exige diálogo entre dos necesidades";
  }

  if (name.includes("trígono")) {
    return "talento natural que conviene usar con intención";
  }

  if (name.includes("sextil")) {
    return "oportunidad práctica que se activa con decisión";
  }

  if (description.includes("plut")) {
    return "transformación, intensidad y recuperación de poder personal";
  }

  if (description.includes("saturno")) {
    return "madurez, límite y construcción";
  }

  return "punto de aprendizaje aplicable";
}

function formatKeyHouseValueLines(houses) {
  const keys = [1, 4, 7, 10];
  const selected = keys
    .map((number) => houses.find((house) => house.house === number))
    .filter(Boolean);

  if (!selected.length) {
    return "- Casas principales no disponibles.";
  }

  return selected
    .map((house) => `- Casa ${house.house} en ${house.sign}: ${house.meaning}.`)
    .join("\n");
}

function buildMainTensionLine({ sun, moon, ascendant, topAspects }) {
  const firstTenseAspect = topAspects.find((aspect) => {
    const name = String(aspect.aspect || "").toLowerCase();
    return name.includes("cuadratura") || name.includes("oposición") || name.includes("conjunción");
  });

  if (firstTenseAspect) {
    return `${firstTenseAspect.description} muestra una tensión que debe traducirse en decisión consciente, no en reacción automática.`;
  }

  return `La combinación de ${sun?.sign || "tu Sol"}, ${moon?.sign || "tu Luna"} y Ascendente ${ascendant?.sign?.name || ""} pide coherencia entre intensidad interna, necesidad emocional y presencia externa.`;
}

function buildGiftLine({ mercury, venus, mars, jupiter, dominant }) {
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

function buildShadowLine({ dominant }) {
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

function buildMovementLine({ ascendant, saturn, numerologia }) {
  const ascSign = ascendant?.sign?.name || "tu Ascendente";
  const saturnSign = saturn?.sign || "Saturno";
  return `tomar tu presencia ${ascSign} como punto de partida, ordenar la exigencia de ${saturnSign} y usar el año personal ${numerologia.anioPersonal} como ciclo de práctica consciente.`;
}

function sanitizePremiumText(text) {
  let output = String(text || "").trim();

  for (const [pattern, replacement] of FORBIDDEN_REPLACEMENTS) {
    output = output.replace(pattern, replacement);
  }

  output = output
    .replace(/\n{3,}/g, "\n\n")
    .replace(/[ \t]{2,}/g, " ")
    .replace(/ +\n/g, "\n")
    .replace(/\n +/g, "\n")
    .trim();

  return output;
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

function formatPlanetLines(planets, ascendant) {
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

      const houseNumber = deriveWholeSignHouse(planet.sign, ascendant);
      const houseText = houseNumber ? ` | Casa derivada: Casa ${houseNumber}` : "";

      return `- ${planet.label}: ${planet.formatted} | Elemento: ${planet.element} | Modalidad: ${planet.modality}${houseText}`;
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
      return `- ${aspect.description} | Orbe: ${aspect.orb}° | Distancia: ${aspect.distance}°`;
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