const express = require('express');
const asyncHandler = require('../utils/asyncHandler');
const { exigirFuncionario } = require('../middleware/auth');
const { httpError } = require('../utils/httpError');
const emp = require('../services/emprestimos.service');

const router = express.Router();

const idParam = (req) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id < 1) throw httpError(400, 'Registro inválido.');
  return id;
};

router.get('/emprestimos', asyncHandler(async (req, res) => res.json(await emp.listarAtivos(req.user))));
router.get('/historico', asyncHandler(async (req, res) => res.json(await emp.listarHistorico(req.user))));

// Painel do funcionário: todos os registros (ativos e devolvidos), com correção de datas
router.get('/emprestimos/registros', exigirFuncionario, asyncHandler(async (req, res) =>
  res.json(await emp.listarRegistros())));
router.post('/emprestimos', exigirFuncionario, asyncHandler(async (req, res) =>
  res.status(201).json(await emp.criarRegistro(req.body || {}))));
router.put('/emprestimos/:id', exigirFuncionario, asyncHandler(async (req, res) =>
  res.json(await emp.editarRegistro(idParam(req), req.body || {}))));
router.delete('/emprestimos/:id', exigirFuncionario, asyncHandler(async (req, res) => {
  await emp.removerRegistro(idParam(req));
  res.json({ ok: true });
}));

module.exports = router;
