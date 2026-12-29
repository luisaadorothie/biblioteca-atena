const config = require('../config');

function naoEncontrada(req, res) {
  res.status(404).json({ message: 'Rota não encontrada.' });
}

// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, next) {
  if (err.status) return res.status(err.status).json({ message: err.message });

  // JSON inválido no corpo
  if (err.type === 'entity.parse.failed') return res.status(400).json({ message: 'Corpo da requisição inválido.' });

  // Erros do MySQL traduzidos
  if (err.code === 'ER_DUP_ENTRY') return res.status(409).json({ message: 'Já existe um registro com esses dados.' });
  if (err.code === 'ER_ROW_IS_REFERENCED_2' || err.code === 'ER_ROW_IS_REFERENCED') {
    return res.status(409).json({ message: 'Este registro está em uso e não pode ser excluído.' });
  }
  if (err.code === 'ER_DATA_TOO_LONG') return res.status(400).json({ message: 'Algum campo ultrapassa o tamanho permitido.' });

  console.error(err);
  res.status(500).json({
    message: config.isProd ? 'Erro interno do servidor.' : `Erro interno: ${err.message}`,
  });
}

module.exports = { naoEncontrada, errorHandler };
