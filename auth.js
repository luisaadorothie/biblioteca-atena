const jwt = require('jsonwebtoken');
const config = require('../config');
const { httpError } = require('../utils/httpError');
const asyncHandler = require('../utils/asyncHandler');
const { buscarConta } = require('../services/auth.service');

// Exige token válido e confere a conta no banco a cada requisição.
const autenticar = asyncHandler(async (req, res, next) => {
  const h = req.headers.authorization || '';
  const token = h.startsWith('Bearer ') ? h.slice(7) : '';
  if (!token) throw httpError(401, 'Sessão expirada. Entre novamente.');

  let payload;
  try {
    payload = jwt.verify(token, config.jwtSecret);
  } catch {
    throw httpError(401, 'Sessão expirada. Entre novamente.');
  }

  const conta = await buscarConta(payload.perfil, payload.sub);
  if (!conta) throw httpError(401, 'Sessão expirada. Entre novamente.');
  req.user = conta; // { matricula, nome, perfil }
  next();
});

// Perfil verificado no servidor (o front só esconde botões).
const exigirFuncionario = (req, res, next) => {
  if (!req.user || req.user.perfil !== 'funcionario') {
    return next(httpError(403, 'Apenas funcionários podem fazer isso.'));
  }
  next();
};

module.exports = { autenticar, exigirFuncionario };
