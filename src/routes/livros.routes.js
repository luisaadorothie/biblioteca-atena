const express = require('express');
const asyncHandler = require('../utils/asyncHandler');
const { exigirFuncionario } = require('../middleware/auth');
const { httpError } = require('../utils/httpError');
const livros = require('../services/livros.service');
const emp = require('../services/emprestimos.service');

const router = express.Router();

const idParam = (req) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id < 1) throw httpError(400, 'Livro inválido.');
  return id;
};

router.get('/', asyncHandler(async (req, res) => res.json(await livros.listar())));

router.post('/', exigirFuncionario, asyncHandler(async (req, res) =>
  res.status(201).json(await livros.criar(req.body || {}))));
router.put('/:id', exigirFuncionario, asyncHandler(async (req, res) =>
  res.json(await livros.atualizar(idParam(req), req.body || {}))));
router.delete('/:id', exigirFuncionario, asyncHandler(async (req, res) => {
  await livros.remover(idParam(req));
  res.json({ ok: true });
}));
router.patch('/:id/localizacao', exigirFuncionario, asyncHandler(async (req, res) =>
  res.json(await livros.atualizarLocalizacao(idParam(req), req.body || {}))));

router.put('/:id/capa', exigirFuncionario, asyncHandler(async (req, res) =>
  res.json(await livros.salvarCapa(idParam(req), (req.body || {}).imagem))));
router.delete('/:id/capa', exigirFuncionario, asyncHandler(async (req, res) =>
  res.json(await livros.removerCapa(idParam(req)))));

router.post('/:id/emprestar', asyncHandler(async (req, res) =>
  res.json(await emp.emprestar(idParam(req), req.user, (req.body || {}).matricula))));
router.post('/:id/devolver', asyncHandler(async (req, res) =>
  res.json(await emp.devolver(idParam(req), req.user, (req.body || {}).matricula))));
router.post('/:id/renovar', exigirFuncionario, asyncHandler(async (req, res) =>
  res.json(await emp.renovar(idParam(req), req.user, (req.body || {}).matricula))));

module.exports = router;
