const express = require('express');
const rateLimit = require('express-rate-limit');
const asyncHandler = require('../utils/asyncHandler');
const auth = require('../services/auth.service');

const router = express.Router();

const limitar = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: 'Muitas tentativas. Aguarde alguns minutos.' },
});

router.post('/login', limitar, asyncHandler(async (req, res) => {
  res.json(await auth.login(req.body || {}));
}));

const limitarCadastro = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: 'Muitos cadastros deste computador. Tente mais tarde.' },
});

router.post('/registro', limitarCadastro, asyncHandler(async (req, res) => {
  res.status(201).json(await auth.registrar(req.body || {}));
}));

// Token é sem estado: o front descarta o dele. Existe só para o front poder chamar.
router.post('/logout', (req, res) => res.json({ ok: true }));

module.exports = router;
