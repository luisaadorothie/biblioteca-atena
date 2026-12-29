const { inicioDoDia, fimDoDia } = require('./datas');

// prateleira é texto no banco: devolve número quando for só dígitos (o front exibe igual).
const prat = (v) => (v !== null && v !== undefined && /^\d+$/.test(String(v)) ? Number(v) : v ?? '');

function livro(r) {
  return {
    id: r.id,
    titulo: r.titulo,
    autor: r.autor || '',
    categoria: r.categoria || '',
    ano: r.ano ?? null,
    paginas: r.paginas || 0,
    disponiveis: Number(r.disponiveis) || 0,
    total: Number(r.total) || 0,
    sinopse: r.sinopse || '',
    destaque: !!r.destaque,
    autoriaNegra: !!Number(r.autoria_negra),
    estante: r.estante ?? '',
    prateleira: prat(r.prateleira),
    capa: Number(r.tem_capa) ? `/api/livros/${r.id}/capa?v=${r.capa_v}` : '',
  };
}

function emprestimo(r) {
  return {
    livroId: r.livro_id,
    matricula: r.matricula,
    leitorNome: r.leitor_nome,
    dataEmprestimo: inicioDoDia(r.emprestado_em),
    dataDevolucao: fimDoDia(r.a_ser_devolvido),
  };
}

function historico(r) {
  return {
    livroId: r.livro_id,
    dataEmprestimo: inicioDoDia(r.emprestado_em),
    dataDevolvido: inicioDoDia(r.data_devolucao_real),
  };
}

// Registro completo de empréstimo (painel do funcionário): datas puras 'AAAA-MM-DD'.
function registro(r) {
  return {
    id: r.id,
    livroId: r.livro_id,
    livroTitulo: r.livro_titulo,
    matricula: r.matricula,
    leitorNome: r.leitor_nome,
    dataEmprestimo: r.emprestado_em,
    dataPrevista: r.a_ser_devolvido,
    dataDevolvido: r.data_devolucao_real || null,
  };
}

function usuario(r) {
  return {
    matricula: r.matricula,
    nome: r.nome,
    email: r.email || '',
    perfil: r.perfil,
    turma: r.turma || '',
    acesso: !!r.acesso,
  };
}

module.exports = { livro, emprestimo, historico, registro, usuario };
