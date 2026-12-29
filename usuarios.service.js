const bcrypt = require('bcryptjs');
const { query, transaction } = require('../db');
const { httpError } = require('../utils/httpError');
const V = require('../utils/validate');
const S = require('../utils/serialize');

const LISTA = `
  SELECT matricula, nome, email, 'funcionario' AS perfil, NULL AS turma, 1 AS acesso FROM funcionarios
  UNION ALL
  SELECT codigo_leitor, nome, email, 'leitor', turma, (senha_hash IS NOT NULL) FROM leitores`;

async function listar() {
  const rows = await query(`SELECT * FROM (${LISTA}) u ORDER BY perfil DESC, nome`);
  return rows.map(S.usuario);
}

// Acha a conta em qualquer uma das tabelas (a matrícula é única entre as duas).
async function achar(matricula, conn = null) {
  const [f] = await query('SELECT id_funcionario AS id, matricula, nome, email FROM funcionarios WHERE matricula = ?', [matricula], conn);
  if (f) return { ...f, perfil: 'funcionario' };
  const [l] = await query(
    'SELECT id_leitor AS id, codigo_leitor AS matricula, nome, email, turma, senha_hash FROM leitores WHERE codigo_leitor = ?',
    [matricula], conn);
  if (l) return { ...l, perfil: 'leitor' };
  return null;
}

async function obter(matricula) {
  const [u] = await query(`SELECT * FROM (${LISTA}) u WHERE matricula = ?`, [matricula]);
  if (!u) throw httpError(404, 'Usuário não encontrado.');
  return S.usuario(u);
}

function lerPerfil(p) {
  if (p !== 'leitor' && p !== 'funcionario') throw httpError(400, 'Perfil inválido.');
  return p;
}

async function criar(b) {
  const perfil = lerPerfil(b.perfil);
  const mat = V.matricula(b.matricula);
  const nome = V.texto(b.nome, 'nome', { max: 200 });
  const isFunc = perfil === 'funcionario';
  const email = V.email(b.email, { obrigatorio: isFunc });
  const senha = V.senha(b.senha, { obrigatorio: isFunc });
  const turma = V.texto(b.turma, 'turma', { max: 30, obrigatorio: false });

  if (!isFunc && !!email !== !!senha) {
    throw httpError(400, 'Para dar acesso ao leitor informe e-mail e senha. Para não dar acesso, deixe os dois em branco.');
  }
  if (await achar(mat)) throw httpError(409, 'Já existe uma conta com essa matrícula.');

  const hash = senha ? await bcrypt.hash(senha, 10) : null;
  if (isFunc) {
    await query('INSERT INTO funcionarios (matricula, nome, email, senha_hash) VALUES (?, ?, ?, ?)', [mat, nome, email, hash]);
  } else {
    await query('INSERT INTO leitores (codigo_leitor, nome, turma, email, senha_hash) VALUES (?, ?, ?, ?, ?)',
      [mat, nome, turma || null, email || null, hash]);
  }
  return obter(mat);
}

async function atualizar(matricula, b) {
  const atual = await achar(matricula);
  if (!atual) throw httpError(404, 'Usuário não encontrado.');
  if (b.perfil && b.perfil !== atual.perfil) throw httpError(400, 'Não é possível trocar o perfil de uma conta existente.');

  const isFunc = atual.perfil === 'funcionario';
  const nome = V.texto(b.nome, 'nome', { max: 200 });
  const email = V.email(b.email, { obrigatorio: isFunc });
  const senha = V.senha(b.senha, { obrigatorio: false });
  const hash = senha ? await bcrypt.hash(senha, 10) : null;

  if (isFunc) {
    await query(
      `UPDATE funcionarios SET nome = ?, email = ?${hash ? ', senha_hash = ?' : ''} WHERE id_funcionario = ?`,
      hash ? [nome, email, hash, atual.id] : [nome, email, atual.id]);
  } else {
    const turma = V.texto(b.turma, 'turma', { max: 30, obrigatorio: false });
    if (!email) {
      // sem e-mail = sem acesso
      await query('UPDATE leitores SET nome = ?, turma = ?, email = NULL, senha_hash = NULL WHERE id_leitor = ?',
        [nome, turma || null, atual.id]);
    } else {
      if (!hash && !atual.senha_hash) throw httpError(400, 'Informe uma senha para dar acesso a este leitor.');
      await query(
        `UPDATE leitores SET nome = ?, turma = ?, email = ?${hash ? ', senha_hash = ?' : ''} WHERE id_leitor = ?`,
        hash ? [nome, turma || null, email, hash, atual.id] : [nome, turma || null, email, atual.id]);
    }
  }
  return obter(matricula);
}

async function remover(matricula, eu) {
  await transaction(async (conn) => {
    const u = await achar(matricula, conn);
    if (!u) throw httpError(404, 'Usuário não encontrado.');
    if (u.perfil === 'funcionario') {
      if (u.matricula === eu.matricula) throw httpError(400, 'Você não pode excluir a sua própria conta.');
      const [{ n }] = await query('SELECT COUNT(*) AS n FROM funcionarios', [], conn);
      if (Number(n) <= 1) throw httpError(400, 'Não é possível excluir o último funcionário.');
      await query('DELETE FROM funcionarios WHERE id_funcionario = ?', [u.id], conn);
    } else {
      const [uso] = await query('SELECT 1 FROM emprestimos WHERE id_leitor = ? LIMIT 1', [u.id], conn);
      if (uso) {
        throw httpError(409, 'Este leitor tem empréstimos no histórico e não pode ser excluído. Para bloquear o acesso, apague o e-mail dele.');
      }
      await query('DELETE FROM leitores WHERE id_leitor = ?', [u.id], conn);
    }
  });
}

module.exports = { listar, criar, atualizar, remover };
