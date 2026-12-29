// npm run db:seed  — dados de DEMONSTRAÇÃO. Só roda em banco sem obras e fora de produção.
const bcrypt = require('bcryptjs');
const config = require('../src/config');
const { query, fechar } = require('../src/db');
const livros = require('../src/services/livros.service');
const { hoje, somarDias } = require('../src/utils/datas');

const L = (titulo, autor, categoria, ano, paginas, total, estante, prateleira, sinopse, extra = {}) =>
  ({ titulo, autor, categoria, ano, paginas, total, estante, prateleira, sinopse, ...extra });

const LIVROS = [
  L('Duna', 'Frank Herbert', 'Ficção Científica', 1965, 688, 5, 'A', '2', 'Em um deserto hostil, uma família nobre disputa o controle da especiaria mais valiosa do universo.', { destaque: true }),
  L('Neuromancer', 'William Gibson', 'Ficção Científica', 1984, 320, 3, 'A', '2', 'Um hacker decadente recebe a chance de voltar ao ciberespaço em uma missão que pode custar tudo.', { destaque: true }),
  L('Fundação', 'Isaac Asimov', 'Ficção Científica', 1951, 256, 4, 'A', '3', 'Um matemático prevê a queda do Império Galáctico e cria um plano para encurtar a era de trevas.'),
  L('Sapiens', 'Yuval Noah Harari', 'História', 2011, 464, 6, 'B', '1', 'Uma breve história da humanidade, da revolução cognitiva aos dilemas da era tecnológica.', { destaque: true }),
  L('Código Limpo', 'Robert C. Martin', 'Tecnologia', 2008, 464, 3, 'C', '2', 'Princípios e práticas para escrever código legível, sustentável e profissional.'),
  L('O Programador Pragmático', 'Andrew Hunt', 'Tecnologia', 1999, 352, 2, 'C', '3', 'Dicas atemporais para quem quer evoluir da escrita de código à arte de construir software.'),
  L('Dom Casmurro', 'Machado de Assis', 'Clássicos', 1899, 256, 5, 'D', '1', 'Bentinho narra sua vida e a dúvida que atravessa o amor por Capitu.', { autoriaNegra: true }),
  L('Grande Sertão: Veredas', 'Guimarães Rosa', 'Clássicos', 1956, 608, 3, 'D', '4', 'Riobaldo conta sua travessia pelo sertão, entre jagunços, amor e o pacto com o diabo.'),
  L('Cosmos', 'Carl Sagan', 'Ciência', 1980, 432, 3, 'E', '2', 'Uma viagem pela história do universo e pela nossa busca por entendê-lo.', { destaque: true }),
  L('Uma Breve História do Tempo', 'Stephen Hawking', 'Ciência', 1988, 256, 2, 'E', '5', 'Buracos negros, Big Bang e a natureza do tempo explicados para quem é curioso.'),
  L('1984', 'George Orwell', 'Distopia', 1949, 336, 4, 'F', '1', 'Em um mundo vigiado pelo Grande Irmão, Winston ousa pensar por conta própria.'),
  L('Admirável Mundo Novo', 'Aldous Huxley', 'Distopia', 1932, 288, 4, 'F', '3', 'Uma sociedade perfeitamente estável, ao custo da liberdade e da individualidade.'),
  L('O Hobbit', 'J.R.R. Tolkien', 'Fantasia', 1937, 336, 5, 'G', '2', 'Bilbo Bolseiro é arrastado para uma jornada inesperada rumo à Montanha Solitária.'),
  L('A Revolução dos Bichos', 'George Orwell', 'Distopia', 1945, 152, 3, 'F', '1', 'Os animais de uma fazenda expulsam o dono, mas o poder encontra novos donos.'),
  L('Quarto de Despejo', 'Carolina Maria de Jesus', 'Biografia', 1960, 200, 3, 'B', '2', 'O diário de uma catadora de papel na favela do Canindé, em São Paulo.', { autoriaNegra: true }),
];

const LEITORES = [
  ['L-1001', 'Ana Souza', 'leitor@nexus.com', '1234', '3º A'],
  ['L-1002', 'Bruno Lima', 'bruno@nexus.com', '1234', '2º B'],
  ['L-1003', 'Carla Dias', 'carla@nexus.com', '1234', '1º C'],
  ['L-1004', 'Diego Alves', null, null, '3º A'], // sem acesso ao site
];

// [título, matrícula, começou há N dias, vence em N dias]
const ABERTOS = [
  ['Sapiens', 'L-1001', 5, 9],
  ['Duna', 'L-1002', 8, 6],
  ['Uma Breve História do Tempo', 'L-1002', 11, 3],
  ['Neuromancer', 'L-1003', 16, -2],
];
// [título, matrícula, começou há N dias, devolvido há N dias]
const DEVOLVIDOS = [
  ['Fundação', 'L-1001', 90, 78], ['1984', 'L-1001', 70, 58], ['Cosmos', 'L-1001', 50, 40],
  ['A Revolução dos Bichos', 'L-1001', 30, 22], ['Código Limpo', 'L-1002', 60, 48],
  ['O Programador Pragmático', 'L-1002', 40, 30], ['Dom Casmurro', 'L-1003', 80, 66],
  ['Grande Sertão: Veredas', 'L-1003', 55, 40], ['O Hobbit', 'L-1003', 35, 25],
];

async function abrir(titulo, matricula, ini, venc, devolvido) {
  const [ex] = await query(
    `SELECT x.id_exemplar FROM exemplares x JOIN edicoes e ON e.id_edicao = x.id_edicao
       JOIN obras o ON o.id_obra = e.id_obra
      WHERE o.titulo = ? AND NOT EXISTS (SELECT 1 FROM emprestimos m WHERE m.id_exemplar = x.id_exemplar AND m.data_devolucao_real IS NULL)
      ORDER BY x.id_exemplar LIMIT 1`, [titulo]);
  const [lei] = await query('SELECT id_leitor FROM leitores WHERE codigo_leitor = ?', [matricula]);
  const h = hoje();
  await query(
    `INSERT INTO emprestimos (id_exemplar, id_leitor, emprestado_em, a_ser_devolvido, data_devolucao_real, status_emprestimo)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [ex.id_exemplar, lei.id_leitor, somarDias(h, -ini), venc === null ? somarDias(h, -ini + config.loanDays) : somarDias(h, venc),
      devolvido === null ? null : somarDias(h, -devolvido), devolvido === null ? 'Ativo' : 'Devolvido']);
}

(async () => {
  try {
    if (config.isProd) throw new Error('O seed não roda em produção.');
    const [{ n }] = await query('SELECT COUNT(*) AS n FROM obras');
    if (Number(n) > 0) throw new Error('O banco já tem livros. O seed só roda em banco sem obras.');

    for (const l of LIVROS) await livros.criar(l);
    for (const [mat, nome, email, senha, turma] of LEITORES) {
      await query('INSERT INTO leitores (codigo_leitor, nome, turma, email, senha_hash) VALUES (?, ?, ?, ?, ?)',
        [mat, nome, turma, email, senha ? await bcrypt.hash(senha, 10) : null]);
    }
    await query('INSERT INTO funcionarios (matricula, nome, email, senha_hash) VALUES (?, ?, ?, ?)',
      ['F-0001', 'Marcos Ribeiro', 'func@nexus.com', await bcrypt.hash('admin', 10)]);

    // devolvidos primeiro (liberam o exemplar para os abertos)
    for (const [t, m, a, b] of DEVOLVIDOS) await abrir(t, m, a, null, b);
    for (const [t, m, a, venc] of ABERTOS) await abrir(t, m, a, venc, null);
    console.log('Dados de demonstração criados.');
    console.log('Leitor: leitor@nexus.com / 1234   |   Funcionário: func@nexus.com / admin');
  } catch (e) {
    console.error('Erro:', e.message);
    process.exitCode = 1;
  } finally {
    await fechar();
  }
})();
