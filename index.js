const express = require('express');
const asyncHandler = require('../utils/asyncHandler');
const { httpError } = require('../utils/httpError');
const livros = require('../services/livros.service');
const { autenticar, exigirFuncionario } = require('../middleware/auth');

const router = express.Router();

router.get('/saude', (req, res) => res.json({ ok: true }));
router.use('/auth', require('./auth.routes'));

// A imagem da capa é pública: as tags <img> do navegador não enviam o token de login.
// O endereço leva ?v=<versão>, então o navegador pode guardar a imagem no cache sem risco.
router.get('/livros/:id/capa', asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id < 1) throw httpError(404, 'Capa não encontrada.');
  const img = await livros.obterCapa(id);
  if (!img) throw httpError(404, 'Capa não encontrada.');
  res.set({ 'Content-Type': 'image/jpeg', 'Cache-Control': 'public, max-age=31536000, immutable' });
  res.send(img);
}));

router.use(autenticar); // tudo abaixo exige login
router.use('/livros', require('./livros.routes'));
router.use('/', require('./emprestimos.routes'));
router.use('/usuarios', exigirFuncionario, require('./usuarios.routes'));

module.exports = router;
