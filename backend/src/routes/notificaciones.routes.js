const express = require('express');
const router = express.Router();
const { verificarToken } = require('../middleware/auth.middleware');
const {
  registrarTokenPush,
  desactivarTokenPush
} = require('../controllers/notificaciones.controller');

router.post('/token', verificarToken, registrarTokenPush);
router.delete('/token', verificarToken, desactivarTokenPush);

module.exports = router;
