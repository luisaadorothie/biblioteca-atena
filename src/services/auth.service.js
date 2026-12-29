const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const config = require('../config');
const crypto = require('crypto');
const { query, transaction } = require('../db');
const { httpError } = require('../utils/httpError');
const V = require('../utils/validate');

// Hash falso para gastar o mesmo tempo quando o usuário não existe.
const HASH_FALSO = bcrypt.hashSync('nao-existe', 10);

const TABELAS = {
  funcionario: {
    sql: `SELECT matricula, nome, email, senha_hash FROM funcionarios WHERE (email = ? OR matricula = ?) LIMIT 1`,
  },
  leitor: {
    sql: `SELECT codigo_leitor AS matricula, nome, email, senha_hash FROM leitores
           WHERE (email = ? OR codigo_leitor = ?) AND senha_hash IS NOT NULL LIMIT 1`,
  },
};

async function login({ perfil, usuario, senha }) {
  if (!TABELAS[perfil]) throw httpError(400, 'Perfil inválido.');
  const id = V.texto(usuario, 'usuário', { max: 150 });
  if (!senha) throw httpError(400, 'Informe a senha.');

  const [conta] = await query(TABELAS[perfil].sql, [id.toLowerCase(), id]);
  const ok = await bcrypt.compare(String(senha), conta ? conta.senha_hash : HASH_FALSO);
  if (!conta || !ok) throw httpError(401, 'Usuário ou senha incorretos.');

  const token = jwt.sign({ sub: conta.matricula, perfil }, config.jwtSecret, { expiresIn: config.jwtExpiresIn });
  return { token, usuario: { nome: conta.nome, perfil, matricula: conta.matricula } };
}

// Usada pelo middleware: a conta ainda existe (e leitor ainda tem acesso)?
async function buscarConta(perfil, matricula) {
  if (perfil === 'funcionario') {
    const [c] = await query('SELECT matricula, nome FROM funcionarios WHERE matricula = ?', [matricula]);
    return c ? { ...c, perfil } : null;
  }
  if (perfil === 'leitor') {
    const [c] = await query(
      `SELECT codigo_leitor AS matricula, nome FROM leitores
        WHERE codigo_leitor = ? AND senha_hash IS NOT NULL`, [matricula]);
    return c ? { ...c, perfil } : null;
  }
  return null;
}

const semAcento = (t) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .toLowerCase().replace(/\s+/g, ' ').trim();

// Cadastro feito pelo próprio leitor (só perfil leitor).
//  - Com matrícula: "assume" um cadastro que a biblioteca já fez, se o nome conferir e ainda não houver login.
//  - Sem matrícula: cria um leitor novo, com matrícula gerada (L-0001...).
async function registrar(b) {
  if (!config.cadastroAberto) throw httpError(403, 'O cadastro online está fechado. Procure a biblioteca.');
  const nome = V.texto(b.nome, 'nome', { max: 200 });
  if (nome.split(/\s+/).length < 2) throw httpError(400, 'Informe seu nome completo.');
  const email = V.email(b.email);
  const senha = V.senha(b.senha);
  if (senha.length < 6) throw httpError(400, 'A senha precisa ter pelo menos 6 caracteres.');
  const turma = V.texto(b.turma, 'turma', { max: 30, obrigatorio: false });
  const informada = String(b.matricula || '').trim() ? V.matricula(b.matricula) : '';

  const [emUso] = await query('SELECT 1 FROM leitores WHERE email = ? LIMIT 1', [email]);
  if (emUso) throw httpError(409, 'Este e-mail já está cadastrado. Tente entrar.');
  const hash = await bcrypt.hash(senha, 10);

  let matricula;
  let nomeFinal = nome;
  if (informada) {
    const [l] = await query('SELECT id_leitor, nome, senha_hash FROM leitores WHERE codigo_leitor = ?', [informada]);
    if (!l) throw httpError(404, 'Matrícula não encontrada. Se ainda não tem uma, deixe o campo em branco.');
    if (l.senha_hash) throw httpError(409, 'Esta matrícula já tem acesso. Tente entrar ou procure a biblioteca.');
    if (semAcento(l.nome) !== semAcento(nome)) {
      throw httpError(403, 'O nome não confere com o cadastro desta matrícula. Procure a biblioteca.');
    }
    const r = await query(
      `UPDATE leitores SET email = ?, senha_hash = ?, turma = IF(turma IS NULL OR turma = '', ?, turma)
        WHERE id_leitor = ? AND senha_hash IS NULL`, [email, hash, turma || null, l.id_leitor]);
    if (!r.affectedRows) throw httpError(409, 'Esta matrícula já tem acesso.');
    matricula = informada;
    nomeFinal = l.nome;
  } else {
    matricula = await transaction(async (conn) => {
      const temp = `TMP-${crypto.randomBytes(8).toString('hex')}`;
      const r = await query(
        'INSERT INTO leitores (nome, codigo_leitor, turma, email, senha_hash) VALUES (?, ?, ?, ?, ?)',
        [nome, temp, turma || null, email, hash], conn);
      let codigo = `L-${String(r.insertId).padStart(4, '0')}`;
      for (let n = 2; (await query('SELECT 1 FROM leitores WHERE codigo_leitor = ?', [codigo], conn)).length; n++) {
        codigo = `L-${String(r.insertId).padStart(4, '0')}-${n}`;
      }
      await query('UPDATE leitores SET codigo_leitor = ? WHERE id_leitor = ?', [codigo, r.insertId], conn);
      return codigo;
    });
  }

  const token = jwt.sign({ sub: matricula, perfil: 'leitor' }, config.jwtSecret, { expiresIn: config.jwtExpiresIn });
  return { token, usuario: { nome: nomeFinal, perfil: 'leitor', matricula } };
}

module.exports = { login, registrar, buscarConta };
