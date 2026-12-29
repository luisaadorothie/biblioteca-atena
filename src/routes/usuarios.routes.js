const express = require('express');
const asyncHandler = require('../utils/asyncHandler');
const usuarios = require('../services/usuarios.service');

const router = express.Router(); // montado já protegido (só funcionário)

router.get('/', asyncHandler(async (req, res) => res.json(await usuarios.listar())));
router.post('/', asyncHandler(async (req, res) => res.status(201).json(await usuarios.criar(req.body || {}))));
router.put('/:matricula', asyncHandler(async (req, res) =>
  res.json(await usuarios.atualizar(req.params.matricula, req.body || {}))));
router.delete('/:matricula', asyncHandler(async (req, res) => {
  await usuarios.remover(req.params.matricula, req.user);
  res.json({ ok: true });
}));

module.exports = router;
