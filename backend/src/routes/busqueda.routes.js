 const express = require('express');
const router = express.Router();

const {
  verificarToken
} = require('../middleware/auth.middleware');

const {
  buscarDestinos
} = require('../controllers/busqueda.controller');

// Buscar lugares y direcciones para pasajeros autenticados.
router.get(
  '/destinos',
  verificarToken,
  buscarDestinos
);

module.exports = router;