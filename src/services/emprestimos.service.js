const config = require('../config');
const { query, transaction } = require('../db');
const { httpError } = require('../utils/httpError');
const { hoje, somarDias, maior } = require('../utils/datas');
const V = require('../utils/validate');
const S = require('../utils/serialize');

const ATIVO = 'm.data_devolucao_real IS NULL';

// Quem é o leitor da operação? Leitor: ele mesmo (do token). Funcionário: o informado.
async function resolverLeitor(user, matriculaBody, conn) {
  const mat = user.perfil === 'leitor' ? user.matricula : String(matriculaBody || '').trim();
  if (!mat) throw httpError(400, 'Informe a matrícula do leitor.');
  const [l] = await query('SELECT id_leitor, codigo_leitor, nome FROM leitores WHERE codigo_leitor = ?', [mat], conn);
  if (!l) throw httpError(404, 'Leitor não encontrado.');
  return l;
}

async function listarAtivos(user) {
  const filtro = user.perfil === 'leitor' ? 'AND l.codigo_leitor = ?' : '';
  const rows = await query(
    `SELECT e.id_obra AS livro_id, l.codigo_leitor AS matricula, l.nome AS leitor_nome,
            m.emprestado_em, m.a_ser_devolvido
       FROM emprestimos m
       JOIN exemplares x ON x.id_exemplar = m.id_exemplar
       JOIN edicoes e ON e.id_edicao = x.id_edicao
       JOIN leitores l ON l.id_leitor = m.id_leitor
      WHERE ${ATIVO} ${filtro}
      ORDER BY m.a_ser_devolvido, m.id_emprestimo`,
    user.perfil === 'leitor' ? [user.matricula] : []);
  return rows.map(S.emprestimo);
}

async function listarHistorico(user) {
  const filtro = user.perfil === 'leitor' ? 'AND l.codigo_leitor = ?' : '';
  const rows = await query(
    `SELECT e.id_obra AS livro_id, m.emprestado_em, m.data_devolucao_real
       FROM emprestimos m
       JOIN exemplares x ON x.id_exemplar = m.id_exemplar
       JOIN edicoes e ON e.id_edicao = x.id_edicao
       JOIN leitores l ON l.id_leitor = m.id_leitor
      WHERE m.data_devolucao_real IS NOT NULL ${filtro}
      ORDER BY m.data_devolucao_real DESC, m.id_emprestimo DESC`,
    user.perfil === 'leitor' ? [user.matricula] : []);
  return rows.map(S.historico);
}

async function emprestar(livroId, user, matriculaBody) {
  await transaction(async (conn) => {
    const leitor = await resolverLeitor(user, matriculaBody, conn);

    // trava a obra: dois pedidos simultâneos não pegam o mesmo exemplar
    const [obra] = await query('SELECT id_obra FROM obras WHERE id_obra = ? FOR UPDATE', [livroId], conn);
    if (!obra) throw httpError(404, 'Livro não encontrado.');

    const [ja] = await query(
      `SELECT 1 FROM emprestimos m
         JOIN exemplares x ON x.id_exemplar = m.id_exemplar
         JOIN edicoes e ON e.id_edicao = x.id_edicao
        WHERE e.id_obra = ? AND m.id_leitor = ? AND ${ATIVO} LIMIT 1`, [livroId, leitor.id_leitor], conn);
    if (ja) throw httpError(409, 'Este leitor já está com este livro.');

    const [livre] = await query(
      `SELECT x.id_exemplar FROM exemplares x
         JOIN edicoes e ON e.id_edicao = x.id_edicao
        WHERE e.id_obra = ? AND x.status_exemplar = 'disponível'
          AND NOT EXISTS (SELECT 1 FROM emprestimos m WHERE m.id_exemplar = x.id_exemplar AND ${ATIVO})
        ORDER BY x.id_exemplar LIMIT 1 FOR UPDATE`, [livroId], conn);
    if (!livre) throw httpError(409, 'Não há exemplares disponíveis deste livro.');

    const inicio = hoje();
    await query(
      `INSERT INTO emprestimos (id_exemplar, id_leitor, emprestado_em, a_ser_devolvido, status_emprestimo)
       VALUES (?, ?, ?, ?, 'Ativo')`,
      [livre.id_exemplar, leitor.id_leitor, inicio, somarDias(inicio, config.loanDays)], conn);
  });
  return { ok: true };
}

async function acharAberto(livroId, idLeitor, conn) {
  const [m] = await query(
    `SELECT m.id_emprestimo, m.a_ser_devolvido FROM emprestimos m
       JOIN exemplares x ON x.id_exemplar = m.id_exemplar
       JOIN edicoes e ON e.id_edicao = x.id_edicao
      WHERE e.id_obra = ? AND m.id_leitor = ? AND ${ATIVO}
      ORDER BY m.id_emprestimo LIMIT 1 FOR UPDATE`, [livroId, idLeitor], conn);
  if (!m) throw httpError(404, 'Não há empréstimo em aberto deste livro para este leitor.');
  return m;
}

async function devolver(livroId, user, matriculaBody) {
  await transaction(async (conn) => {
    const leitor = await resolverLeitor(user, matriculaBody, conn);
    const m = await acharAberto(livroId, leitor.id_leitor, conn);
    await query(
      `UPDATE emprestimos SET data_devolucao_real = ?, status_emprestimo = 'Devolvido' WHERE id_emprestimo = ?`,
      [hoje(), m.id_emprestimo], conn);
  });
  return { ok: true };
}

async function renovar(livroId, user, matriculaBody) {
  await transaction(async (conn) => {
    const leitor = await resolverLeitor(user, matriculaBody, conn);
    const m = await acharAberto(livroId, leitor.id_leitor, conn);
    const novo = somarDias(maior(hoje(), m.a_ser_devolvido), config.loanDays);
    await query('UPDATE emprestimos SET a_ser_devolvido = ? WHERE id_emprestimo = ?', [novo, m.id_emprestimo], conn);
  });
  return { ok: true };
}

// ---------- registros (funcionário): histórico, correções e leituras passadas ----------
const SELECT_REGISTRO = `
  SELECT m.id_emprestimo AS id, e.id_obra AS livro_id, o.titulo AS livro_titulo,
         l.codigo_leitor AS matricula, l.nome AS leitor_nome,
         m.emprestado_em, m.a_ser_devolvido, m.data_devolucao_real
    FROM emprestimos m
    JOIN exemplares x ON x.id_exemplar = m.id_exemplar
    JOIN edicoes e ON e.id_edicao = x.id_edicao
    JOIN obras o ON o.id_obra = e.id_obra
    JOIN leitores l ON l.id_leitor = m.id_leitor`;

async function listarRegistros() {
  const rows = await query(`${SELECT_REGISTRO} ORDER BY m.emprestado_em DESC, m.id_emprestimo DESC`);
  return rows.map(S.registro);
}

async function obterRegistro(id, conn = null) {
  const [r] = await query(`${SELECT_REGISTRO} WHERE m.id_emprestimo = ?`, [id], conn);
  if (!r) throw httpError(404, 'Registro de empréstimo não encontrado.');
  return S.registro(r);
}

// Confere as três datas (retirada, prevista, devolução real).
function lerDatas(b) {
  const retirada = V.data(b.dataEmprestimo, 'retirada');
  const devolvido = V.data(b.dataDevolvido, 'devolução', { obrigatorio: false });
  const prevista = V.data(b.dataPrevista, 'devolução prevista', { obrigatorio: false })
    || somarDias(retirada, config.loanDays);
  const h = hoje();
  if (retirada > h) throw httpError(400, 'A data de retirada não pode ser no futuro.');
  if (prevista < retirada) throw httpError(400, 'A devolução prevista não pode ser antes da retirada.');
  if (devolvido) {
    if (devolvido < retirada) throw httpError(400, 'A devolução não pode ser antes da retirada.');
    if (devolvido > h) throw httpError(400, 'A data de devolução não pode ser no futuro.');
  }
  return { retirada, prevista, devolvido };
}

const livreSql = `
  SELECT x.id_exemplar FROM exemplares x JOIN edicoes e ON e.id_edicao = x.id_edicao
   WHERE e.id_obra = ? AND x.status_exemplar = 'disponível'
     AND NOT EXISTS (SELECT 1 FROM emprestimos m WHERE m.id_exemplar = x.id_exemplar AND ${ATIVO})
   ORDER BY x.id_exemplar LIMIT 1 FOR UPDATE`;

async function criarRegistro(b) {
  const livroId = V.inteiro(b.livroId, 'livro', { min: 1 });
  const d = lerDatas(b);
  const id = await transaction(async (conn) => {
    const leitor = await resolverLeitor({ perfil: 'funcionario' }, b.matricula, conn);
    const [obra] = await query('SELECT id_obra FROM obras WHERE id_obra = ? FOR UPDATE', [livroId], conn);
    if (!obra) throw httpError(404, 'Livro não encontrado.');

    let exemplar;
    if (d.devolvido) {
      // leitura passada: qualquer exemplar serve (já foi devolvido)
      [exemplar] = await query(
        `SELECT x.id_exemplar FROM exemplares x JOIN edicoes e ON e.id_edicao = x.id_edicao
          WHERE e.id_obra = ? ORDER BY x.id_exemplar LIMIT 1`, [livroId], conn);
      if (!exemplar) throw httpError(409, 'Este livro não tem exemplares cadastrados.');
    } else {
      const [ja] = await query(
        `SELECT 1 FROM emprestimos m JOIN exemplares x ON x.id_exemplar = m.id_exemplar
           JOIN edicoes e ON e.id_edicao = x.id_edicao
          WHERE e.id_obra = ? AND m.id_leitor = ? AND ${ATIVO} LIMIT 1`, [livroId, leitor.id_leitor], conn);
      if (ja) throw httpError(409, 'Este leitor já está com este livro.');
      [exemplar] = await query(livreSql, [livroId], conn);
      if (!exemplar) throw httpError(409, 'Não há exemplares disponíveis deste livro.');
    }
    const r = await query(
      `INSERT INTO emprestimos (id_exemplar, id_leitor, emprestado_em, a_ser_devolvido, data_devolucao_real, status_emprestimo)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [exemplar.id_exemplar, leitor.id_leitor, d.retirada, d.prevista, d.devolvido, d.devolvido ? 'Devolvido' : 'Ativo'], conn);
    return r.insertId;
  });
  return obterRegistro(id);
}

async function editarRegistro(id, b) {
  const d = lerDatas(b);
  await transaction(async (conn) => {
    const [m] = await query(
      `SELECT m.id_emprestimo, m.id_exemplar, m.id_leitor, m.data_devolucao_real, e.id_obra
         FROM emprestimos m JOIN exemplares x ON x.id_exemplar = m.id_exemplar
         JOIN edicoes e ON e.id_edicao = x.id_edicao
        WHERE m.id_emprestimo = ? FOR UPDATE`, [id], conn);
    if (!m) throw httpError(404, 'Registro de empréstimo não encontrado.');

    // reabrir um empréstimo já devolvido: o exemplar e o leitor precisam estar livres
    if (!d.devolvido && m.data_devolucao_real) {
      const [ocupado] = await query(
        `SELECT 1 FROM emprestimos m WHERE m.id_exemplar = ? AND m.id_emprestimo <> ? AND ${ATIVO} LIMIT 1`,
        [m.id_exemplar, id], conn);
      if (ocupado) throw httpError(409, 'Esse exemplar já está emprestado a outra pessoa. Informe a data de devolução.');
      const [ja] = await query(
        `SELECT 1 FROM emprestimos m JOIN exemplares x ON x.id_exemplar = m.id_exemplar
           JOIN edicoes e ON e.id_edicao = x.id_edicao
          WHERE e.id_obra = ? AND m.id_leitor = ? AND m.id_emprestimo <> ? AND ${ATIVO} LIMIT 1`,
        [m.id_obra, m.id_leitor, id], conn);
      if (ja) throw httpError(409, 'Este leitor já está com este livro. Informe a data de devolução.');
    }
    await query(
      `UPDATE emprestimos SET emprestado_em = ?, a_ser_devolvido = ?, data_devolucao_real = ?, status_emprestimo = ?
        WHERE id_emprestimo = ?`,
      [d.retirada, d.prevista, d.devolvido, d.devolvido ? 'Devolvido' : 'Ativo', id], conn);
  });
  return obterRegistro(id);
}

async function removerRegistro(id) {
  const r = await query('DELETE FROM emprestimos WHERE id_emprestimo = ?', [id]);
  if (!r.affectedRows) throw httpError(404, 'Registro de empréstimo não encontrado.');
}

module.exports = {
  listarAtivos, listarHistorico, emprestar, devolver, renovar,
  listarRegistros, criarRegistro, editarRegistro, removerRegistro,
};
