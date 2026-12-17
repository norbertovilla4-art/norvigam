const pool = require('../config/database');

const TOKEN_EXPO_REGEX = /^(Expo|Exponent)PushToken\[[A-Za-z0-9_-]+\]$/;

async function registrarTokenPush(req, res) {
  try {
    const usuarioId = req.usuario.id;
    if (req.usuario.rol !== 'conductor') {
      return res.status(403).json({
        success: false,
        message: 'Solo los conductores pueden registrar notificaciones.'
      });
    }

    const { expo_push_token, plataforma = 'android', nombre_dispositivo = null } = req.body || {};

    if (typeof expo_push_token !== 'string' || !TOKEN_EXPO_REGEX.test(expo_push_token)) {
      return res.status(400).json({
        success: false,
        message: 'El token de Expo no tiene un formato válido.'
      });
    }

    if (!['android', 'ios'].includes(plataforma)) {
      return res.status(400).json({
        success: false,
        message: 'La plataforma debe ser android o ios.'
      });
    }

    const usuario = await pool.query(
      `SELECT id
       FROM public.usuarios
       WHERE id = $1 AND rol = 'conductor' AND estado = 'activo'`,
      [usuarioId]
    );

    if (usuario.rows.length === 0) {
      return res.status(403).json({
        success: false,
        message: 'La cuenta del conductor no está activa.'
      });
    }

    const nombreSeguro = typeof nombre_dispositivo === 'string'
      ? nombre_dispositivo.trim().slice(0, 120) || null
      : null;

    const resultado = await pool.query(
      `INSERT INTO public.dispositivos_push
         (usuario_id, expo_push_token, plataforma, nombre_dispositivo,
          activo, actualizado_en, ultimo_uso_en)
       VALUES ($1, $2, $3, $4, TRUE, NOW(), NOW())
       ON CONFLICT (expo_push_token)
       DO UPDATE SET
         usuario_id = EXCLUDED.usuario_id,
         plataforma = EXCLUDED.plataforma,
         nombre_dispositivo = EXCLUDED.nombre_dispositivo,
         activo = TRUE,
         actualizado_en = NOW(),
         ultimo_uso_en = NOW()
       RETURNING id, usuario_id, plataforma, nombre_dispositivo, activo`,
      [usuarioId, expo_push_token, plataforma, nombreSeguro]
    );

    return res.status(200).json({
      success: true,
      message: 'Dispositivo registrado para recibir notificaciones.',
      dispositivo: resultado.rows[0]
    });
  } catch (error) {
    console.error('Error registrando dispositivo push:', error.message);
    return res.status(500).json({
      success: false,
      message: 'No se pudo registrar el dispositivo para notificaciones.'
    });
  }
}

async function desactivarTokenPush(req, res) {
  try {
    const usuarioId = req.usuario.id;
    const { expo_push_token } = req.body || {};

    if (typeof expo_push_token !== 'string' || !TOKEN_EXPO_REGEX.test(expo_push_token)) {
      return res.status(400).json({
        success: false,
        message: 'El token de Expo no tiene un formato válido.'
      });
    }

    await pool.query(
      `UPDATE public.dispositivos_push
       SET activo = FALSE, actualizado_en = NOW()
       WHERE usuario_id = $1 AND expo_push_token = $2`,
      [usuarioId, expo_push_token]
    );

    return res.status(200).json({
      success: true,
      message: 'Notificaciones desactivadas para este dispositivo.'
    });
  } catch (error) {
    console.error('Error desactivando dispositivo push:', error.message);
    return res.status(500).json({
      success: false,
      message: 'No se pudo desactivar el dispositivo.'
    });
  }
}

module.exports = { registrarTokenPush, desactivarTokenPush };
