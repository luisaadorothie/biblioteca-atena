const { query, transaction } = require('../db');
const { httpError } = require('../utils/httpError');
const V = require('../utils/validate');
const S = require('../utils/serialize');

// No seu banco o "livro" do site é uma OBRA. Tudo abaixo é calculado a partir das tabelas:
//  autor       -> autores (via autor_obra), separados por vírgula
//  categoria   -> generos (obras.id_genero)
//  total       -> quantidade de exemplares (de todas as edições)
//  disponiveis -> exemplares "disponível" e sem empréstimo aberto
//  estante/prateleira -> do primeiro exemplar
const EX = `FROM exemplares x JOIN edicoes e ON e.id_edicao = x.id_edicao WHERE e.id_obra = o.id_obra`;

const SELECT_LIVRO = `
  SELECT o.id_obra AS id, o.titulo, o.sinopse, o.destaque, g.nome_genero AS categoria,
    (o.capa IS NOT NULL) AS tem_capa, o.capa_v,
    (SELECT GROUP_CONCAT(a.nome_autor ORDER BY a.nome_autor SEPARATOR ', ')
       FROM autor_obra ao JOIN autores a ON a.id_autor = ao.id_autor
      WHERE ao.id_obra = o.id_obra) AS autor,
    (SELECT MAX(a.escritor_preto)
       FROM autor_obra ao JOIN autores a ON a.id_autor = ao.id_autor
      WHERE ao.id_obra = o.id_obra) AS autoria_negra,
    (SELECT MIN(e.ano_publicacao) FROM edicoes e WHERE e.id_obra = o.id_obra) AS ano,
    (SELECT MAX(e.paginas) FROM edicoes e WHERE e.id_obra = o.id_obra) AS paginas,
    (SELECT COUNT(*) ${EX}) AS total,
    (SELECT COUNT(*) ${EX}
        AND x.status_exemplar = 'disponível'
        AND NOT EXISTS (SELECT 1 FROM emprestimos m
                         WHERE m.id_exemplar = x.id_exemplar AND m.data_devolucao_real IS NULL)) AS disponiveis,
    (SELECT x.estante ${EX} ORDER BY x.id_exemplar LIMIT 1) AS estante,
    (SELECT x.prateleira ${EX} ORDER BY x.id_exemplar LIMIT 1) AS prateleira
  FROM obras o
  LEFT JOIN generos g ON g.id_genero = o.id_genero`;

async function listar() {
  const rows = await query(`${SELECT_LIVRO} ORDER BY o.titulo`);
  return rows.map(S.livro);
}

async function obter(id, conn = null) {
  const [r] = await query(`${SELECT_LIVRO} WHERE o.id_obra = ?`, [id], conn);
  if (!r) throw httpError(404, 'Livro não encontrado.');
  return S.livro(r);
}

// ---------- validação do corpo (criar e editar) ----------
function validarCorpo(b) {
  return {
    titulo: V.texto(b.titulo, 'título', { max: 400 }),
    autores: V.autores(b.autor),
    categoria: V.texto(b.categoria, 'categoria', { max: 100, obrigatorio: false }),
    ano: V.inteiro(b.ano, 'ano', { min: 0, max: 2100, obrigatorio: false }),
    paginas: V.inteiro(b.paginas, 'páginas', { min: 0, max: 100000, obrigatorio: false }),
    total: V.inteiro(b.total, 'exemplares', { min: 0, max: 1000 }),
    sinopse: V.texto(b.sinopse, 'sinopse', { max: 5000, obrigatorio: false }),
    destaque: !!b.destaque,
    autoriaNegra: typeof b.autoriaNegra === 'boolean' ? b.autoriaNegra : null,
    estante: V.texto(b.estante, 'estante', { max: 20 }),
    prateleira: V.texto(b.prateleira, 'prateleira', { max: 10 }),
  };
}

// ---------- auxiliares (dentro de transação) ----------
async function generoId(nome, conn) {
  if (!nome) return null;
  const [g] = await query('SELECT id_genero FROM generos WHERE nome_genero = ? LIMIT 1', [nome], conn);
  if (g) return g.id_genero;
  const r = await query('INSERT INTO generos (nome_genero) VALUES (?)', [nome], conn);
  return r.insertId;
}

async function vincularAutores(idObra, nomes, autoriaNegra, conn) {
  await query('DELETE FROM autor_obra WHERE id_obra = ?', [idObra], conn);
  for (const nome of nomes) {
    const [a] = await query('SELECT id_autor FROM autores WHERE nome_autor = ? LIMIT 1', [nome], conn);
    let idAutor = a && a.id_autor;
    if (!idAutor) {
      const r = await query('INSERT INTO autores (nome_autor, escritor_preto) VALUES (?, ?)',
        [nome, autoriaNegra ? 1 : 0], conn);
      idAutor = r.insertId;
    } else if (autoriaNegra !== null) {
      await query('UPDATE autores SET escritor_preto = ? WHERE id_autor = ?', [autoriaNegra ? 1 : 0, idAutor], conn);
    }
    await query('INSERT INTO autor_obra (id_autor, id_obra) VALUES (?, ?)', [idAutor, idObra], conn);
  }
}

async function novosExemplares(idEdicao, qtd, estante, prateleira, conn) {
  if (qtd <= 0) return;
  const [{ n }] = await query('SELECT COUNT(*) AS n FROM exemplares WHERE id_edicao = ?', [idEdicao], conn);
  let seq = Number(n);
  for (let i = 0; i < qtd; i++) {
    // procura o próximo código livre (T{edição}-{NNN})
    let codigo;
    do {
      seq += 1;
      codigo = `T${idEdicao}-${String(seq).padStart(3, '0')}`;
    } while ((await query('SELECT 1 FROM exemplares WHERE codigo_tombamento = ?', [codigo], conn)).length);
    await query(
      `INSERT INTO exemplares (id_edicao, codigo_tombamento, estante, prateleira, status_exemplar)
       VALUES (?, ?, ?, ?, 'disponível')`, [idEdicao, codigo, estante, prateleira], conn);
  }
}

// ---------- criar ----------
async function criar(body) {
  const d = validarCorpo(body);
  const id = await transaction(async (conn) => {
    const idGenero = await generoId(d.categoria, conn);
    const r = await query(
      'INSERT INTO obras (titulo, id_genero, sinopse, destaque) VALUES (?, ?, ?, ?)',
      [d.titulo, idGenero, d.sinopse || null, d.destaque ? 1 : 0], conn);
    const idObra = r.insertId;
    await vincularAutores(idObra, d.autores, d.autoriaNegra, conn);
    const ed = await query(
      `INSERT INTO edicoes (id_obra, numero_edicao, ano_publicacao, formato, paginas)
       VALUES (?, 1, ?, 'Livro', ?)`, [idObra, d.ano, d.paginas || null], conn);
    await novosExemplares(ed.insertId, d.total, d.estante, d.prateleira, conn);
    return idObra;
  });
  return obter(id);
}

// ---------- editar ----------
async function atualizar(id, body) {
  const d = validarCorpo(body);
  await transaction(async (conn) => {
    const [obra] = await query('SELECT id_obra FROM obras WHERE id_obra = ? FOR UPDATE', [id], conn);
    if (!obra) throw httpError(404, 'Livro não encontrado.');

    const idGenero = await generoId(d.categoria, conn);
    await query(
      'UPDATE obras SET titulo = ?, id_genero = ?, sinopse = ?, destaque = ? WHERE id_obra = ?',
      [d.titulo, idGenero, d.sinopse || null, d.destaque ? 1 : 0, id], conn);
    await vincularAutores(id, d.autores, d.autoriaNegra, conn);

    // edição principal (a primeira)
    let [ed] = await query('SELECT id_edicao FROM edicoes WHERE id_obra = ? ORDER BY id_edicao LIMIT 1', [id], conn);
    if (!ed) {
      const r = await query(
        `INSERT INTO edicoes (id_obra, numero_edicao, ano_publicacao, formato, paginas)
         VALUES (?, 1, ?, 'Livro', ?)`, [id, d.ano, d.paginas || null], conn);
      ed = { id_edicao: r.insertId };
    } else {
      await query('UPDATE edicoes SET ano_publicacao = ?, paginas = ? WHERE id_edicao = ?',
        [d.ano, d.paginas || null, ed.id_edicao], conn);
    }

    // quantidade de exemplares
    const exemplares = await query(
      `SELECT x.id_exemplar, x.estante, x.prateleira FROM exemplares x
         JOIN edicoes e ON e.id_edicao = x.id_edicao WHERE e.id_obra = ? ORDER BY x.id_exemplar`, [id], conn);
    const atual = exemplares.length;
    if (d.total > atual) {
      await novosExemplares(ed.id_edicao, d.total - atual, d.estante, d.prateleira, conn);
    } else if (d.total < atual) {
      const remover = atual - d.total;
      const livres = await query(
        `SELECT x.id_exemplar FROM exemplares x
           JOIN edicoes e ON e.id_edicao = x.id_edicao
          WHERE e.id_obra = ?
            AND NOT EXISTS (SELECT 1 FROM emprestimos m WHERE m.id_exemplar = x.id_exemplar)
          ORDER BY x.id_exemplar DESC LIMIT ?`, [id, remover], conn);
      if (livres.length < remover) {
        throw httpError(409, 'Não dá para reduzir: restam exemplares com histórico de empréstimo, que não podem ser apagados.');
      }
      await query('DELETE FROM exemplares WHERE id_exemplar IN (?)', [livres.map((l) => l.id_exemplar)], conn);
    }

    // localização: só mexe se mudou (ignora maiúsculas/minúsculas)
    const [prim] = await query(
      `SELECT x.estante, x.prateleira FROM exemplares x JOIN edicoes e ON e.id_edicao = x.id_edicao
        WHERE e.id_obra = ? ORDER BY x.id_exemplar LIMIT 1`, [id], conn);
    if (prim && (String(prim.estante).toLowerCase() !== d.estante.toLowerCase()
      || String(prim.prateleira).toLowerCase() !== d.prateleira.toLowerCase())) {
      await mudarLocal(id, d.estante, d.prateleira, conn);
    }
  });
  return obter(id);
}

async function mudarLocal(idObra, estante, prateleira, conn) {
  await query(
    `UPDATE exemplares x JOIN edicoes e ON e.id_edicao = x.id_edicao
        SET x.estante = ?, x.prateleira = ?
      WHERE e.id_obra = ?`, [estante, prateleira, idObra], conn);
}

async function atualizarLocalizacao(id, body) {
  const estante = V.texto(body.estante, 'estante', { max: 20 });
  const prateleira = V.texto(body.prateleira, 'prateleira', { max: 10 });
  await obter(id);
  const [{ n }] = await query(
    `SELECT COUNT(*) AS n FROM exemplares x JOIN edicoes e ON e.id_edicao = x.id_edicao WHERE e.id_obra = ?`, [id]);
  if (!Number(n)) throw httpError(409, 'Este livro não tem exemplares cadastrados.');
  await mudarLocal(id, estante, prateleira, null);
  return obter(id);
}

// ---------- excluir ----------
async function remover(id) {
  await transaction(async (conn) => {
    const [obra] = await query('SELECT id_obra FROM obras WHERE id_obra = ? FOR UPDATE', [id], conn);
    if (!obra) throw httpError(404, 'Livro não encontrado.');
    const [{ n }] = await query(
      `SELECT COUNT(*) AS n FROM emprestimos m
         JOIN exemplares x ON x.id_exemplar = m.id_exemplar
         JOIN edicoes e ON e.id_edicao = x.id_edicao WHERE e.id_obra = ?`, [id], conn);
    if (Number(n)) throw httpError(409, 'Este livro tem empréstimos no histórico e não pode ser excluído.');
    await query(
      `DELETE x FROM exemplares x JOIN edicoes e ON e.id_edicao = x.id_edicao WHERE e.id_obra = ?`, [id], conn);
    await query('DELETE FROM edicoes WHERE id_obra = ?', [id], conn);
    await query('DELETE FROM autor_obra WHERE id_obra = ?', [id], conn);
    await query('DELETE FROM obras WHERE id_obra = ?', [id], conn);
  });
}

// ---------- Capa do livro ----------
// O navegador reduz a imagem e envia como JPEG (data URL). Guardamos os bytes no próprio banco
// (MEDIUMBLOB): assim a capa persiste em qualquer hospedagem, sem depender de disco.
const CAPA_MAX = 300 * 1024;

function decodificarCapa(dataUrl) {
  const m = /^data:image\/jpeg;base64,([A-Za-z0-9+/]+={0,2})$/.exec(String(dataUrl || ''));
  if (!m) throw httpError(400, 'Envie uma imagem JPEG.');
  const buf = Buffer.from(m[1], 'base64');
  if (buf.length < 100) throw httpError(400, 'Imagem inválida.');
  if (buf.length > CAPA_MAX) throw httpError(400, 'A imagem é grande demais (máximo 300 KB).');
  if (!(buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff)) throw httpError(400, 'O arquivo não é uma imagem JPEG válida.');
  return buf;
}

async function salvarCapa(id, dataUrl) {
  const buf = decodificarCapa(dataUrl);
  const r = await query('UPDATE obras SET capa = ?, capa_v = capa_v + 1 WHERE id_obra = ?', [buf, id]);
  if (!r.affectedRows) throw httpError(404, 'Livro não encontrado.');
  return obter(id);
}

async function removerCapa(id) {
  const r = await query('UPDATE obras SET capa = NULL, capa_v = capa_v + 1 WHERE id_obra = ?', [id]);
  if (!r.affectedRows) throw httpError(404, 'Livro não encontrado.');
  return obter(id);
}

async function obterCapa(id) {
  const [r] = await query('SELECT capa FROM obras WHERE id_obra = ?', [id]);
  return r && r.capa ? r.capa : null;
}

module.exports = { listar, obter, criar, atualizar, atualizarLocalizacao, remover, salvarCapa, removerCapa, obterCapa, decodificarCapa };
