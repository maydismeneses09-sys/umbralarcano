const Astronomy = require("astronomy-engine");

const HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json",
};

const ZODIAC_SIGNS = [
  { name: "Aries", symbol: "♈", element: "Fuego", modality: "Cardinal" },
  { name: "Tauro", symbol: "♉", element: "Tierra", modality: "Fija" },
  { name: "Géminis", symbol: "♊", element: "Aire", modality: "Mutable" },
  { name: "Cáncer", symbol: "♋", element: "Agua", modality: "Cardinal" },
  { name: "Leo", symbol: "♌", element: "Fuego", modality: "Fija" },
  { name: "Virgo", symbol: "♍", element: "Tierra", modality: "Mutable" },
  { name: "Libra", symbol: "♎", element: "Aire", modality: "Cardinal" },
  { name: "Escorpio", symbol: "♏", element: "Agua", modality: "Fija" },
  { name: "Sagitario", symbol: "♐", element: "Fuego", modality: "Mutable" },
  { name: "Capricornio", symbol: "♑", element: "Tierra", modality: "Cardinal" },
  { name: "Acuario", symbol: "♒", element: "Aire", modality: "Fija" },
  { name: "Piscis", symbol: "♓", element: "Agua", modality: "Mutable" },
];

const CITY_DATABASE = [
  {
    key: "panama-panama",
    city: "Panamá",
    country: "Panamá",
    latitude: 8.9824,
    longitude: -79.5199,
    timezone: "America/Panama",
    utcOffsetMinutes: -300,
  },
  {
    key: "la chorrera-panama",
    city: "La Chorrera",
    country: "Panamá",
    latitude: 8.8803,
    longitude: -79.7833,
    timezone: "America/Panama",
    utcOffsetMinutes: -300,
  },
  {
    key: "colon-panama",
    city: "Colón",
    country: "Panamá",
    latitude: 9.3592,
    longitude: -79.9014,
    timezone: "America/Panama",
    utcOffsetMinutes: -300,
  },
  {
    key: "david-panama",
    city: "David",
    country: "Panamá",
    latitude: 8.4273,
    longitude: -82.4308,
    timezone: "America/Panama",
    utcOffsetMinutes: -300,
  },
  {
    key: "santiago-panama",
    city: "Santiago",
    country: "Panamá",
    latitude: 8.1000,
    longitude: -80.9833,
    timezone: "America/Panama",
    utcOffsetMinutes: -300,
  },
  {
    key: "chitre-panama",
    city: "Chitré",
    country: "Panamá",
    latitude: 7.9667,
    longitude: -80.4333,
    timezone: "America/Panama",
    utcOffsetMinutes: -300,
  },
  {
    key: "bogota-colombia",
    city: "Bogotá",
    country: "Colombia",
    latitude: 4.7110,
    longitude: -74.0721,
    timezone: "America/Bogota",
    utcOffsetMinutes: -300,
  },
  {
    key: "medellin-colombia",
    city: "Medellín",
    country: "Colombia",
    latitude: 6.2442,
    longitude: -75.5812,
    timezone: "America/Bogota",
    utcOffsetMinutes: -300,
  },
  {
    key: "madrid-espana",
    city: "Madrid",
    country: "España",
    latitude: 40.4168,
    longitude: -3.7038,
    timezone: "Europe/Madrid",
    utcOffsetMinutes: 60,
  },
  {
    key: "barcelona-espana",
    city: "Barcelona",
    country: "España",
    latitude: 41.3874,
    longitude: 2.1686,
    timezone: "Europe/Madrid",
    utcOffsetMinutes: 60,
  },
  {
    key: "mexico-mexico",
    city: "Ciudad de México",
    country: "México",
    latitude: 19.4326,
    longitude: -99.1332,
    timezone: "America/Mexico_City",
    utcOffsetMinutes: -360,
  },
  {
    key: "miami-estados unidos",
    city: "Miami",
    country: "Estados Unidos",
    latitude: 25.7617,
    longitude: -80.1918,
    timezone: "America/New_York",
    utcOffsetMinutes: -300,
  },
];

const PLANETS = [
  { key: "sun", label: "Sol", body: "Sun" },
  { key: "moon", label: "Luna", body: "Moon" },
  { key: "mercury", label: "Mercurio", body: "Mercury" },
  { key: "venus", label: "Venus", body: "Venus" },
  { key: "mars", label: "Marte", body: "Mars" },
  { key: "jupiter", label: "Júpiter", body: "Jupiter" },
  { key: "saturn", label: "Saturno", body: "Saturn" },
  { key: "uranus", label: "Urano", body: "Uranus" },
  { key: "neptune", label: "Neptuno", body: "Neptune" },
  { key: "pluto", label: "Plutón", body: "Pluto" },
];

const MAJOR_ASPECTS = [
  { name: "Conjunción", angle: 0, orb: 8 },
  { name: "Sextil", angle: 60, orb: 5 },
  { name: "Cuadratura", angle: 90, orb: 6 },
  { name: "Trígono", angle: 120, orb: 6 },
  { name: "Oposición", angle: 180, orb: 8 },
];

exports.handler = async function handler(event) {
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

    const input = parseBody(event.body);
    const payload = normalizeInput(input);

    validatePayload(payload);

    const location = resolveLocation(payload);
    const birthDateTimeUtc = buildUtcDate(payload, location);
    const chart = buildNatalChart({
      birthDateTimeUtc,
      payload,
      location,
    });

    return response(200, {
      ok: true,
      etapa: "natal_chart_calculated_v1",
      input: {
        nombre: payload.nombre,
        fecha_nacimiento: payload.fecha_nacimiento,
        hora_nacimiento: payload.hora_nacimiento,
        ciudad_nacimiento: payload.ciudad_nacimiento,
        pais_nacimiento: payload.pais_nacimiento,
        lugar_nacimiento: payload.lugar_nacimiento,
      },
      location,
      time: {
        local_date: payload.fecha_nacimiento,
        local_time: payload.hora_nacimiento,
        timezone: location.timezone,
        utc_offset_minutes: location.utcOffsetMinutes,
        utc_iso: birthDateTimeUtc.toISOString(),
      },
      chart,
    });
  } catch (error) {
    console.error("[natal-chart-error]", error);

    return response(error.statusCode || 500, {
      ok: false,
      error: error.code || "INTERNAL_ERROR",
      message: error.publicMessage || "No se pudo calcular la carta natal.",
      details: error.details || null,
    });
  }
};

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
  const fecha =
    cleanText(input.fecha_nacimiento || input.fechaNacimiento || input.fecha || "");

  const hora =
    cleanText(input.hora_nacimiento || input.horaNacimiento || input.hora || "");

  const ciudad =
    cleanText(input.ciudad_nacimiento || input.ciudadNacimiento || input.ciudad || "");

  const pais =
    cleanText(input.pais_nacimiento || input.paisNacimiento || input.pais || "");

  return {
    nombre: cleanText(input.nombre || input.name || ""),
    fecha_nacimiento: fecha,
    hora_nacimiento: hora,
    hora_precision: cleanText(input.hora_precision || "exacta"),
    ciudad_nacimiento: ciudad,
    pais_nacimiento: pais,
    lugar_nacimiento:
      cleanText(input.lugar_nacimiento || input.lugarNacimiento || "") ||
      [ciudad, pais].filter(Boolean).join(", "),
    enfoque: cleanText(input.enfoque || input.pregunta || ""),
    pregunta: cleanText(input.pregunta || input.enfoque || ""),
  };
}

function validatePayload(payload) {
  if (!payload.fecha_nacimiento) {
    throw appError(
      400,
      "MISSING_BIRTH_DATE",
      "Falta fecha de nacimiento."
    );
  }

  if (!/^\d{4}-\d{2}-\d{2}$/.test(payload.fecha_nacimiento)) {
    throw appError(
      400,
      "INVALID_BIRTH_DATE",
      "La fecha debe venir en formato YYYY-MM-DD."
    );
  }

  if (!payload.hora_nacimiento) {
    throw appError(
      400,
      "MISSING_BIRTH_TIME",
      "Falta hora de nacimiento."
    );
  }

  if (!/^\d{2}:\d{2}$/.test(payload.hora_nacimiento)) {
    throw appError(
      400,
      "INVALID_BIRTH_TIME",
      "La hora debe venir en formato HH:MM."
    );
  }

  if (!payload.ciudad_nacimiento || !payload.pais_nacimiento) {
    throw appError(
      400,
      "MISSING_BIRTH_PLACE",
      "Falta ciudad o país de nacimiento."
    );
  }
}

function resolveLocation(payload) {
  const wantedCity = normalizeLocationText(payload.ciudad_nacimiento);
  const wantedCountry = normalizeLocationText(payload.pais_nacimiento);

  const exact = CITY_DATABASE.find((item) => {
    return (
      normalizeLocationText(item.city) === wantedCity &&
      normalizeLocationText(item.country) === wantedCountry
    );
  });

  if (exact) {
    return {
      ...exact,
      source: "local_city_database",
    };
  }

  const partial = CITY_DATABASE.find((item) => {
    const city = normalizeLocationText(item.city);
    const country = normalizeLocationText(item.country);

    return (
      city.includes(wantedCity) ||
      wantedCity.includes(city) ||
      country.includes(wantedCountry) ||
      wantedCountry.includes(country)
    );
  });

  if (partial) {
    return {
      ...partial,
      source: "local_city_database_partial_match",
      warning:
        "La ciudad/país se resolvió por coincidencia parcial. Conviene verificar coordenadas.",
    };
  }

  throw appError(
    400,
    "LOCATION_NOT_FOUND",
    "Todavía no tengo esa ciudad en la base local. Para esta primera prueba usa Panamá, La Chorrera, Colón, David, Santiago, Chitré, Bogotá, Medellín, Madrid, Barcelona, Ciudad de México o Miami.",
    {
      ciudad: payload.ciudad_nacimiento,
      pais: payload.pais_nacimiento,
    }
  );
}

function buildUtcDate(payload, location) {
  const [year, month, day] = payload.fecha_nacimiento.split("-").map(Number);
  const [hour, minute] = payload.hora_nacimiento.split(":").map(Number);

  const localAsUtc = Date.UTC(year, month - 1, day, hour, minute, 0);
  const utcMs = localAsUtc - location.utcOffsetMinutes * 60 * 1000;

  return new Date(utcMs);
}

function buildNatalChart({ birthDateTimeUtc, payload, location }) {
  const planets = calculatePlanets(birthDateTimeUtc);
  const dominant = calculateDominants(planets);
  const ascendant = calculateApproxAscendant({
    birthDateTimeUtc,
    location,
  });

  const houses = buildWholeSignHouses(ascendant.sign.index);
  const aspects = calculateMajorAspects(planets);

  return {
    system: {
      calculation: "Astronomy Engine + zodíaco tropical aproximado",
      house_system: "Casas por signo completo, usando ascendente aproximado",
      note:
        "Motor MVP: calcula longitudes eclípticas planetarias y ascendente aproximado. Las casas se presentan por signo completo.",
    },
    birth: {
      nombre: payload.nombre || "Consultante",
      fecha_nacimiento: payload.fecha_nacimiento,
      hora_nacimiento: payload.hora_nacimiento,
      hora_precision: payload.hora_precision,
      lugar_nacimiento: payload.lugar_nacimiento,
    },
    location: {
      city: location.city,
      country: location.country,
      latitude: location.latitude,
      longitude: location.longitude,
      timezone: location.timezone,
      source: location.source,
      warning: location.warning || null,
    },
    ascendant,
    houses,
    planets,
    aspects,
    dominant,
  };
}

function calculatePlanets(date) {
  const result = {};

  for (const planet of PLANETS) {
    const longitude = getBodyLongitude(planet.body, date);
    const sign = getZodiacPosition(longitude);

    result[planet.key] = {
      key: planet.key,
      label: planet.label,
      longitude: round(longitude, 4),
      sign: sign.name,
      symbol: sign.symbol,
      degree: sign.degree,
      minute: sign.minute,
      formatted: `${sign.degree}°${String(sign.minute).padStart(2, "0")}′ ${sign.name}`,
      element: sign.element,
      modality: sign.modality,
    };
  }

  return result;
}

function getBodyLongitude(bodyName, date) {
  if (bodyName === "Sun") {
    const sun = Astronomy.SunPosition(date);
    return normalizeDegrees(sun.elon);
  }

  const body = Astronomy.Body[bodyName];

  if (!body) {
    throw appError(
      500,
      "ASTRONOMY_BODY_NOT_FOUND",
      `No se encontró el cuerpo astronómico: ${bodyName}.`
    );
  }

  const vector = Astronomy.GeoVector(body, date, false);
  const ecliptic = Astronomy.Ecliptic(vector);

  return normalizeDegrees(ecliptic.elon);
}

function calculateApproxAscendant({ birthDateTimeUtc, location }) {
  const lst = localSiderealTimeDegrees(birthDateTimeUtc, location.longitude);
  const obliquity = 23.4392911;
  const latitudeRad = degreesToRadians(location.latitude);
  const thetaRad = degreesToRadians(lst);
  const epsilonRad = degreesToRadians(obliquity);

  const numerator = -Math.cos(thetaRad);
  const denominator =
    Math.sin(thetaRad) * Math.cos(epsilonRad) +
    Math.tan(latitudeRad) * Math.sin(epsilonRad);

  let asc = radiansToDegrees(Math.atan2(numerator, denominator));
  asc = normalizeDegrees(asc);

  const sign = getZodiacPosition(asc);

  return {
    longitude: round(asc, 4),
    sign: {
      name: sign.name,
      symbol: sign.symbol,
      index: sign.index,
      element: sign.element,
      modality: sign.modality,
    },
    degree: sign.degree,
    minute: sign.minute,
    formatted: `${sign.degree}°${String(sign.minute).padStart(2, "0")}′ ${sign.name}`,
    method: "ascendente aproximado por tiempo sideral local",
  };
}

function localSiderealTimeDegrees(date, longitude) {
  const jd = julianDay(date);
  const d = jd - 2451545.0;

  let gmst =
    280.46061837 +
    360.98564736629 * d;

  return normalizeDegrees(gmst + longitude);
}

function julianDay(date) {
  return date.getTime() / 86400000 + 2440587.5;
}

function buildWholeSignHouses(ascendantSignIndex) {
  const houses = [];

  for (let house = 1; house <= 12; house += 1) {
    const signIndex = (ascendantSignIndex + house - 1) % 12;
    const sign = ZODIAC_SIGNS[signIndex];

    houses.push({
      house,
      sign: sign.name,
      symbol: sign.symbol,
      element: sign.element,
      modality: sign.modality,
      meaning: getHouseMeaning(house),
    });
  }

  return houses;
}

function calculateMajorAspects(planets) {
  const entries = Object.values(planets);
  const aspects = [];

  for (let i = 0; i < entries.length; i += 1) {
    for (let j = i + 1; j < entries.length; j += 1) {
      const a = entries[i];
      const b = entries[j];
      const distance = angularDistance(a.longitude, b.longitude);

      const aspect = MAJOR_ASPECTS.find((item) => {
        return Math.abs(distance - item.angle) <= item.orb;
      });

      if (aspect) {
        aspects.push({
          planet_a: a.label,
          planet_b: b.label,
          aspect: aspect.name,
          exact_angle: aspect.angle,
          orb: round(Math.abs(distance - aspect.angle), 2),
          distance: round(distance, 2),
          description: `${a.label} ${aspect.name.toLowerCase()} ${b.label}`,
        });
      }
    }
  }

  return aspects
    .sort((a, b) => a.orb - b.orb)
    .slice(0, 12);
}

function calculateDominants(planets) {
  const elementCount = {};
  const modalityCount = {};

  for (const planet of Object.values(planets)) {
    elementCount[planet.element] = (elementCount[planet.element] || 0) + 1;
    modalityCount[planet.modality] = (modalityCount[planet.modality] || 0) + 1;
  }

  return {
    elements: sortCountMap(elementCount),
    modalities: sortCountMap(modalityCount),
    dominant_element: sortCountMap(elementCount)[0] || null,
    dominant_modality: sortCountMap(modalityCount)[0] || null,
  };
}

function getZodiacPosition(longitude) {
  const normalized = normalizeDegrees(longitude);
  const index = Math.floor(normalized / 30);
  const sign = ZODIAC_SIGNS[index];
  const degreeFloat = normalized % 30;
  const degree = Math.floor(degreeFloat);
  const minute = Math.floor((degreeFloat - degree) * 60);

  return {
    index,
    name: sign.name,
    symbol: sign.symbol,
    element: sign.element,
    modality: sign.modality,
    degree,
    minute,
  };
}

function getHouseMeaning(house) {
  const meanings = {
    1: "Identidad, cuerpo, presencia, impulso de vida",
    2: "Valor propio, dinero, recursos, seguridad",
    3: "Mente, palabra, aprendizaje, entorno cercano",
    4: "Raíces, hogar, familia, memoria emocional",
    5: "Creatividad, deseo, juego, expresión vital",
    6: "Rutina, servicio, salud cotidiana, método",
    7: "Pareja, vínculos, espejo, acuerdos",
    8: "Intimidad, sombra, transformación, poder compartido",
    9: "Sentido, fe, expansión, estudios, viajes",
    10: "Vocación, reputación, dirección profesional, legado",
    11: "Comunidad, redes, futuro, visión colectiva",
    12: "Inconsciente, cierre, espiritualidad, retiro",
  };

  return meanings[house] || "";
}

function angularDistance(a, b) {
  const diff = Math.abs(normalizeDegrees(a) - normalizeDegrees(b));
  return diff > 180 ? 360 - diff : diff;
}

function normalizeDegrees(value) {
  let degrees = Number(value) % 360;

  if (degrees < 0) {
    degrees += 360;
  }

  return degrees;
}

function degreesToRadians(degrees) {
  return degrees * Math.PI / 180;
}

function radiansToDegrees(radians) {
  return radians * 180 / Math.PI;
}

function sortCountMap(map) {
  return Object.entries(map)
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count);
}

function normalizeLocationText(value) {
  return String(value || "")
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ");
}

function cleanText(value) {
  return String(value || "")
    .trim()
    .replace(/\s+/g, " ")
    .slice(0, 1200);
}

function round(value, decimals) {
  const factor = 10 ** decimals;
  return Math.round(Number(value) * factor) / factor;
}

function response(statusCode, body) {
  return {
    statusCode,
    headers: HEADERS,
    body: JSON.stringify(body),
  };
}

function appError(statusCode, code, publicMessage, details) {
  const error = new Error(publicMessage);
  error.statusCode = statusCode;
  error.code = code;
  error.publicMessage = publicMessage;
  error.details = details || null;
  return error;
}