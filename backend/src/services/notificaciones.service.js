const pool = require('../config/database');

const EXPO_PUSH_URL = 'https://exp.host/--/api/v2/push/send';
const MAX_MENSAJES_POR_LOTE = 100;

async function enviarMensajesExpo(mensajes) {
  for (let inicio = 0; inicio < mensajes.length; inicio += MAX_MENSAJES_POR_LOTE) {
    const lote = mensajes.slice(inicio, inicio + MAX_MENSAJES_POR_LOTE);

    const respuesta = await fetch(EXPO_PUSH_URL, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Accept-Encoding': 'gzip, deflate',
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(lote),
      signal: AbortSignal.timeout(12000)
    });

    const datos = await respuesta.json().catch(() => ({}));
    if (!respuesta.ok) {
      throw new Error(`Expo Push respondió HTTP ${respuesta.status}`);
    }

    const tickets = Array.isArray(datos.data) ? datos.data : [];
    for (let i = 0; i < tickets.length; i += 1) {
      const ticket = tickets[i];
      if (
        ticket?.status === 'error' &&
        ticket?.details?.error === 'DeviceNotRegistered'
      ) {
        const token = lote[i]?.to;
        if (token) {
          await pool.query(
            `UPDATE public.dispositivos_push
             SET activo = FALSE, actualizado_en = NOW()
             WHERE expo_push_token = $1`,
            [token]
          );
        }
      } else if (ticket?.status === 'error') {
        console.warn('Expo Push rechazó una notificación:', ticket.message || 'Error sin detalle');
      }
    }

    if (Array.isArray(datos.errors) && datos.errors.length > 0) {
      console.warn('Expo Push reportó errores de lote:', datos.errors.length);
    }
  }
}

async function notificarConductoresNuevaSolicitud(viaje) {
  if (!viaje?.id || !viaje?.tipo_vehiculo) return { enviados: 0 };

  // Replica los criterios de elegibilidad que utiliza /viajes/pendientes:
  // conductor activo, disponible y con vehículo activo del mismo tipo.
  const resultado = await pool.query(
    `SELECT DISTINCT dp.expo_push_token
     FROM public.dispositivos_push dp
     INNER JOIN public.usuarios u
       ON u.id = dp.usuario_id
     INNER JOIN public.conductores_estado ce
       ON ce.conductor_id = u.id
     INNER JOIN public.vehiculos ve
       ON ve.conductor_id = u.id
     WHERE dp.activo = TRUE
       AND dp.plataforma = 'android'
       AND u.rol = 'conductor'
       AND u.estado = 'activo'
       AND ce.disponible = TRUE
       AND ve.estado = 'activo'
       AND ve.tipo_vehiculo = $1`,
    [viaje.tipo_vehiculo]
  );

  const tokens = resultado.rows
    .map((fila) => fila.expo_push_token)
    .filter(Boolean);

  if (tokens.length === 0) {
    return { enviados: 0 };
  }

  const tarifa = Number(viaje.tarifa || 0);
  const tarifaTexto = Number.isFinite(tarifa)
    ? new Intl.NumberFormat('es-CO', {
        style: 'currency',
        currency: 'COP',
        maximumFractionDigits: 0
      }).format(tarifa)
    : 'Por confirmar';

  const mensajes = tokens.map((token) => ({
    to: token,
    sound: 'default',
    title: '¡Nueva solicitud de viaje!',
    body: `${viaje.tipo_vehiculo} · Tarifa estimada ${tarifaTexto}. Toca para revisar.`,
    priority: 'high',
    ttl: 60,
    channelId: 'solicitudes-tura',
    data: {
      tipo: 'NUEVA_SOLICITUD',
      viajeId: String(viaje.id),
      screen: 'solicitudes'
    }
  }));

  await enviarMensajesExpo(mensajes);
  return { enviados: mensajes.length };
}

module.exports = { notificarConductoresNuevaSolicitud };
