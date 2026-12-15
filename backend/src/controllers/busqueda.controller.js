 const CACHE = new Map();

const TIEMPO_CACHE = 15 * 60 * 1000;
const INTERVALO_CONSULTAS = 1100;

let ultimaConsulta = 0;
let colaConsultas = Promise.resolve();

// Mantener las consultas separadas para respetar el límite del proveedor.
function esperarTurno() {
  const tarea = colaConsultas.then(async () => {
    const tiempoTranscurrido = Date.now() - ultimaConsulta;

    const espera = Math.max(
      0,
      INTERVALO_CONSULTAS - tiempoTranscurrido
    );

    if (espera > 0) {
      await new Promise(resolve => setTimeout(resolve, espera));
    }

    ultimaConsulta = Date.now();
  });

  colaConsultas = tarea.catch(() => {});

  return tarea;
}

// GET /api/busqueda/destinos?q=...
async function buscarDestinos(req, res) {
  try {
    const consulta = String(req.query.q || '').trim();

    if (consulta.length < 3 || consulta.length > 120) {
      return res.status(400).json({
        success: false,
        message: 'Escribe un destino de entre 3 y 120 caracteres.'
      });
    }

    // Consultar caché antes de llamar al servicio externo.
    const clave = consulta.toLowerCase();

    const guardado = CACHE.get(clave);

    if (guardado && guardado.expira > Date.now()) {
      return res.json({
        success: true,
        resultados: guardado.resultados
      });
    }

    await esperarTurno();

    const parametros = new URLSearchParams({
      q: `${consulta}, Buenaventura, Valle del Cauca, Colombia`,
      format: 'jsonv2',
      addressdetails: '1',
      limit: '6',
      countrycodes: 'co',

      // Área aproximada de búsqueda de Buenaventura.
      // Orden: izquierda, arriba, derecha, abajo.
      viewbox: '-77.25,4.05,-76.85,3.70',
      bounded: '1'
    });

    const url =
      `https://nominatim.openstreetmap.org/search?${parametros.toString()}`;

    const contacto = process.env.GEOCODING_CONTACT
      ? ` (${process.env.GEOCODING_CONTACT})`
      : '';

    const respuesta = await fetch(url, {
      method: 'GET',
      headers: {
        'User-Agent': `TuraMovil/1.0${contacto}`,
        'Accept': 'application/json',
        'Accept-Language': 'es-CO,es;q=0.9'
      },
      signal: AbortSignal.timeout(15000)
    });

    if (!respuesta.ok) {
      console.error(
        'Error del servicio Nominatim:',
        respuesta.status
      );

      if (respuesta.status === 429) {
        return res.status(503).json({
          success: false,
          message: 'La búsqueda está temporalmente limitada. Intenta más tarde.'
        });
      }

      return res.status(502).json({
        success: false,
        message: 'El servicio de búsqueda no está disponible.'
      });
    }

    const datos = await respuesta.json();

    const resultados = datos
      .filter(lugar => {
        return (
          Number.isFinite(Number(lugar.lat)) &&
          Number.isFinite(Number(lugar.lon))
        );
      })
      .map(lugar => ({
        latitud: Number(lugar.lat),
        longitud: Number(lugar.lon),
        direccion: lugar.display_name || 'Ubicación encontrada'
      }));

    // Guardar resultados durante 15 minutos.
    CACHE.set(clave, {
      resultados,
      expira: Date.now() + TIEMPO_CACHE
    });

    // Limitar el tamaño de la caché.
    if (CACHE.size > 500) {
      const primeraClave = CACHE.keys().next().value;

      if (primeraClave) {
        CACHE.delete(primeraClave);
      }
    }

    res.set('Cache-Control', 'private, max-age=300');

    return res.json({
      success: true,
      resultados
    });

  } catch (error) {
    console.error(
      'Error buscando destinos:',
      error.message
    );

    return res.status(500).json({
      success: false,
      message: 'No fue posible buscar el destino.'
    });
  }
}

module.exports = {
  buscarDestinos
};