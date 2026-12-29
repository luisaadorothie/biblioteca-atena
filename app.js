/* =========================================================
   ATENA Biblioteca · front-end
   ---------------------------------------------------------
   Para integrar com o Node.js: coloque USE_MOCK = false e
   ajuste os endpoints do objeto API (logo abaixo).

   Contrato esperado do backend (JSON). O token vai em
   "Authorization: Bearer <token>".

   AUTENTICAÇÃO
   POST /api/auth/login   { perfil, usuario, senha }
        -> { token, usuario: { nome, perfil, matricula } }
           perfil: "leitor" | "funcionario"
   POST /api/auth/logout  (opcional)

   LIVROS
   GET    /api/livros     -> [{ id, titulo, autor, categoria, ano, paginas,
                                disponiveis, total, sinopse, destaque,
                                autoriaNegra, estante, prateleira(texto) }]
   POST   /api/livros            (funcionário) corpo = campos acima, sem id/disponiveis
   PUT    /api/livros/:id        (funcionário)
   DELETE /api/livros/:id        (funcionário) recusar se houver empréstimo ativo
   PATCH  /api/livros/:id/localizacao  { estante, prateleira }  (funcionário)

   EMPRÉSTIMOS
   GET  /api/emprestimos  -> leitor: só os dele | funcionário: todos
                             [{ livroId, matricula, leitorNome,
                                dataEmprestimo, dataDevolucao }]
   POST /api/livros/:id/emprestar  { matricula }  (matrícula só vale p/ funcionário)
   POST /api/livros/:id/devolver   { matricula }
   POST /api/livros/:id/renovar    { matricula }  (funcionário)
   GET  /api/historico    -> (leitor) livros que ele já pegou, incluindo devolvidos
                             [{ livroId, dataEmprestimo, dataDevolvido }]

   USUÁRIOS (funcionário)
   GET    /api/usuarios             -> [{ nome, email, matricula, perfil }]
   POST   /api/usuarios             { nome, email, matricula, perfil, senha }
   PUT    /api/usuarios/:matricula  { nome, email, perfil, senha? }
   DELETE /api/usuarios/:matricula

   IMPORTANTE: esconder botões aqui não é segurança. O Node precisa
   validar o token e o perfil em CADA rota acima. Nunca devolva senha
   ou hash de senha em /api/usuarios.
   ========================================================= */

// Demonstração sem servidor: ativa no GitHub Pages ou com ?demo no endereço.
const USE_MOCK = location.hostname.endsWith(".github.io") || new URLSearchParams(location.search).has("demo");
const LOAN_DAYS = 14;
const SESSION_KEY = "nexus.session";
const DAY = 864e5;
const daysFromNow = n => new Date(Date.now() + n * DAY).toISOString();

/* ---------- Dados de exemplo (somente enquanto USE_MOCK = true) ---------- */
const MOCK_USERS = [
  { perfil: "leitor", email: "leitor@nexus.com", senha: "1234", nome: "Ana Souza", matricula: "L-1001", turma: "3º A" },
  { perfil: "leitor", email: "bruno@nexus.com", senha: "1234", nome: "Bruno Lima", matricula: "L-1002", turma: "2º B" },
  { perfil: "leitor", email: "carla@nexus.com", senha: "1234", nome: "Carla Dias", matricula: "L-1003", turma: "1º C" },
  { perfil: "leitor", nome: "Diego Alves", matricula: "L-1004", turma: "3º A" }, // leitor sem acesso ao site
  { perfil: "funcionario", email: "func@nexus.com", senha: "admin", nome: "Marcos Ribeiro", matricula: "F-0001" },
];
const DEMO = {
  leitor: { usuario: "leitor@nexus.com", senha: "1234" },
  funcionario: { usuario: "func@nexus.com", senha: "admin" },
};

const MOCK_BOOKS = [
  { id: 1, titulo: "Duna", autor: "Frank Herbert", categoria: "Ficção Científica", ano: 1965, paginas: 688, disponiveis: 3, total: 5, estante: "A", prateleira: 2, sinopse: "Em um deserto hostil, uma família nobre disputa o controle da especiaria mais valiosa do universo.", destaque: true },
  { id: 2, titulo: "Neuromancer", autor: "William Gibson", categoria: "Ficção Científica", ano: 1984, paginas: 320, disponiveis: 0, total: 3, estante: "A", prateleira: 2, sinopse: "Um hacker decadente recebe a chance de voltar ao ciberespaço em uma missão que pode custar tudo.", destaque: true },
  { id: 3, titulo: "Fundação", autor: "Isaac Asimov", categoria: "Ficção Científica", ano: 1951, paginas: 256, disponiveis: 2, total: 4, estante: "A", prateleira: 3, sinopse: "Um matemático prevê a queda do Império Galáctico e cria um plano para encurtar a era de trevas." },
  { id: 4, titulo: "Sapiens", autor: "Yuval Noah Harari", categoria: "História", ano: 2011, paginas: 464, disponiveis: 4, total: 6, estante: "B", prateleira: 1, sinopse: "Uma breve história da humanidade, da revolução cognitiva aos dilemas da era tecnológica.", destaque: true },
  { id: 5, titulo: "Código Limpo", autor: "Robert C. Martin", categoria: "Tecnologia", ano: 2008, paginas: 464, disponiveis: 2, total: 3, estante: "C", prateleira: 2, sinopse: "Princípios e práticas para escrever código legível, sustentável e profissional." },
  { id: 6, titulo: "O Programador Pragmático", autor: "Andrew Hunt", categoria: "Tecnologia", ano: 1999, paginas: 352, disponiveis: 1, total: 2, estante: "C", prateleira: 3, sinopse: "Dicas atemporais para quem quer evoluir da escrita de código à arte de construir software." },
  { id: 7, titulo: "Dom Casmurro", autor: "Machado de Assis", categoria: "Clássicos", ano: 1899, paginas: 256, disponiveis: 5, total: 5, estante: "D", prateleira: 1, sinopse: "Bentinho narra sua vida e a dúvida que atravessa o amor por Capitu.", autoriaNegra: true },
  { id: 8, titulo: "Grande Sertão: Veredas", autor: "Guimarães Rosa", categoria: "Clássicos", ano: 1956, paginas: 608, disponiveis: 1, total: 3, estante: "D", prateleira: 4, sinopse: "Riobaldo conta sua travessia pelo sertão, entre jagunços, amor e o pacto com o diabo." },
  { id: 9, titulo: "Cosmos", autor: "Carl Sagan", categoria: "Ciência", ano: 1980, paginas: 432, disponiveis: 3, total: 3, estante: "E", prateleira: 2, sinopse: "Uma viagem pela história do universo e pela nossa busca por entendê-lo.", destaque: true },
  { id: 10, titulo: "Uma Breve História do Tempo", autor: "Stephen Hawking", categoria: "Ciência", ano: 1988, paginas: 256, disponiveis: 0, total: 2, estante: "E", prateleira: 5, sinopse: "Buracos negros, Big Bang e a natureza do tempo explicados para quem é curioso." },
  { id: 11, titulo: "1984", autor: "George Orwell", categoria: "Distopia", ano: 1949, paginas: 336, disponiveis: 2, total: 4, estante: "F", prateleira: 1, sinopse: "Em um mundo vigiado pelo Grande Irmão, Winston ousa pensar por conta própria." },
  { id: 12, titulo: "Admirável Mundo Novo", autor: "Aldous Huxley", categoria: "Distopia", ano: 1932, paginas: 288, disponiveis: 4, total: 4, estante: "F", prateleira: 3, sinopse: "Uma sociedade perfeitamente estável, ao custo da liberdade e da individualidade." },
  { id: 13, titulo: "O Hobbit", autor: "J.R.R. Tolkien", categoria: "Fantasia", ano: 1937, paginas: 336, disponiveis: 3, total: 5, estante: "G", prateleira: 2, sinopse: "Bilbo Bolseiro é arrastado para uma jornada inesperada rumo à Montanha Solitária." },
  { id: 14, titulo: "A Revolução dos Bichos", autor: "George Orwell", categoria: "Distopia", ano: 1945, paginas: 152, disponiveis: 3, total: 3, estante: "F", prateleira: 1, sinopse: "Os animais de uma fazenda expulsam o dono, mas o poder encontra novos donos." },
  { id: 15, titulo: "Quarto de Despejo", autor: "Carolina Maria de Jesus", categoria: "Biografia", ano: 1960, paginas: 200, disponiveis: 3, total: 3, estante: "B", prateleira: 2, sinopse: "O diário de uma catadora de papel na favela do Canindé, em São Paulo.", autoriaNegra: true },
];

let mockRecSeq = 0;
const mockLoans = [
  { livroId: 4, matricula: "L-1001", leitorNome: "Ana Souza", dataEmprestimo: daysFromNow(-5), dataDevolucao: daysFromNow(9) },
  { livroId: 1, matricula: "L-1002", leitorNome: "Bruno Lima", dataEmprestimo: daysFromNow(-8), dataDevolucao: daysFromNow(6) },
  { livroId: 10, matricula: "L-1002", leitorNome: "Bruno Lima", dataEmprestimo: daysFromNow(-11), dataDevolucao: daysFromNow(3) },
  { livroId: 2, matricula: "L-1003", leitorNome: "Carla Dias", dataEmprestimo: daysFromNow(-16), dataDevolucao: daysFromNow(-2) },
];

/* Livros que cada leitor já devolveu (base das recomendações) */
const MOCK_HISTORY = [
  { matricula: "L-1001", livroId: 3, dataEmprestimo: daysFromNow(-90), dataDevolvido: daysFromNow(-78) },
  { matricula: "L-1001", livroId: 11, dataEmprestimo: daysFromNow(-70), dataDevolvido: daysFromNow(-58) },
  { matricula: "L-1001", livroId: 9, dataEmprestimo: daysFromNow(-50), dataDevolvido: daysFromNow(-40) },
  { matricula: "L-1001", livroId: 14, dataEmprestimo: daysFromNow(-30), dataDevolvido: daysFromNow(-22) },
  { matricula: "L-1002", livroId: 5, dataEmprestimo: daysFromNow(-60), dataDevolvido: daysFromNow(-48) },
  { matricula: "L-1002", livroId: 6, dataEmprestimo: daysFromNow(-40), dataDevolvido: daysFromNow(-30) },
  { matricula: "L-1003", livroId: 7, dataEmprestimo: daysFromNow(-80), dataDevolvido: daysFromNow(-66) },
  { matricula: "L-1003", livroId: 8, dataEmprestimo: daysFromNow(-55), dataDevolvido: daysFromNow(-40) },
  { matricula: "L-1003", livroId: 13, dataEmprestimo: daysFromNow(-35), dataDevolvido: daysFromNow(-25) },
];

/* ---------- Sessão (token + usuário) ---------- */
function stores() {
  const list = [];
  try { list.push(window.sessionStorage); } catch { /* indisponível */ }
  try { list.push(window.localStorage); } catch { /* indisponível */ }
  return list;
}
const Session = {
  mem: null,
  get() {
    if (this.mem) return this.mem;
    for (const st of stores()) {
      try { const v = st.getItem(SESSION_KEY); if (v) { this.mem = JSON.parse(v); return this.mem; } } catch { /* ignora */ }
    }
    return null;
  },
  set(data, remember) {
    this.clear();
    this.mem = data;
    const [sess, local] = stores();
    try { (remember ? local : sess)?.setItem(SESSION_KEY, JSON.stringify(data)); } catch { /* ignora */ }
  },
  clear() {
    this.mem = null;
    for (const st of stores()) { try { st.removeItem(SESSION_KEY); } catch { /* ignora */ } }
  },
};

/* ---------- Camada de API (troque aqui pelos seus endpoints) ---------- */
let onUnauthorized = () => {};

async function http(url, opts = {}, fallback = "Não foi possível concluir a ação.") {
  const s = Session.get();
  const headers = { "Content-Type": "application/json", ...(s?.token ? { Authorization: `Bearer ${s.token}` } : {}) };
  const r = await fetch(url, { credentials: "same-origin", ...opts, headers });
  if (r.status === 401 && s) { onUnauthorized(); throw new Error("Sua sessão expirou. Entre novamente."); }
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(data.message || fallback);
  return data;
}

const currentUser = () => Session.get()?.usuario;
const requireStaff = () => { if (currentUser()?.perfil !== "funcionario") throw new Error("Apenas funcionários podem fazer isso."); };
const loansOf = id => mockLoans.filter(l => l.livroId === id).length;
const toNum = v => (v === null || v === undefined || v === "" ? null : Number(v));

const API = {
  async login({ perfil, usuario, senha }) {
    if (USE_MOCK) {
      await sleep(650);
      const u = MOCK_USERS.find(x => x.perfil === perfil && x.senha === senha &&
        (norm(x.email) === norm(usuario) || norm(x.matricula) === norm(usuario)));
      if (!u) throw new Error("Usuário ou senha incorretos.");
      return { token: `mock-${u.matricula}`, usuario: { nome: u.nome, perfil: u.perfil, matricula: u.matricula } };
    }
    return http("/api/auth/login", { method: "POST", body: JSON.stringify({ perfil, usuario, senha }) }, "Usuário ou senha incorretos.");
  },
  async registrar(d) {
    if (USE_MOCK) {
      await sleep(700);
      const sem = t => norm(String(t || "")).replace(/\s+/g, " ").trim();
      if (String(d.nome).trim().split(/\s+/).length < 2) throw new Error("Informe seu nome completo.");
      if (String(d.senha).length < 6) throw new Error("A senha precisa ter pelo menos 6 caracteres.");
      if (MOCK_USERS.some(x => x.email && norm(x.email) === norm(d.email))) throw new Error("Este e-mail já está cadastrado. Tente entrar.");
      let u;
      if (d.matricula) {
        u = MOCK_USERS.find(x => x.perfil === "leitor" && norm(x.matricula) === norm(d.matricula));
        if (!u) throw new Error("Matrícula não encontrada. Se ainda não tem uma, deixe o campo em branco.");
        if (u.senha) throw new Error("Esta matrícula já tem acesso. Tente entrar ou procure a biblioteca.");
        if (sem(u.nome) !== sem(d.nome)) throw new Error("O nome não confere com o cadastro desta matrícula. Procure a biblioteca.");
        Object.assign(u, { email: d.email.toLowerCase(), senha: d.senha, turma: u.turma || d.turma || "" });
      } else {
        const n = MOCK_USERS.length + 1;
        u = { perfil: "leitor", nome: d.nome.trim(), email: d.email.toLowerCase(), senha: d.senha, matricula: `L-${String(1000 + n)}`, turma: d.turma || "" };
        MOCK_USERS.push(u);
      }
      return { token: `mock-${u.matricula}`, usuario: { nome: u.nome, perfil: u.perfil, matricula: u.matricula } };
    }
    return http("/api/auth/registro", { method: "POST", body: JSON.stringify(d) }, "Não foi possível criar a conta.");
  },
  async logout() {
    if (USE_MOCK) return;
    try { await http("/api/auth/logout", { method: "POST" }); } catch { /* sessão já encerrada */ }
  },

  /* ----- Livros ----- */
  async listarLivros() {
    if (USE_MOCK) { await sleep(500); return structuredClone(MOCK_BOOKS); }
    return http("/api/livros", {}, "Falha ao carregar livros");
  },
  async salvarLivro(d) {
    if (USE_MOCK) {
      await sleep(450); requireStaff();
      const total = toNum(d.total);
      if (!(total >= 1)) throw new Error("Informe ao menos 1 exemplar.");
      const dados = {
        titulo: d.titulo, autor: d.autor, categoria: d.categoria, ano: toNum(d.ano) || 0, paginas: toNum(d.paginas) || 0,
        total, estante: String(d.estante || "").toUpperCase(), prateleira: String(d.prateleira ?? "").trim() || "1",
        sinopse: d.sinopse || "", destaque: !!d.destaque, autoriaNegra: !!d.autoriaNegra,
      };
      if (d.id) {
        const b = MOCK_BOOKS.find(x => x.id === d.id);
        if (!b) throw new Error("Livro não encontrado.");
        const emprestados = loansOf(b.id);
        if (total < emprestados) throw new Error(`Há ${emprestados} exemplar(es) emprestado(s). O total não pode ser menor.`);
        Object.assign(b, dados, { disponiveis: total - emprestados });
        return structuredClone(b);
      }
      const novo = { id: Math.max(0, ...MOCK_BOOKS.map(x => x.id)) + 1, ...dados, disponiveis: total };
      MOCK_BOOKS.push(novo);
      return structuredClone(novo);
    }
    const { id, ...corpo } = d;
    return http(id ? `/api/livros/${id}` : "/api/livros", { method: id ? "PUT" : "POST", body: JSON.stringify(corpo) }, "Não foi possível salvar o livro");
  },
  async excluirLivro(id) {
    if (USE_MOCK) {
      await sleep(400); requireStaff();
      if (loansOf(id)) throw new Error("Este livro tem empréstimo ativo. Registre a devolução antes de excluir.");
      const i = MOCK_BOOKS.findIndex(x => x.id === id);
      if (i < 0) throw new Error("Livro não encontrado.");
      MOCK_BOOKS.splice(i, 1);
      return { ok: true };
    }
    return http(`/api/livros/${id}`, { method: "DELETE" }, "Não foi possível excluir o livro");
  },
  async salvarCapa(livroId, imagem) {
    if (USE_MOCK) {
      await sleep(400); requireStaff();
      const b = MOCK_BOOKS.find(x => x.id === livroId);
      if (!b) throw new Error("Livro não encontrado.");
      b.capa = imagem;
      return { ok: true };
    }
    return http(`/api/livros/${livroId}/capa`, { method: "PUT", body: JSON.stringify({ imagem }) }, "Não foi possível salvar a capa");
  },
  async removerCapa(livroId) {
    if (USE_MOCK) {
      await sleep(300); requireStaff();
      const b = MOCK_BOOKS.find(x => x.id === livroId);
      if (!b) throw new Error("Livro não encontrado.");
      b.capa = "";
      return { ok: true };
    }
    return http(`/api/livros/${livroId}/capa`, { method: "DELETE" }, "Não foi possível remover a capa");
  },
  async atualizarLocalizacao(livroId, { estante, prateleira }) {
    if (USE_MOCK) {
      await sleep(400); requireStaff();
      const b = MOCK_BOOKS.find(x => x.id === livroId);
      if (!b) throw new Error("Livro não encontrado.");
      b.estante = estante; b.prateleira = prateleira;
      return { ok: true };
    }
    return http(`/api/livros/${livroId}/localizacao`, { method: "PATCH", body: JSON.stringify({ estante, prateleira }) }, "Não foi possível salvar a localização");
  },

  /* ----- Empréstimos ----- */
  async listarEmprestimos() {
    if (USE_MOCK) {
      const u = currentUser();
      const list = u?.perfil === "funcionario" ? mockLoans : mockLoans.filter(l => l.matricula === u?.matricula);
      return structuredClone(list);
    }
    return http("/api/emprestimos", {}, "Falha ao carregar empréstimos");
  },
  async listarHistorico() {
    if (USE_MOCK) {
      const u = currentUser();
      return structuredClone(MOCK_HISTORY.filter(h => h.matricula === u?.matricula));
    }
    return http("/api/historico", {}, "Falha ao carregar o histórico");
  },
  async emprestar(livroId, matricula) {
    if (USE_MOCK) {
      await sleep(500);
      const u = currentUser();
      let leitor = u;
      if (u.perfil === "funcionario") {
        leitor = MOCK_USERS.find(x => x.perfil === "leitor" && norm(x.matricula) === norm(matricula || ""));
        if (!leitor) throw new Error("Matrícula de leitor não encontrada.");
      }
      const b = MOCK_BOOKS.find(x => x.id === livroId);
      if (!b || b.disponiveis < 1) throw new Error("Livro indisponível.");
      if (mockLoans.some(l => l.livroId === livroId && l.matricula === leitor.matricula)) throw new Error("Este leitor já está com este livro.");
      b.disponiveis--;
      const loan = { livroId, matricula: leitor.matricula, leitorNome: leitor.nome, dataEmprestimo: daysFromNow(0), dataDevolucao: daysFromNow(LOAN_DAYS) };
      mockLoans.push(loan);
      return loan;
    }
    return http(`/api/livros/${livroId}/emprestar`, { method: "POST", body: JSON.stringify({ matricula }) }, "Não foi possível emprestar");
  },
  async devolver(livroId, matricula) {
    if (USE_MOCK) {
      await sleep(400);
      const u = currentUser();
      const mat = u.perfil === "funcionario" ? matricula : u.matricula;
      const i = mockLoans.findIndex(l => l.livroId === livroId && l.matricula === mat);
      if (i < 0) throw new Error("Empréstimo não encontrado.");
      const [l] = mockLoans.splice(i, 1);
      MOCK_HISTORY.push({ matricula: l.matricula, livroId, dataEmprestimo: l.dataEmprestimo, dataDevolvido: daysFromNow(0) });
      const b = MOCK_BOOKS.find(x => x.id === livroId);
      if (b) b.disponiveis++;
      return { ok: true };
    }
    return http(`/api/livros/${livroId}/devolver`, { method: "POST", body: JSON.stringify({ matricula }) }, "Não foi possível devolver");
  },
  async renovar(livroId, matricula) {
    if (USE_MOCK) {
      await sleep(350); requireStaff();
      const l = mockLoans.find(x => x.livroId === livroId && x.matricula === matricula);
      if (!l) throw new Error("Empréstimo não encontrado.");
      const base = Math.max(Date.now(), new Date(l.dataDevolucao).getTime());
      l.dataDevolucao = new Date(base + LOAN_DAYS * DAY).toISOString();
      return structuredClone(l);
    }
    return http(`/api/livros/${livroId}/renovar`, { method: "POST", body: JSON.stringify({ matricula }) }, "Não foi possível renovar");
  },

  /* ----- Registros de empréstimo (funcionário): histórico, leituras passadas e correção de datas ----- */
  async listarRegistros() {
    if (USE_MOCK) {
      requireStaff();
      const nome = m => MOCK_USERS.find(u => u.matricula === m)?.nome || m;
      const tit = id => MOCK_BOOKS.find(b => b.id === id)?.titulo || "Livro removido";
      const out = [];
      mockLoans.forEach(l => { l._id ||= ++mockRecSeq; out.push({ id: l._id, livroId: l.livroId, livroTitulo: tit(l.livroId), matricula: l.matricula, leitorNome: l.leitorNome || nome(l.matricula), dataEmprestimo: isoToDay(l.dataEmprestimo), dataPrevista: isoToDay(l.dataDevolucao), dataDevolvido: null }); });
      MOCK_HISTORY.forEach(h => { h._id ||= ++mockRecSeq; out.push({ id: h._id, livroId: h.livroId, livroTitulo: tit(h.livroId), matricula: h.matricula, leitorNome: nome(h.matricula), dataEmprestimo: isoToDay(h.dataEmprestimo), dataPrevista: isoToDay(h.dataPrevista || h.dataEmprestimo), dataDevolvido: isoToDay(h.dataDevolvido) }); });
      return out.sort((a, b) => (b.dataEmprestimo > a.dataEmprestimo ? 1 : -1));
    }
    return http("/api/emprestimos/registros", {}, "Falha ao carregar os registros");
  },
  async salvarRegistro(d, id) {
    if (USE_MOCK) {
      await sleep(450); requireStaff();
      const hoje = todayStr();
      if (!d.dataEmprestimo) throw new Error("Informe a data de retirada.");
      if (d.dataEmprestimo > hoje) throw new Error("A data de retirada não pode ser no futuro.");
      if (d.dataDevolvido && d.dataDevolvido < d.dataEmprestimo) throw new Error("A devolução não pode ser antes da retirada.");
      if (d.dataDevolvido && d.dataDevolvido > hoje) throw new Error("A data de devolução não pode ser no futuro.");
      const prevista = d.dataPrevista || isoToDay(new Date(new Date(`${d.dataEmprestimo}T12:00:00`).getTime() + LOAN_DAYS * DAY));
      if (prevista < d.dataEmprestimo) throw new Error("A devolução prevista não pode ser antes da retirada.");
      if (!id) {
        const leitor = MOCK_USERS.find(u => u.perfil === "leitor" && u.matricula === d.matricula);
        if (!leitor) throw new Error("Leitor não encontrado.");
        const b = MOCK_BOOKS.find(x => x.id === Number(d.livroId));
        if (!b) throw new Error("Livro não encontrado.");
        if (d.dataDevolvido) {
          MOCK_HISTORY.push({ matricula: leitor.matricula, livroId: b.id, dataEmprestimo: dayToIso(d.dataEmprestimo), dataPrevista: dayToIso(prevista), dataDevolvido: dayToIso(d.dataDevolvido) });
        } else {
          if (b.disponiveis < 1) throw new Error("Não há exemplares disponíveis deste livro.");
          if (mockLoans.some(l => l.livroId === b.id && l.matricula === leitor.matricula)) throw new Error("Este leitor já está com este livro.");
          mockLoans.push({ livroId: b.id, matricula: leitor.matricula, leitorNome: leitor.nome, dataEmprestimo: dayToIso(d.dataEmprestimo), dataDevolucao: dayToIso(prevista) });
          b.disponiveis--;
        }
        return { ok: true };
      }
      const iL = mockLoans.findIndex(l => l._id === id), iH = MOCK_HISTORY.findIndex(h => h._id === id);
      if (iL < 0 && iH < 0) throw new Error("Registro não encontrado.");
      if (iL >= 0) {
        const l = mockLoans[iL];
        if (d.dataDevolvido) { // fechou o empréstimo
          mockLoans.splice(iL, 1);
          MOCK_HISTORY.push({ _id: l._id, matricula: l.matricula, livroId: l.livroId, dataEmprestimo: dayToIso(d.dataEmprestimo), dataPrevista: dayToIso(prevista), dataDevolvido: dayToIso(d.dataDevolvido) });
          const b = MOCK_BOOKS.find(x => x.id === l.livroId); if (b) b.disponiveis++;
        } else Object.assign(l, { dataEmprestimo: dayToIso(d.dataEmprestimo), dataDevolucao: dayToIso(prevista) });
      } else {
        const h = MOCK_HISTORY[iH];
        if (d.dataDevolvido) Object.assign(h, { dataEmprestimo: dayToIso(d.dataEmprestimo), dataPrevista: dayToIso(prevista), dataDevolvido: dayToIso(d.dataDevolvido) });
        else { // reabriu
          const b = MOCK_BOOKS.find(x => x.id === h.livroId);
          if (!b || b.disponiveis < 1) throw new Error("Esse exemplar já está emprestado a outra pessoa. Informe a data de devolução.");
          MOCK_HISTORY.splice(iH, 1);
          mockLoans.push({ _id: h._id, livroId: h.livroId, matricula: h.matricula, leitorNome: MOCK_USERS.find(u => u.matricula === h.matricula)?.nome, dataEmprestimo: dayToIso(d.dataEmprestimo), dataDevolucao: dayToIso(prevista) });
          b.disponiveis--;
        }
      }
      return { ok: true };
    }
    return id
      ? http(`/api/emprestimos/${id}`, { method: "PUT", body: JSON.stringify(d) }, "Não foi possível salvar o registro")
      : http("/api/emprestimos", { method: "POST", body: JSON.stringify(d) }, "Não foi possível salvar o registro");
  },
  async excluirRegistro(id) {
    if (USE_MOCK) {
      await sleep(350); requireStaff();
      const iL = mockLoans.findIndex(l => l._id === id), iH = MOCK_HISTORY.findIndex(h => h._id === id);
      if (iL >= 0) { const b = MOCK_BOOKS.find(x => x.id === mockLoans[iL].livroId); if (b) b.disponiveis++; mockLoans.splice(iL, 1); }
      else if (iH >= 0) MOCK_HISTORY.splice(iH, 1);
      else throw new Error("Registro não encontrado.");
      return { ok: true };
    }
    return http(`/api/emprestimos/${id}`, { method: "DELETE" }, "Não foi possível excluir o registro");
  },

  /* ----- Usuários ----- */
  async listarUsuarios() {
    if (USE_MOCK) {
      requireStaff();
      return MOCK_USERS.map(({ senha, ...u }) => ({ email: "", turma: "", ...u, acesso: !!senha }));
    }
    return http("/api/usuarios", {}, "Falha ao carregar usuários");
  },
  async salvarUsuario(d, original) {
    if (USE_MOCK) {
      await sleep(400); requireStaff();
      const func = d.perfil === "funcionario";
      const email = (d.email || "").trim();
      const emailEmUso = ignorar => email && MOCK_USERS.some(x => x !== ignorar && norm(x.email || "") === norm(email));
      if (original) {
        const u = MOCK_USERS.find(x => x.matricula === original);
        if (!u) throw new Error("Usuário não encontrado.");
        if (d.perfil && d.perfil !== u.perfil) throw new Error("Não é possível trocar o perfil de uma conta existente.");
        if (emailEmUso(u)) throw new Error("Já existe um usuário com este e-mail.");
        if (u.perfil === "leitor") {
          if (!email) { delete u.senha; }
          else if (!d.senha && !u.senha) throw new Error("Informe uma senha para dar acesso a este leitor.");
        }
        Object.assign(u, { nome: d.nome, email, turma: d.turma || "" });
        if (!email && u.perfil === "leitor") u.email = "";
        if (d.senha) u.senha = d.senha;
        mockLoans.forEach(l => { if (l.matricula === u.matricula) l.leitorNome = u.nome; });
        return { ok: true };
      }
      if (MOCK_USERS.some(x => norm(x.matricula) === norm(d.matricula))) throw new Error("Já existe uma conta com esta matrícula.");
      if (emailEmUso(null)) throw new Error("Já existe um usuário com este e-mail.");
      if (func && (!email || !d.senha)) throw new Error("Funcionário precisa de e-mail e senha.");
      if (!func && !!email !== !!d.senha) throw new Error("Para dar acesso ao leitor informe e-mail e senha. Para não dar acesso, deixe os dois em branco.");
      MOCK_USERS.push({ perfil: d.perfil, email, senha: d.senha || undefined, nome: d.nome, matricula: d.matricula, turma: d.turma || "" });
      return { ok: true };
    }
    return original
      ? http(`/api/usuarios/${encodeURIComponent(original)}`, { method: "PUT", body: JSON.stringify(d) }, "Não foi possível salvar o usuário")
      : http("/api/usuarios", { method: "POST", body: JSON.stringify(d) }, "Não foi possível criar o usuário");
  },
  async excluirUsuario(matricula) {
    if (USE_MOCK) {
      await sleep(400); requireStaff();
      if (matricula === currentUser().matricula) throw new Error("Você não pode excluir a própria conta.");
      if (mockLoans.some(l => l.matricula === matricula)) throw new Error("Este usuário tem empréstimos ativos. Registre as devoluções antes de excluir.");
      const i = MOCK_USERS.findIndex(x => x.matricula === matricula);
      if (i < 0) throw new Error("Usuário não encontrado.");
      MOCK_USERS.splice(i, 1);
      return { ok: true };
    }
    return http(`/api/usuarios/${encodeURIComponent(matricula)}`, { method: "DELETE" }, "Não foi possível excluir o usuário");
  },
};

/* ---------- Estado ---------- */
const state = { user: null, books: [], loans: [], history: [], users: [], records: [], query: "", category: "Todos", shelf: "Todas", onlyAvailable: false, onlyBlack: false, sort: "titulo" };
const admin = { tab: "livros", q: "" };
let currentRole = "leitor";

/* ---------- Utilidades ---------- */
const $ = (s, el = document) => el.querySelector(s);
const sleep = ms => new Promise(r => setTimeout(r, ms));
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const norm = s => String(s ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
const hueOf = str => { let h = 0; for (const c of String(str)) h = (h * 31 + c.charCodeAt(0)) % 360; return h; };
const fmtDate = iso => new Date(iso).toLocaleDateString("pt-BR", { day: "2-digit", month: "short" });
const todayStr = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
const dayToIso = day => new Date(`${day}T12:00:00`).toISOString();
const isoToDay = iso => { const d = new Date(iso); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
const fmtDay = day => { if (!day) return "—"; const [y, m, d] = day.split("-").map(Number); return new Date(y, m - 1, d).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric" }); };
const fmtDateFull = iso => new Date(iso).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", year: "2-digit" });
const getBook = id => state.books.find(b => b.id === id);
const isStaff = () => state.user?.perfil === "funcionario";
const roleLabel = p => (p === "funcionario" ? "Funcionário" : "Leitor");
const isLate = l => new Date(l.dataDevolucao) < new Date();

const PIN = `<svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11z"/><circle cx="12" cy="10" r="2.3" fill="none" stroke="currentColor" stroke-width="2"/></svg>`;
const locText = b => (b.estante ? `Estante ${b.estante} · Prat. ${b.prateleira}` : "Localização não informada");

function toast(msg, type = "info") {
  const el = document.createElement("div");
  el.className = `toast ${type}`;
  el.textContent = msg;
  $("#toasts").appendChild(el);
  setTimeout(() => { el.classList.add("out"); setTimeout(() => el.remove(), 300); }, 3400);
}

/* =========================================================
   LOGIN / SESSÃO
   ========================================================= */
function setRole(role) {
  currentRole = role;
  const tabs = $("#roleTabs");
  tabs.dataset.role = role;
  tabs.querySelectorAll("button").forEach(b => {
    const on = b.dataset.role === role;
    b.classList.toggle("active", on);
    b.setAttribute("aria-selected", String(on));
  });
  $("#loginUser").placeholder = role === "funcionario" ? "func@biblioteca.com ou F-0001" : "voce@exemplo.com ou L-1001";
  $("#demoBox").hidden = !USE_MOCK;
  $("#goSignupWrap").hidden = role !== "leitor";
  $("#demoText").textContent = `${DEMO[role].usuario}  ·  senha: ${DEMO[role].senha}`;
  showLoginError("");
}

function setAuthMode(mode) {
  const signup = mode === "signup";
  $("#loginForm").hidden = signup;
  $("#signupForm").hidden = !signup;
  $("#roleTabs").hidden = signup;
  $("#goSignupWrap").hidden = signup || currentRole !== "leitor";
  $("#demoBox").hidden = signup || !USE_MOCK;
  $("#authTitle").textContent = signup ? "Criar minha conta" : "Acessar a biblioteca";
  $("#authSub").textContent = signup ? "Cadastro de leitor. Leva menos de um minuto." : "Escolha seu perfil para continuar.";
  showLoginError(""); showSignupError("");
  if (signup) $("#suNome").focus();
}

function showSignupError(msg) {
  const el = $("#signupError");
  el.textContent = msg;
  el.classList.remove("shake");
  if (msg) { void el.offsetWidth; el.classList.add("shake"); }
}

function showLoginError(msg) {
  const el = $("#loginError");
  el.textContent = msg;
  el.classList.remove("shake");
  if (msg) { void el.offsetWidth; el.classList.add("shake"); }
}

function setLoginBusy(busy) {
  const b = $("#loginBtn");
  b.disabled = busy;
  b.textContent = busy ? "Entrando…" : "Entrar";
}

$("#roleTabs").addEventListener("click", e => {
  const b = e.target.closest("button[data-role]");
  if (b) setRole(b.dataset.role);
});
$("#demoFill").addEventListener("click", () => {
  $("#loginUser").value = DEMO[currentRole].usuario;
  $("#loginPass").value = DEMO[currentRole].senha;
  showLoginError("");
});
$("#togglePass").addEventListener("click", e => {
  const inp = $("#loginPass"), show = inp.type === "password";
  inp.type = show ? "text" : "password";
  e.currentTarget.textContent = show ? "Ocultar" : "Mostrar";
  e.currentTarget.setAttribute("aria-label", show ? "Ocultar senha" : "Mostrar senha");
});

$("#loginForm").addEventListener("submit", async e => {
  e.preventDefault();
  const usuario = $("#loginUser").value.trim(), senha = $("#loginPass").value;
  if (!usuario || !senha) return showLoginError("Preencha o usuário e a senha.");
  showLoginError("");
  setLoginBusy(true);
  try {
    const res = await API.login({ perfil: currentRole, usuario, senha });
    if (!res?.usuario) throw new Error("Resposta de login inválida.");
    Session.set({ token: res.token, usuario: res.usuario }, $("#remember").checked);
    $("#loginPass").value = "";
    await enterApp(res.usuario, true);
  } catch (err) {
    showLoginError(err.message);
  } finally {
    setLoginBusy(false);
  }
});

$("#goSignup").addEventListener("click", () => setAuthMode("signup"));
$("#goLogin").addEventListener("click", () => setAuthMode("login"));
$("#signupForm").addEventListener("submit", async e => {
  e.preventDefault();
  const d = {
    nome: $("#suNome").value.trim(), turma: $("#suTurma").value.trim(), matricula: $("#suMat").value.trim(),
    email: $("#suEmail").value.trim(), senha: $("#suPass").value,
  };
  if (!d.nome || !d.email || !d.senha) return showSignupError("Preencha nome, e-mail e senha.");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(d.email)) return showSignupError("E-mail inválido.");
  if (d.senha.length < 6) return showSignupError("A senha precisa ter pelo menos 6 caracteres.");
  if (d.senha !== $("#suPass2").value) return showSignupError("As senhas não são iguais.");
  showSignupError("");
  const b = $("#signupBtn"); b.disabled = true; b.textContent = "Criando…";
  try {
    const res = await API.registrar(d);
    if (!res?.usuario) throw new Error("Resposta inválida do servidor.");
    Session.set({ token: res.token, usuario: res.usuario }, true);
    $("#signupForm").reset();
    setAuthMode("login");
    await enterApp(res.usuario, true);
    toast(`Sua matrícula é ${res.usuario.matricula}. Guarde-a!`, "success");
  } catch (err) {
    showSignupError(err.message);
  } finally {
    b.disabled = false; b.textContent = "Criar conta e entrar";
  }
});

function applyUser(u) {
  state.user = u;
  document.body.dataset.role = u.perfil;
  const parts = String(u.nome || "?").trim().split(/\s+/);
  $("#avatar").textContent = ((parts[0]?.[0] || "?") + (parts[1]?.[0] || "")).toUpperCase();
  $("#userName").textContent = u.nome;
  $("#userRole").textContent = roleLabel(u.perfil);
  $("#eyebrowText").textContent = `Olá, ${parts[0]} · acervo sincronizado`;
  const label = u.perfil === "funcionario" ? "Empréstimos ativos" : "Meus empréstimos";
  $("#loansLabel").textContent = label;
  $("#drawerTitle").textContent = label;
}

async function enterApp(u, fresh = false) {
  applyUser(u);
  setView("catalog");
  document.body.dataset.auth = "in";
  window.scrollTo(0, 0);
  $("#books").innerHTML = Array.from({ length: 8 }, () => `<div class="skeleton"></div>`).join("");
  $("#resultInfo").textContent = "Carregando acervo…";
  if (fresh) toast(`Bem-vindo, ${String(u.nome).split(" ")[0]}!`, "success");
  try { await refresh(); }
  catch (err) {
    $("#books").innerHTML = "";
    $("#resultInfo").textContent = "Não foi possível carregar o acervo.";
    toast(err.message, "error");
  }
}

async function logout(msg) {
  try { await API.logout(); } catch { /* segue */ }
  Session.clear();
  Object.assign(state, { user: null, books: [], loans: [], history: [], users: [], records: [], query: "", category: "Todos", shelf: "Todas", onlyAvailable: false, onlyBlack: false, sort: "titulo" });
  Object.assign(admin, { tab: "livros", q: "" });
  $("#searchInput").value = ""; $("#onlyAvailable").checked = false; $("#onlyBlack").checked = false; $("#sortBy").value = "titulo"; $("#adminSearch").value = "";
  document.querySelectorAll("dialog[open]").forEach(d => d.close());
  toggleDrawer(false);
  setView("catalog");
  document.body.dataset.auth = "out";
  document.body.dataset.role = "";
  $("#loginPass").value = "";
  window.scrollTo(0, 0);
  if (msg) toast(msg, "info");
}
onUnauthorized = () => logout();
$("#logout").addEventListener("click", () => logout("Você saiu da conta."));

/* =========================================================
   RECOMENDAÇÕES (baseadas no histórico do leitor)
   Pontuação: categoria mais lida (peso maior para leituras recentes),
   mesmo autor, época parecida, destaque e disponibilidade.
   Para trocar por um motor no servidor, basta substituir esta função
   por uma chamada a GET /api/recomendacoes.
   ========================================================= */
function recommend(limit = 6) {
  const ids = new Set(), read = [];
  const add = id => { if (ids.has(id)) return; ids.add(id); const b = getBook(id); if (b) read.push(b); };
  [...state.history].sort((a, b) => new Date(a.dataEmprestimo) - new Date(b.dataEmprestimo)).forEach(h => add(h.livroId));
  state.loans.forEach(l => add(l.livroId));
  if (!read.length) return { recs: [], profile: null };

  const cat = {}, aut = {};
  let yearSum = 0;
  read.forEach((b, i) => {
    const w = 1 + (0.5 * i) / read.length; // leituras recentes pesam um pouco mais
    cat[b.categoria] = (cat[b.categoria] || 0) + w;
    aut[b.autor] = (aut[b.autor] || 0) + 1;
    yearSum += Number(b.ano) || 0;
  });
  const maxCat = Math.max(...Object.values(cat));
  const catTotal = Object.values(cat).reduce((a, c) => a + c, 0);
  const avgYear = yearSum / read.length;
  const MAX = 7.4;
  const lastRead = pred => [...read].reverse().find(pred);

  const recs = state.books.filter(b => !ids.has(b.id)).map(b => {
    const catRel = (cat[b.categoria] || 0) / maxCat;
    const sameAuthor = aut[b.autor] ? 1 : 0;
    const era = 1 - Math.min(Math.abs((Number(b.ano) || avgYear) - avgYear), 100) / 100;
    const score = 3 * catRel + 2.5 * sameAuthor + 0.8 * era + (b.destaque ? 0.6 : 0) + (b.disponiveis > 0 ? 0.5 : -0.5);
    let why;
    if (sameAuthor) { const src = lastRead(x => x.autor === b.autor); why = `Mesmo autor de <b>${esc(src.titulo)}</b>`; }
    else if (catRel > 0) { const src = lastRead(x => x.categoria === b.categoria); why = `Porque você leu <b>${esc(src.titulo)}</b>`; }
    else why = "Em alta na biblioteca";
    return { book: b, score, why, pct: Math.max(50, Math.min(99, Math.round(50 + (50 * score) / MAX))) };
  }).filter(r => r.score >= 1.2)
    .sort((a, b) => b.score - a.score || a.book.titulo.localeCompare(b.book.titulo, "pt-BR"))
    .slice(0, limit);

  const profile = Object.entries(cat).sort((a, b) => b[1] - a[1]).slice(0, 3)
    .map(([nome, w]) => ({ nome, pct: Math.round((w / catTotal) * 100) }));
  return { recs, profile, total: read.length };
}

function renderRecs() {
  const sec = $("#rec");
  if (isStaff() || !state.user) return;
  const { recs, profile, total } = recommend();
  const box = $("#recList"), pf = $("#profile");
  if (!profile) {
    $("#recSub").textContent = "Ainda não temos o seu histórico.";
    pf.innerHTML = `<div class="rec-empty"><strong>Pegue o seu primeiro livro</strong><span>Assim que você emprestar um título, passamos a sugerir leituras parecidas com o que você gostou.</span></div>`;
    box.innerHTML = "";
    return;
  }
  $("#recSub").textContent = `Escolhidos a partir de ${total} ${total === 1 ? "livro" : "livros"} do seu histórico.`;
  pf.innerHTML = `<div class="pf-title"><small>Seu perfil de leitura</small><strong>${esc(profile[0].nome)}</strong></div>
    <div class="pf-bars">${profile.map(p => `<div class="pf"><span>${esc(p.nome)}</span><i style="--w:${p.pct}%"></i><b>${p.pct}%</b></div>`).join("")}</div>`;
  box.innerHTML = recs.length
    ? recs.map((r, i) => cardHTML(r.book, i).replace(/<\/article>\s*$/, `<div class="rec-why"><span class="match">${r.pct}% de afinidade</span><span>${r.why}</span></div></article>`)).join("")
    : `<div class="rec-empty"><strong>Você já leu quase tudo do seu gosto</strong><span>Explore outras categorias no catálogo abaixo.</span></div>`;
  bindCards(box);
}

/* =========================================================
   RENDERIZAÇÃO DO CATÁLOGO
   ========================================================= */
function coverHTML(b) {
  const texto = `<span class="cover-cat">${esc(b.categoria)}</span>
    <span class="cover-title">${esc(b.titulo)}</span>
    <span class="cover-author">${esc(b.autor)}</span>`;
  if (b.capa) {
    return `<div class="cover has-img" style="--h:${hueOf(b.titulo)}" data-cat="${esc(b.categoria)}" data-tit="${esc(b.titulo)}" data-aut="${esc(b.autor)}">
    <img src="${esc(b.capa)}" alt="Capa de ${esc(b.titulo)}" loading="lazy" decoding="async" />
  </div>`;
  }
  return `<div class="cover" style="--h:${hueOf(b.titulo)}">
    ${texto}
  </div>`;
}
// Se a imagem da capa falhar (arquivo removido, sem rede), volta para a capa gerada.
// "error" não sobe pela árvore, então o ouvinte fica na fase de captura (o CSP bloqueia onerror inline).
document.addEventListener("error", e => {
  const img = e.target;
  if (!(img instanceof HTMLImageElement) || !img.parentElement?.classList.contains("has-img")) return;
  const c = img.parentElement, d = c.dataset;
  c.classList.remove("has-img");
  c.innerHTML = `<span class="cover-cat">${esc(d.cat)}</span><span class="cover-title">${esc(d.tit)}</span><span class="cover-author">${esc(d.aut)}</span>`;
}, true);

// Reduz a foto escolhida para um JPEG pequeno (até ~420 px e 300 KB) antes de enviar ao servidor.
function prepararCapa(file) {
  return new Promise((resolve, reject) => {
    if (!file || !/^image\//.test(file.type)) return reject(new Error("Escolha um arquivo de imagem (JPG, PNG ou WebP)."));
    const url = URL.createObjectURL(file), img = new Image();
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("Não consegui abrir essa imagem.")); };
    img.onload = () => {
      URL.revokeObjectURL(url);
      const escala = Math.min(1, 420 / Math.max(img.width, img.height));
      const cv = document.createElement("canvas");
      cv.width = Math.max(1, Math.round(img.width * escala)); cv.height = Math.max(1, Math.round(img.height * escala));
      const ctx = cv.getContext("2d");
      ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, cv.width, cv.height); // PNG transparente vira fundo branco
      ctx.drawImage(img, 0, 0, cv.width, cv.height);
      for (const q of [0.85, 0.75, 0.65, 0.5, 0.4]) {
        const data = cv.toDataURL("image/jpeg", q);
        if (data.length * 0.75 <= 290 * 1024) return resolve(data);
      }
      reject(new Error("A imagem continua grande demais. Tente outra."));
    };
    img.src = url;
  });
}

function cardHTML(b, i = 0) {
  const ok = b.disponiveis > 0;
  return `<article class="book" tabindex="0" data-id="${b.id}" style="--h:${hueOf(b.titulo)}; animation-delay:${Math.min(i, 12) * 55}ms">
    ${coverHTML(b)}
    <div class="book-info">
      <div><h3>${esc(b.titulo)}</h3><p>${esc(b.autor)}${b.ano ? ` · ${esc(b.ano)}` : ""}</p>${b.autoriaNegra ? `<span class="tag-negra" title="Autoria negra">✊🏾 Autoria negra</span>` : ""}</div>
      <span class="badge ${ok ? "ok" : "no"}">${ok ? `${b.disponiveis} disp.` : "Indisp."}</span>
    </div>
    <div class="book-loc ${b.estante ? "" : "none"}">${PIN}<span>${esc(locText(b))}</span></div>
  </article>`;
}

function filtered() {
  const q = norm(state.query.trim());
  const list = state.books.filter(b =>
    (state.category === "Todos" || b.categoria === state.category) &&
    (state.shelf === "Todas" || b.estante === state.shelf) &&
    (!state.onlyAvailable || b.disponiveis > 0) &&
    (!state.onlyBlack || b.autoriaNegra) &&
    (!q || norm(`${b.titulo} ${b.autor} ${b.categoria} estante ${b.estante} prateleira ${b.prateleira}`).includes(q))
  );
  const s = state.sort;
  list.sort((a, b) => s === "ano" ? b.ano - a.ano : String(a[s]).localeCompare(String(b[s]), "pt-BR"));
  return list;
}

function renderCatalog() {
  const list = filtered();
  $("#books").innerHTML = list.map(cardHTML).join("");
  $("#empty").hidden = list.length > 0;
  $("#resultInfo").textContent = `${list.length} ${list.length === 1 ? "livro encontrado" : "livros encontrados"}`;
  bindCards($("#books"));
}

function renderChips() {
  const cats = ["Todos", ...new Set(state.books.map(b => b.categoria))];
  if (!cats.includes(state.category)) state.category = "Todos";
  $("#chips").innerHTML = cats.map(c => `<button class="chip ${c === state.category ? "active" : ""}" role="tab" data-cat="${esc(c)}">${esc(c)}</button>`).join("");
}

function renderShelfFilter() {
  const shelves = [...new Set(state.books.map(b => b.estante).filter(Boolean))].sort((a, b) => String(a).localeCompare(String(b), "pt-BR", { numeric: true }));
  if (state.shelf !== "Todas" && !shelves.includes(state.shelf)) state.shelf = "Todas";
  $("#shelfFilter").innerHTML = `<option value="Todas">Todas as estantes</option>` +
    shelves.map(s => `<option value="${esc(s)}" ${s === state.shelf ? "selected" : ""}>Estante ${esc(s)}</option>`).join("");
}

function renderFeatured() {
  $("#featured").innerHTML = state.books.filter(b => b.destaque).map(cardHTML).join("");
  bindCards($("#featured"));
}

function renderStats() {
  const stats = {
    "stat-total": state.books.length,
    "stat-disp": state.books.filter(b => b.disponiveis > 0).length,
    "stat-cat": new Set(state.books.map(b => b.categoria)).size,
  };
  for (const [k, v] of Object.entries(stats)) countUp($(`[data-count="${k}"]`), v);
}

function countUp(el, to) {
  const from = parseInt(el.textContent) || 0, t0 = performance.now(), dur = 900;
  const step = t => {
    const p = Math.min((t - t0) / dur, 1), e = 1 - Math.pow(1 - p, 3);
    el.textContent = Math.round(from + (to - from) * e);
    if (p < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

function renderLoans() {
  const staff = isStaff();
  $("#loanCount").textContent = state.loans.length;
  const ul = $("#loanList");
  if (!state.loans.length) {
    ul.innerHTML = `<li class="loan-empty">${staff ? "Nenhum empréstimo ativo no momento." : "Você ainda não tem empréstimos ativos.<br />Escolha um livro no catálogo."}</li>`;
    return;
  }
  const sorted = [...state.loans].sort((a, b) => new Date(a.dataDevolucao) - new Date(b.dataDevolucao));
  ul.innerHTML = sorted.map(l => {
    const b = getBook(l.livroId); if (!b) return "";
    const late = isLate(l);
    return `<li class="loan">
      <div class="mini" style="--h:${hueOf(b.titulo)}"></div>
      <div>
        <h4>${esc(b.titulo)}</h4>
        ${staff ? `<small class="reader">${esc(l.leitorNome || "Leitor")} · ${esc(l.matricula || "")}</small>` : `<small>${esc(b.autor)}</small>`}
        <small class="where">${PIN}${esc(locText(b))}</small>
        <small class="due ${late ? "late" : ""}">${late ? "Atrasado · " : "Devolver até "}${fmtDate(l.dataDevolucao)}</small>
      </div>
      <button class="btn btn-ghost" data-return="${b.id}" data-mat="${esc(l.matricula || "")}">Devolver</button>
    </li>`;
  }).join("");
}

/* ---------- Localização (armário holográfico) ---------- */
const prateleiraNum = x => parseInt(x.prateleira, 10) || 0;
function locatorHTML(b) {
  if (!b.estante) {
    return `<div class="locator"><div class="loc-text"><small>Onde encontrar</small><strong>Não informado</strong><span>Peça ajuda no balcão.</span></div></div>`;
  }
  const alvo = prateleiraNum(b);
  const estantes = [...new Set(state.books.map(x => x.estante).filter(Boolean))];
  if (!estantes.includes(b.estante)) estantes.push(b.estante);
  estantes.sort((x, y) => String(x).localeCompare(String(y), "pt-BR", { numeric: true }));
  const cells = estantes.map(e => {
    const on = e === b.estante;
    const n = Math.max(4, ...state.books.filter(x => x.estante === e).map(prateleiraNum), on ? alvo : 0);
    const rows = Array.from({ length: n }, (_, i) => `<i class="${on && i + 1 === alvo ? "on" : ""}"></i>`).join("");
    return `<div class="hcell ${on ? "on" : ""}"><span>${esc(e)}</span>${rows}</div>`;
  }).join("");
  return `<div class="locator holo-loc">
    <div class="holo" role="img" aria-label="Armário holográfico: estante ${esc(b.estante)}, prateleira ${esc(b.prateleira)}">
      <div class="holo-sway"><div class="holo-cab">
        <div class="hp hp1"></div><div class="hp hp2"></div>
        <div class="hp hp3"><div class="hcells">${cells}</div></div>
      </div></div>
    </div>
    <div class="loc-text">
      <small>Onde encontrar</small>
      <strong>Estante ${esc(b.estante)}</strong>
      <span>Prateleira ${esc(b.prateleira)} · contando de cima</span>
    </div>
  </div>`;
}

/* =========================================================
   FORMULÁRIOS E CONFIRMAÇÃO (dentro da página, sem alert/confirm)
   ========================================================= */
function fieldHTML(f, v) {
  const id = `ff_${f.name}`;
  const val = v ?? "";
  const common = `id="${id}" name="${f.name}"${f.required ? " required" : ""}${f.readonly ? " readonly" : ""}${f.disabled ? " disabled" : ""}`;
  if (f.type === "checkbox") {
    return `<label class="check full" for="${id}"><input type="checkbox" id="${id}" name="${f.name}" ${val ? "checked" : ""} /><span>${esc(f.label)}</span></label>`;
  }
  if (f.type === "search") {
    return `<div class="field combo ${f.full ? "full" : ""}"><label for="${id}_q">${esc(f.label)}${f.required ? " *" : ""}</label>
      <input id="${id}_q" type="text" role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="${id}_list" autocomplete="off" placeholder="${esc(f.placeholder || "Digite para buscar…")}" />
      <input type="hidden" id="${id}" name="${f.name}" value="" />
      <ul class="combo-list" id="${id}_list" role="listbox" hidden></ul></div>`;
  }
  let input;
  if (f.type === "textarea") {
    input = `<textarea ${common} rows="3" placeholder="${esc(f.placeholder || "")}">${esc(val)}</textarea>`;
  } else if (f.type === "select") {
    input = `<select ${common}>${f.options.map(o => `<option value="${esc(o.value)}" ${String(o.value) === String(val) ? "selected" : ""}>${esc(o.label)}</option>`).join("")}</select>`;
  } else {
    input = `<input ${common} type="${f.type || "text"}" value="${esc(val)}" placeholder="${esc(f.placeholder || "")}" autocomplete="${f.type === "password" ? "new-password" : "off"}"
      ${f.min != null ? `min="${f.min}"` : ""} ${f.max != null ? `max="${f.max}"` : ""} ${f.list ? `list="${id}_list"` : ""} />` +
      (f.list ? `<datalist id="${id}_list">${f.list.map(x => `<option value="${esc(x)}"></option>`).join("")}</datalist>` : "");
  }
  return `<div class="field ${f.full ? "full" : ""}"><label for="${id}">${esc(f.label)}${f.required ? " *" : ""}</label>${input}${f.help ? `<small class="help">${esc(f.help)}</small>` : ""}</div>`;
}

/* Campo de busca: digite parte do nome (sem acento ou maiúscula) e escolha na lista */
function bindCombo(f, form) {
  const id = `ff_${f.name}`;
  const q = form.querySelector(`#${id}_q`), hid = form.querySelector(`#${id}`), list = form.querySelector(`#${id}_list`);
  const items = f.options.map(o => ({ ...o, key: norm(o.search || o.label) }));
  let shown = [], active = -1;
  const close = () => { list.hidden = true; q.setAttribute("aria-expanded", "false"); active = -1; };
  const paint = () => {
    list.innerHTML = shown.length
      ? shown.map((o, i) => `<li role="option" data-i="${i}" class="${i === active ? "on" : ""}" aria-selected="${i === active}">${esc(o.label)}${o.hint ? `<small>${esc(o.hint)}</small>` : ""}</li>`).join("")
      : `<li class="none">Nada encontrado para “${esc(q.value.trim())}”.</li>`;
    list.hidden = false; q.setAttribute("aria-expanded", "true");
    list.querySelector(".on")?.scrollIntoView({ block: "nearest" });
  };
  const filter = () => {
    const words = norm(q.value.trim()).split(/\s+/).filter(Boolean);
    shown = items.filter(o => words.every(w => o.key.includes(w))).slice(0, 30);
    active = shown.length && words.length ? 0 : -1;
    paint();
  };
  const pick = o => { hid.value = o.value; q.value = o.label; close(); };
  q.addEventListener("input", () => { hid.value = ""; filter(); });
  q.addEventListener("focus", () => { if (!hid.value) filter(); });
  q.addEventListener("keydown", e => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault(); if (list.hidden) filter();
      if (shown.length) { active = (active + (e.key === "ArrowDown" ? 1 : -1) + shown.length) % shown.length; paint(); }
    } else if (e.key === "Enter" && !list.hidden) {
      e.preventDefault(); if (shown[active]) pick(shown[active]);
    } else if (e.key === "Escape" && !list.hidden) {
      e.stopPropagation(); e.preventDefault(); close();
    }
  });
  list.addEventListener("mousedown", e => {
    const li = e.target.closest("li[data-i]"); if (!li) return;
    e.preventDefault(); pick(shown[Number(li.dataset.i)]);
  });
  q.addEventListener("blur", () => setTimeout(() => { if (document.activeElement !== q) close(); }, 120));
}

function readForm(fields, form) {
  const out = {};
  for (const f of fields) {
    const el = form.elements[f.name];
    if (f.type === "checkbox") out[f.name] = el.checked;
    else if (f.type === "number") out[f.name] = el.value === "" ? null : Number(el.value);
    else if (f.type === "password") out[f.name] = el.value;
    else out[f.name] = el.value.trim();
  }
  return out;
}

function openForm({ title, subtitle, fields, values = {}, submitLabel = "Salvar", onSubmit }) {
  const dlg = $("#formDialog");
  $("#formBody").innerHTML = `
    <button type="button" class="icon-btn dialog-close" id="formClose" aria-label="Fechar">✕</button>
    <div class="form-head"><h3>${esc(title)}</h3>${subtitle ? `<p class="muted">${esc(subtitle)}</p>` : ""}</div>
    <form id="genForm" novalidate>
      <div class="form-grid">${fields.map(f => fieldHTML(f, values[f.name])).join("")}</div>
      <p class="form-error" id="formError" role="alert"></p>
      <div class="form-actions">
        <button type="button" class="btn btn-ghost" id="formCancel">Cancelar</button>
        <button type="submit" class="btn btn-primary" id="formSubmit">${esc(submitLabel)}</button>
      </div>
    </form>`;
  const form = $("#genForm"), err = $("#formError"), submit = $("#formSubmit");
  const showErr = m => { err.textContent = m; err.classList.remove("shake"); if (m) { void err.offsetWidth; err.classList.add("shake"); } };
  $("#formClose").onclick = $("#formCancel").onclick = () => dlg.close();
  form.addEventListener("submit", async e => {
    e.preventDefault();
    const v = readForm(fields, form);
    for (const f of fields) {
      const x = v[f.name];
      if (f.required && (x === "" || x === null)) {
        if (f.type === "search") { form.querySelector(`#ff_${f.name}_q`).focus(); return showErr(`Escolha ${f.pick || "uma opção"} na lista de resultados.`); }
        form.elements[f.name].focus(); return showErr(`Preencha o campo “${f.label}”.`);
      }
      if (f.type === "number" && x !== null && f.min != null && x < f.min) { form.elements[f.name].focus(); return showErr(`“${f.label}” deve ser ${f.min} ou mais.`); }
    }
    showErr("");
    submit.disabled = true; submit.textContent = "Salvando…";
    try { await onSubmit(v); dlg.close(); }
    catch (ex) { showErr(ex.message); }
    finally { submit.disabled = false; submit.textContent = submitLabel; }
  });
  fields.filter(f => f.type === "search").forEach(f => bindCombo(f, form));
  if (!dlg.open) dlg.showModal();
  const first = form.querySelector("input:not([readonly]):not([type=checkbox]), select, textarea");
  first?.focus();
}

function confirmAction({ title, text, label = "Confirmar", danger = true }) {
  return new Promise(resolve => {
    const dlg = $("#confirmDialog");
    $("#confirmBody").innerHTML = `
      <div class="form-head"><h3>${esc(title)}</h3><p class="muted">${esc(text)}</p></div>
      <div class="form-actions">
        <button type="button" class="btn btn-ghost" id="cfNo">Cancelar</button>
        <button type="button" class="btn ${danger ? "btn-danger" : "btn-primary"}" id="cfYes">${esc(label)}</button>
      </div>`;
    let done = false;
    const finish = v => { if (done) return; done = true; if (dlg.open) dlg.close(); resolve(v); };
    $("#cfNo").onclick = () => finish(false);
    $("#cfYes").onclick = () => finish(true);
    dlg.addEventListener("close", () => finish(false), { once: true });
    dlg.showModal();
    $("#cfNo").focus();
  });
}

/* ---------- Formulários específicos ---------- */
function bookFields() {
  const cats = [...new Set(state.books.map(b => b.categoria))];
  return [
    { name: "titulo", label: "Título", required: true, full: true },
    { name: "autor", label: "Autor(es)", required: true, help: "Separe vários autores por vírgula." },
    { name: "categoria", label: "Categoria", required: true, list: cats, placeholder: "Escolha ou digite uma nova" },
    { name: "ano", label: "Ano", type: "number", min: 0 },
    { name: "paginas", label: "Páginas", type: "number", min: 0, help: "Deixe em branco se não souber." },
    { name: "total", label: "Exemplares", type: "number", min: 1, required: true, help: "Cópias físicas na biblioteca." },
    { name: "estante", label: "Estante", required: true, placeholder: "Ex.: A" },
    { name: "prateleira", label: "Prateleira", required: true, placeholder: "Ex.: 2" },
    { name: "sinopse", label: "Sinopse", type: "textarea", full: true },
    { name: "destaque", label: "Mostrar em destaque na página inicial", type: "checkbox", full: true },
    { name: "autoriaNegra", label: "Autoria negra (marca os autores listados acima)", type: "checkbox", full: true },
  ];
}

function openBookForm(b) {
  openForm({
    title: b ? "Editar livro" : "Novo livro",
    subtitle: b ? "Altere qualquer informação do livro." : "Cadastre um título no acervo.",
    fields: bookFields(),
    values: b ? { ...b, paginas: b.paginas || "" } : { total: 1, ano: new Date().getFullYear(), prateleira: "1" },
    submitLabel: b ? "Salvar alterações" : "Cadastrar livro",
    onSubmit: async v => {
      await API.salvarLivro({ ...v, id: b?.id });
      toast(b ? "Livro atualizado." : "Livro cadastrado.", "success");
      await afterChange(b?.id);
    },
  });
}

async function deleteBook(b) {
  const ok = await confirmAction({ title: `Excluir “${b.titulo}”?`, text: "O livro sai do acervo. Essa ação não pode ser desfeita.", label: "Excluir livro" });
  if (!ok) return;
  try { await API.excluirLivro(b.id); toast("Livro excluído.", "success"); await afterChange(); }
  catch (err) { toast(err.message, "error"); }
}

function openUserForm(u) {
  const edit = !!u;
  openForm({
    title: edit ? "Editar usuário" : "Novo usuário",
    subtitle: edit ? "A matrícula não pode ser alterada." : "Crie uma conta de leitor ou de funcionário.",
    fields: [
      { name: "nome", label: "Nome completo", required: true, full: true },
      { name: "matricula", label: "Matrícula", required: true, readonly: edit, placeholder: "Ex.: L-1004" },
      { name: "perfil", label: "Perfil", type: "select", disabled: edit, options: [{ value: "leitor", label: "Leitor" }, { value: "funcionario", label: "Funcionário" }] },
      { name: "turma", label: "Turma", placeholder: "Ex.: 3º A", help: "Opcional (para leitores)." },
      { name: "email", label: "E-mail de acesso", type: "email", help: "Leitor: opcional. Sem e-mail e senha, ele não entra no site." },
      { name: "senha", label: edit ? "Nova senha" : "Senha", type: "password", help: edit ? "Deixe em branco para manter a senha atual." : "Obrigatória para funcionários." },
    ],
    values: u ? { ...u } : { perfil: "leitor" },
    submitLabel: edit ? "Salvar alterações" : "Criar usuário",
    onSubmit: async v => {
      await API.salvarUsuario(v, u?.matricula);
      toast(edit ? "Usuário atualizado." : "Usuário criado.", "success");
      await afterChange();
    },
  });
}

async function deleteUser(u) {
  const ok = await confirmAction({ title: `Excluir ${u.nome}?`, text: `A conta ${u.matricula} será removida. Essa ação não pode ser desfeita.`, label: "Excluir usuário" });
  if (!ok) return;
  try { await API.excluirUsuario(u.matricula); toast("Usuário excluído.", "success"); await afterChange(); }
  catch (err) { toast(err.message, "error"); }
}

function openLoanForm() {
  const livros = state.books.filter(b => b.disponiveis > 0).sort((a, b) => a.titulo.localeCompare(b.titulo, "pt-BR"));
  const leitores = state.users.filter(u => u.perfil === "leitor");
  if (!livros.length) return toast("Não há livros disponíveis para emprestar.", "error");
  if (!leitores.length) return toast("Cadastre um leitor antes de registrar um empréstimo.", "error");
  openForm({
    title: "Novo empréstimo",
    subtitle: `Prazo de ${LOAN_DAYS} dias a partir de hoje.`,
    fields: [
      { name: "livroId", label: "Livro", type: "search", full: true, required: true, pick: "um livro", placeholder: "Digite o título ou o autor…",
        options: livros.map(b => ({ value: b.id, label: b.titulo, hint: `${b.autor || "Autor não informado"} · ${b.disponiveis} disp.`, search: `${b.titulo} ${b.autor} ${b.categoria}` })) },
      { name: "matricula", label: "Leitor", type: "search", full: true, required: true, pick: "um leitor", placeholder: "Digite o nome ou a matrícula…",
        options: leitores.map(u => ({ value: u.matricula, label: u.nome, hint: `${u.matricula}${u.turma ? ` · ${u.turma}` : ""}`, search: `${u.nome} ${u.matricula} ${u.turma || ""}` })) },
    ],
    submitLabel: "Registrar empréstimo",
    onSubmit: async v => {
      await API.emprestar(Number(v.livroId), v.matricula);
      toast("Empréstimo registrado.", "success");
      await afterChange();
    },
  });
}

/* Leituras passadas e correção de datas (funcionário) */
function openRecordForm(r) {
  const edit = !!r;
  if (edit === false && (!state.books.length || !state.users.some(u => u.perfil === "leitor"))) return toast("Cadastre ao menos um livro e um leitor primeiro.", "error");
  const hoje = todayStr();
  const livros = [...state.books].sort((a, b) => a.titulo.localeCompare(b.titulo, "pt-BR"));
  const leitores = state.users.filter(u => u.perfil === "leitor");
  const fields = edit ? [
    { name: "livroTitulo", label: "Livro", readonly: true, full: true },
    { name: "leitor", label: "Leitor", readonly: true, full: true },
  ] : [
    { name: "livroId", label: "Livro", type: "search", full: true, required: true, pick: "um livro", placeholder: "Digite o título ou o autor…",
      options: livros.map(b => ({ value: b.id, label: b.titulo, hint: b.autor || "Autor não informado", search: `${b.titulo} ${b.autor} ${b.categoria}` })) },
    { name: "matricula", label: "Leitor", type: "search", full: true, required: true, pick: "um leitor", placeholder: "Digite o nome ou a matrícula…",
      options: leitores.map(u => ({ value: u.matricula, label: u.nome, hint: `${u.matricula}${u.turma ? ` · ${u.turma}` : ""}`, search: `${u.nome} ${u.matricula} ${u.turma || ""}` })) },
  ];
  fields.push(
    { name: "dataEmprestimo", label: "Dia em que pegou o livro", type: "date", max: hoje, required: !edit ? false : true },
    { name: "dataDevolvido", label: "Dia em que devolveu", type: "date", max: hoje, help: edit ? "Deixe em branco se o livro ainda está com o leitor." : "Em branco = o livro ainda está com o leitor." },
  );
  if (edit) fields.push({ name: "dataPrevista", label: "Devolução prevista (prazo)", type: "date", full: true, required: true });
  else fields.push({ name: "ano", label: "Só lembra o ano?", type: "number", min: 1900, max: new Date().getFullYear(), placeholder: "Ex.: 2023", full: true,
    help: "Se não souber as datas, informe só o ano da leitura (será registrado como 1º de julho desse ano)." });
  openForm({
    title: edit ? (r.dataDevolvido ? "Editar leitura" : "Editar datas do empréstimo") : "Registrar leitura",
    subtitle: edit ? "Corrija o dia da retirada, o prazo e a devolução." : "Inclua um livro que o leitor já leu antes de usar o sistema.",
    fields,
    values: edit ? { livroTitulo: r.livroTitulo, leitor: `${r.leitorNome} (${r.matricula})`, dataEmprestimo: r.dataEmprestimo, dataDevolvido: r.dataDevolvido || "", dataPrevista: r.dataPrevista } : {},
    submitLabel: edit ? "Salvar alterações" : "Registrar leitura",
    onSubmit: async v => {
      const d = { dataEmprestimo: v.dataEmprestimo, dataDevolvido: v.dataDevolvido, dataPrevista: v.dataPrevista || "" };
      if (!edit) {
        d.livroId = Number(v.livroId); d.matricula = v.matricula;
        if (!d.dataEmprestimo) {
          if (!v.ano) throw new Error("Informe as datas ou, se não lembrar, só o ano.");
          d.dataEmprestimo = d.dataDevolvido = `${v.ano}-07-01`;
        } else if (!d.dataDevolvido && v.ano) throw new Error("Informe as datas OU só o ano, não os dois.");
      }
      if (d.dataDevolvido && d.dataDevolvido < d.dataEmprestimo) throw new Error("A devolução não pode ser antes da retirada.");
      await API.salvarRegistro(d, edit ? r.id : null);
      toast(edit ? "Registro atualizado." : "Leitura registrada.", "success");
      await afterChange();
    },
  });
}

async function deleteRecord(r) {
  if (!r) return;
  const ok = await confirmAction({ title: "Excluir este registro?", text: `${r.livroTitulo} · ${r.leitorNome}. Ele sai do histórico e deixa de contar nas recomendações.`, label: "Excluir registro" });
  if (!ok) return;
  try { await API.excluirRegistro(r.id); toast("Registro excluído.", "success"); await afterChange(); }
  catch (err) { toast(err.message, "error"); }
}

/* Recarrega os dados e mantém a janela do livro coerente */
async function afterChange(bookId) {
  await refresh();
  const dlg = $("#bookDialog");
  if (dlg.open) { if (bookId && getBook(bookId)) openBook(bookId); else dlg.close(); }
}

/* =========================================================
   PAINEL DE GESTÃO (funcionário)
   ========================================================= */
function setView(v) {
  const view = v === "admin" && isStaff() ? "admin" : "catalog";
  document.body.dataset.view = view;
  $("#viewLabel").textContent = view === "admin" ? "Catálogo" : "Gestão";
  if (view === "admin") renderAdmin();
  window.scrollTo(0, 0);
}
$("#viewToggle").addEventListener("click", () => setView(document.body.dataset.view === "admin" ? "catalog" : "admin"));
document.querySelectorAll(".nav a, .topbar .logo").forEach(a => a.addEventListener("click", () => {
  if (document.body.dataset.view === "admin") setView("catalog");
}));

function renderKpis() {
  const late = state.loans.filter(isLate).length;
  const tiles = [
    ["Títulos", state.books.length, ""],
    ["Exemplares", state.books.reduce((s, b) => s + (b.total || 0), 0), ""],
    ["Emprestados", state.loans.length, ""],
    ["Atrasados", late, late ? "warn" : ""],
    ["Usuários", state.users.length, ""],
  ];
  $("#kpis").innerHTML = tiles.map(([l, v, c]) => `<div class="kpi ${c}"><strong>${v}</strong><span>${l}</span></div>`).join("");
}

const tableHTML = (cols, rows, empty) =>
  `<table class="tbl"><thead><tr>${cols.map(c => `<th>${c}</th>`).join("")}</tr></thead><tbody>${rows.length ? rows.join("") : `<tr><td class="tbl-empty" colspan="${cols.length}">${empty}</td></tr>`}</tbody></table>`;

function renderAdmin() {
  if (!isStaff()) return;
  renderKpis();
  $("#adminTabs").querySelectorAll("button").forEach(b => {
    const on = b.dataset.tab === admin.tab;
    b.classList.toggle("active", on);
    b.setAttribute("aria-selected", String(on));
  });
  $("#adminNew").textContent = { livros: "Novo livro", usuarios: "Novo usuário", emprestimos: "Novo empréstimo", historico: "Registrar leitura" }[admin.tab];
  const q = norm(admin.q.trim());
  const has = text => !q || norm(text).includes(q);
  let html = "";

  if (admin.tab === "livros") {
    const rows = state.books.filter(b => has(`${b.titulo} ${b.autor} ${b.categoria} ${b.estante}`)).map(b => `<tr>
      <td><strong>${esc(b.titulo)}</strong><small>${esc(b.autor)} · ${esc(b.ano)}</small></td>
      <td>${esc(b.categoria)}</td>
      <td>${b.estante ? `Estante ${esc(b.estante)} · P${esc(b.prateleira)}` : "—"}</td>
      <td class="num"><span class="badge ${b.disponiveis > 0 ? "ok" : "no"}">${b.disponiveis}/${b.total}</span></td>
      <td class="acts"><button type="button" class="btn btn-ghost btn-sm" data-act="edit-book" data-id="${b.id}">Editar</button><button type="button" class="btn btn-danger btn-sm" data-act="del-book" data-id="${b.id}">Excluir</button></td>
    </tr>`);
    html = tableHTML(["Livro", "Categoria", "Local", "Disp./Total", ""], rows, "Nenhum livro encontrado.");
  } else if (admin.tab === "usuarios") {
    const rows = state.users.filter(u => has(`${u.nome} ${u.email} ${u.matricula} ${u.perfil}`)).map(u => {
      const self = u.matricula === state.user.matricula;
      return `<tr>
      <td><strong>${esc(u.nome)}</strong>${self ? `<small>Você</small>` : ""}</td>
      <td>${esc(u.matricula)}</td>
      <td>${u.email ? esc(u.email) : `<span class="muted">—</span>`}${u.acesso === false ? `<small>Sem login</small>` : ""}</td>
      <td><span class="role-chip ${u.perfil}">${roleLabel(u.perfil)}</span></td>
      <td class="acts">${u.perfil === "leitor" ? `<button type="button" class="btn btn-ghost btn-sm" data-act="reads" data-id="${esc(u.matricula)}">Leituras</button>` : ""}<button type="button" class="btn btn-ghost btn-sm" data-act="edit-user" data-id="${esc(u.matricula)}">Editar</button><button type="button" class="btn btn-danger btn-sm" data-act="del-user" data-id="${esc(u.matricula)}" ${self ? "disabled title=\"Você não pode excluir a própria conta\"" : ""}>Excluir</button></td>
    </tr>`; });
    html = tableHTML(["Nome", "Matrícula", "E-mail", "Perfil", ""], rows, "Nenhum usuário encontrado.");
  } else if (admin.tab === "historico") {
    const rows = state.records.filter(r => r.dataDevolvido)
      .filter(r => has(`${r.livroTitulo} ${r.leitorNome} ${r.matricula} ${r.dataEmprestimo.slice(0, 4)} ${r.dataDevolvido.slice(0, 4)}`)).map(r => `<tr>
      <td><strong>${esc(r.livroTitulo)}</strong></td>
      <td>${esc(r.leitorNome || "—")}<small>${esc(r.matricula)}</small></td>
      <td>${fmtDay(r.dataEmprestimo)}</td>
      <td>${fmtDay(r.dataDevolvido)}</td>
      <td class="acts"><button type="button" class="btn btn-ghost btn-sm" data-act="edit-record" data-id="${r.id}">Editar</button><button type="button" class="btn btn-danger btn-sm" data-act="del-record" data-id="${r.id}">Excluir</button></td>
    </tr>`);
    html = tableHTML(["Livro", "Leitor", "Retirada", "Devolvido", ""], rows, "Nenhuma leitura registrada. Use “Registrar leitura” para incluir livros que o leitor já leu.");
  } else {
    const rows = [...state.loans].sort((a, b) => new Date(a.dataDevolucao) - new Date(b.dataDevolucao))
      .filter(l => has(`${getBook(l.livroId)?.titulo || ""} ${l.leitorNome} ${l.matricula}`)).map(l => {
        const b = getBook(l.livroId), late = isLate(l);
        return `<tr>
      <td><strong>${esc(b?.titulo || "Livro removido")}</strong><small>${b ? esc(locText(b)) : ""}</small></td>
      <td>${esc(l.leitorNome || "—")}<small>${esc(l.matricula)}</small></td>
      <td>${fmtDateFull(l.dataEmprestimo)}</td>
      <td>${fmtDateFull(l.dataDevolucao)} <span class="status ${late ? "late" : "ok"}">${late ? "Atrasado" : "No prazo"}</span></td>
      <td class="acts"><button type="button" class="btn btn-ghost btn-sm" data-act="edit-loan" data-id="${l.livroId}" data-mat="${esc(l.matricula)}">Editar datas</button><button type="button" class="btn btn-ghost btn-sm" data-act="renew" data-id="${l.livroId}" data-mat="${esc(l.matricula)}">Renovar</button><button type="button" class="btn btn-ghost btn-sm" data-act="return" data-id="${l.livroId}" data-mat="${esc(l.matricula)}">Devolver</button></td>
    </tr>`; });
    html = tableHTML(["Livro", "Leitor", "Retirada", "Devolução", ""], rows, "Nenhum empréstimo ativo.");
  }
  $("#adminTable").innerHTML = html;
}

$("#adminTabs").addEventListener("click", e => {
  const b = e.target.closest("button[data-tab]"); if (!b) return;
  admin.tab = b.dataset.tab; admin.q = ""; $("#adminSearch").value = "";
  renderAdmin();
});
$("#adminSearch").addEventListener("input", e => { admin.q = e.target.value; renderAdmin(); });
$("#adminNew").addEventListener("click", () => {
  if (admin.tab === "livros") openBookForm(null);
  else if (admin.tab === "usuarios") openUserForm(null);
  else if (admin.tab === "historico") openRecordForm(null);
  else openLoanForm();
});
$("#adminTable").addEventListener("click", async e => {
  const btn = e.target.closest("[data-act]"); if (!btn || btn.disabled) return;
  const { act, id, mat } = btn.dataset;
  try {
    if (act === "edit-book") openBookForm(getBook(Number(id)));
    else if (act === "del-book") await deleteBook(getBook(Number(id)));
    else if (act === "edit-user") openUserForm(state.users.find(u => u.matricula === id));
    else if (act === "del-user") await deleteUser(state.users.find(u => u.matricula === id));
    else if (act === "reads") { admin.tab = "historico"; admin.q = id; $("#adminSearch").value = id; renderAdmin(); }
    else if (act === "edit-record") openRecordForm(state.records.find(r => r.id === Number(id)));
    else if (act === "del-record") await deleteRecord(state.records.find(r => r.id === Number(id)));
    else if (act === "edit-loan") openRecordForm(state.records.find(r => !r.dataDevolvido && r.livroId === Number(id) && r.matricula === mat));
    else if (act === "renew") { btn.disabled = true; await API.renovar(Number(id), mat); toast(`Prazo renovado por mais ${LOAN_DAYS} dias.`, "success"); await refresh(); }
    else if (act === "return") { btn.disabled = true; await API.devolver(Number(id), mat); toast("Devolução registrada.", "success"); await refresh(); }
  } catch (err) { toast(err.message, "error"); btn.disabled = false; }
});

/* =========================================================
   INTERAÇÕES DO CATÁLOGO
   ========================================================= */
function bindCards(root) {
  root.querySelectorAll(".book").forEach(card => {
    card.addEventListener("click", () => openBook(+card.dataset.id));
    card.addEventListener("keydown", e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); openBook(+card.dataset.id); } });
    card.addEventListener("mousemove", e => {
      const r = card.getBoundingClientRect(), x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
      card.style.setProperty("--mx", `${x * 100}%`); card.style.setProperty("--my", `${y * 100}%`);
      card.style.transform = `perspective(900px) rotateX(${(0.5 - y) * 10}deg) rotateY(${(x - 0.5) * 12}deg) translateY(-4px)`;
    });
    card.addEventListener("mouseleave", () => { card.style.transform = ""; });
  });
}

function staffToolsHTML(b) {
  return `<div class="staff-tools">
    <h4>Ferramentas do funcionário</h4>
    <div class="tool">
      <label for="dlgMatricula">Registrar empréstimo</label>
      <div class="inline">
        <input id="dlgMatricula" placeholder="Matrícula do leitor (ex.: L-1001)" autocomplete="off" />
        <button class="btn btn-primary" id="dlgLend" type="button" ${b.disponiveis < 1 ? "disabled" : ""}>Emprestar</button>
      </div>
    </div>
    <div class="tool">
      <label for="dlgEstante">Localização no acervo</label>
      <div class="inline">
        <input id="dlgEstante" maxlength="3" value="${esc(b.estante || "")}" placeholder="Estante" aria-label="Estante" />
        <input id="dlgPrat" maxlength="10" value="${esc(b.prateleira || "")}" placeholder="Prateleira" aria-label="Prateleira" />
        <button class="btn btn-ghost" id="dlgSaveLoc" type="button">Salvar</button>
      </div>
    </div>
    <div class="tool">
      <label for="dlgCapaFile">Capa do livro</label>
      <div class="inline">
        <input id="dlgCapaFile" type="file" accept="image/*" aria-label="Escolher imagem da capa" />
        ${b.capa ? `<button class="btn btn-ghost" id="dlgCapaDel" type="button">Remover</button>` : ""}
      </div>
      <small class="muted">A imagem é reduzida automaticamente. Sem capa, o sistema usa a capa gerada.</small>
    </div>
    <div class="inline">
      <button class="btn btn-ghost" id="dlgEdit" type="button">Editar todos os dados</button>
      <button class="btn btn-danger" id="dlgDelete" type="button">Excluir livro</button>
    </div>
  </div>`;
}

async function act(btn, label, fn, okMsg, id) {
  btn.disabled = true; btn.textContent = label;
  try { await fn(); if (okMsg) toast(okMsg, "success"); await refresh(); }
  catch (err) { toast(err.message, "error"); }
  openBook(id);
}

function openBook(id) {
  const b = getBook(id); if (!b) return;
  const staff = isStaff();
  const loaned = !staff && state.loans.some(l => l.livroId === id);
  const pct = b.total ? Math.round((b.disponiveis / b.total) * 100) : 0;
  const stamp = loaned ? { cls: "mine", txt: "Com você" } : b.disponiveis > 0 ? { cls: "ok", txt: "Disponível" } : { cls: "no", txt: "Emprestado" };
  const action = staff ? staffToolsHTML(b) : `
      <button class="btn btn-primary" id="dlgAction" type="button" ${!loaned && b.disponiveis < 1 ? "disabled" : ""}>
        ${loaned ? "Devolver livro" : b.disponiveis < 1 ? "Indisponível no momento" : `Emprestar por ${LOAN_DAYS} dias`}
      </button>`;
  $("#dialogBody").innerHTML = `
    <button class="icon-btn dialog-close" id="dlgClose" aria-label="Fechar" type="button">✕</button>
    ${coverHTML(b)}
    <div class="dlg-main">
      <h2>${esc(b.titulo)}</h2>
      <p class="author">${esc(b.autor)}</p>
      <div class="meta"><span>${esc(b.categoria)}</span>${b.ano ? `<span>${esc(b.ano)}</span>` : ""}${b.paginas > 0 ? `<span>${esc(b.paginas)} páginas</span>` : ""}</div>
      <p class="synopsis">${esc(b.sinopse)}</p>
      <div class="stamp-row"><span class="stamp ${stamp.cls}">${stamp.txt}</span><small class="muted">${b.disponiveis} de ${b.total} exemplares disponíveis</small></div>
      ${locatorHTML(b)}
      <div class="avail-bar"><i style="width:0"></i></div>
      ${action}
    </div>`;
  const dlg = $("#bookDialog");
  if (!dlg.open) dlg.showModal();
  requestAnimationFrame(() => { $(".avail-bar i", dlg).style.width = pct + "%"; });
  $("#dlgClose").onclick = () => dlg.close();
  const holo = $(".holo", dlg), cab = $(".holo-cab", dlg);
  if (holo && cab) {
    holo.addEventListener("pointermove", e => {
      const r = holo.getBoundingClientRect();
      cab.style.setProperty("--ry", `${((e.clientX - r.left) / r.width - 0.5) * 36}deg`);
      cab.style.setProperty("--rx", `${(0.5 - (e.clientY - r.top) / r.height) * 24}deg`);
    });
    holo.addEventListener("pointerleave", () => { cab.style.removeProperty("--ry"); cab.style.removeProperty("--rx"); });
  }

  if (staff) {
    $("#dlgLend").onclick = e => {
      const m = $("#dlgMatricula").value.trim();
      if (!m) return toast("Informe a matrícula do leitor.", "error");
      act(e.currentTarget, "Registrando…", () => API.emprestar(id, m), `“${b.titulo}” emprestado para ${m}.`, id);
    };
    $("#dlgSaveLoc").onclick = e => {
      const estante = $("#dlgEstante").value.trim().toUpperCase();
      const prateleira = $("#dlgPrat").value.trim();
      if (!estante || !prateleira) return toast("Informe a estante e a prateleira.", "error");
      act(e.currentTarget, "Salvando…", () => API.atualizarLocalizacao(id, { estante, prateleira }), "Localização atualizada.", id);
    };
    $("#dlgCapaFile").onchange = async e => {
      const f = e.target.files[0]; if (!f) return;
      e.target.disabled = true;
      try { const img = await prepararCapa(f); await API.salvarCapa(id, img); toast("Capa atualizada.", "success"); await refresh(); }
      catch (err) { toast(err.message, "error"); }
      openBook(id);
    };
    const capaDel = $("#dlgCapaDel");
    if (capaDel) capaDel.onclick = e => act(e.currentTarget, "Removendo…", () => API.removerCapa(id), "Capa removida.", id);
    $("#dlgEdit").onclick = () => openBookForm(getBook(id));
    $("#dlgDelete").onclick = () => deleteBook(getBook(id));
  } else {
    $("#dlgAction").onclick = e => {
      if (loaned) act(e.currentTarget, "Processando…", () => API.devolver(id, state.user.matricula), `“${b.titulo}” devolvido. Obrigado!`, id);
      else act(e.currentTarget, "Processando…", () => API.emprestar(id), `“${b.titulo}” emprestado. Boa leitura!`, id);
    };
  }
}
document.querySelectorAll("dialog.dialog").forEach(d =>
  d.addEventListener("click", e => { if (e.target === d) d.close(); }));

function toggleDrawer(open) {
  const d = $("#drawer"), s = $("#scrim");
  if (open) { s.hidden = false; requestAnimationFrame(() => s.classList.add("show")); }
  else { s.classList.remove("show"); setTimeout(() => { if (!d.classList.contains("open")) s.hidden = true; }, 300); }
  d.classList.toggle("open", open); d.setAttribute("aria-hidden", String(!open));
}

/* ---------- Dados ---------- */
async function refresh() {
  const staff = isStaff();
  const [books, loans, extra, records] = await Promise.all([
    API.listarLivros(),
    API.listarEmprestimos(),
    staff ? API.listarUsuarios() : API.listarHistorico(),
    staff ? API.listarRegistros() : Promise.resolve([]),
  ]);
  state.books = books; state.loans = loans; state.records = records;
  if (staff) state.users = extra; else state.history = extra;
  renderChips(); renderShelfFilter(); renderCatalog(); renderFeatured(); renderStats(); renderLoans();
  if (staff) renderAdmin(); else renderRecs();
}

/* ---------- Eventos ---------- */
/* ---------- Busca em painel (resultados ao vivo) ---------- */
const cmd = { el: $("#cmdList"), input: $("#searchInput"), hi: 0, items: [] };
function cmdMatches() {
  const q = norm(state.query.trim());
  const list = state.books.filter(b => !q || norm(`${b.titulo} ${b.autor} ${b.categoria} estante ${b.estante} prateleira ${b.prateleira}`).includes(q));
  const rank = b => (q && norm(b.titulo).startsWith(q) ? 0 : 1) + (!q && b.destaque ? -1 : 0);
  return list.sort((x, y) => rank(x) - rank(y) || String(x.titulo).localeCompare(String(y.titulo), "pt-BR")).slice(0, 6);
}
function cmdRender() {
  cmd.items = cmdMatches();
  cmd.hi = Math.max(0, Math.min(cmd.hi, cmd.items.length - 1));
  cmd.el.innerHTML = cmd.items.length ? cmd.items.map((b, i) => {
    const ok = b.disponiveis > 0;
    return `<button type="button" class="cmd-opt" role="option" id="cmdopt${i}" aria-selected="${i === cmd.hi}" data-id="${b.id}">
      <span class="cmd-spine" style="--h:${hueOf(b.titulo)}"></span>
      <span class="cmd-txt"><span class="cmd-t">${esc(b.titulo)}</span><span class="cmd-m">${esc(b.autor)} · ${esc(b.categoria)}</span></span>
      <span class="cmd-loc"><span class="cmd-av ${ok ? "ok" : "no"}" title="${ok ? "Disponível" : "Indisponível"}"></span>${esc(b.estante ? `${b.estante} · ${b.prateleira}` : "—")}</span>
    </button>`;
  }).join("") : `<div class="cmd-none">Nenhum livro encontrado. Tente outro título, autor ou estante.</div>`;
  cmd.el.hidden = false; cmd.input.setAttribute("aria-expanded", "true");
  cmd.input.setAttribute("aria-activedescendant", cmd.items.length ? `cmdopt${cmd.hi}` : "");
}
function cmdClose() { cmd.el.hidden = true; cmd.input.setAttribute("aria-expanded", "false"); cmd.input.removeAttribute("aria-activedescendant"); }
function cmdPick(id) { cmdClose(); cmd.input.blur(); openBook(id); }
$("#searchForm").addEventListener("submit", e => {
  e.preventDefault();
  if (state.query.trim() && cmd.items[cmd.hi] && !cmd.el.hidden) return cmdPick(cmd.items[cmd.hi].id);
  cmdClose(); $("#catalogo").scrollIntoView({ behavior: "smooth" });
});
cmd.input.addEventListener("focus", () => { cmd.hi = 0; cmdRender(); });
cmd.input.addEventListener("input", e => { state.query = e.target.value; cmd.hi = 0; renderCatalog(); cmdRender(); });
cmd.input.addEventListener("keydown", e => {
  if (e.key === "Escape") { if (!cmd.el.hidden) { e.preventDefault(); cmdClose(); } return; }
  if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
  e.preventDefault();
  if (cmd.el.hidden) { cmdRender(); return; }
  const n = cmd.items.length; if (!n) return;
  cmd.hi = (cmd.hi + (e.key === "ArrowDown" ? 1 : -1) + n) % n; cmdRender();
});
cmd.el.addEventListener("mousedown", e => { const o = e.target.closest(".cmd-opt"); if (o) { e.preventDefault(); cmdPick(+o.dataset.id); } });
document.addEventListener("click", e => { if (!$("#searchForm").contains(e.target)) cmdClose(); });
$("#chips").addEventListener("click", e => {
  const c = e.target.closest(".chip"); if (!c) return;
  state.category = c.dataset.cat; renderChips(); renderCatalog();
});
$("#onlyAvailable").addEventListener("change", e => { state.onlyAvailable = e.target.checked; renderCatalog(); });
$("#onlyBlack").addEventListener("change", e => { state.onlyBlack = e.target.checked; renderCatalog(); });
$("#shelfFilter").addEventListener("change", e => { state.shelf = e.target.value; renderCatalog(); });
$("#sortBy").addEventListener("change", e => { state.sort = e.target.value; renderCatalog(); });
$("#openLoans").addEventListener("click", () => toggleDrawer(true));
$("#closeLoans").addEventListener("click", () => toggleDrawer(false));
$("#scrim").addEventListener("click", () => toggleDrawer(false));
$("#loanList").addEventListener("click", async e => {
  const btn = e.target.closest("[data-return]"); if (!btn) return;
  btn.disabled = true;
  try { await API.devolver(+btn.dataset.return, btn.dataset.mat); toast("Livro devolvido.", "success"); await refresh(); }
  catch (err) { toast(err.message, "error"); btn.disabled = false; }
});
document.addEventListener("keydown", e => {
  if (document.body.dataset.auth !== "in" || document.body.dataset.view !== "catalog") return;
  if (e.key === "/" && !/input|textarea|select/i.test(document.activeElement.tagName)) { e.preventDefault(); $("#searchInput").focus(); }
  if (e.key === "Escape") toggleDrawer(false);
});

/* ---------- Scroll reveal ---------- */
const io = new IntersectionObserver(entries => entries.forEach(en => { if (en.isIntersecting) { en.target.classList.add("in"); io.unobserve(en.target); } }), { threshold: 0.12 });
document.querySelectorAll(".reveal").forEach(el => io.observe(el));

/* ---------- Fundo animado (rede de partículas) ---------- */
(function background() {
  const cv = $("#bg"), ctx = cv.getContext("2d");
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  let pts = [], mouse = { x: -999, y: -999 };
  const resize = () => {
    const dpr = Math.min(devicePixelRatio || 1, 2);
    cv.width = innerWidth * dpr; cv.height = innerHeight * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const n = Math.min(90, Math.floor(innerWidth / 16));
    pts = Array.from({ length: n }, () => ({ x: Math.random() * innerWidth, y: Math.random() * innerHeight, vx: (Math.random() - .5) * .35, vy: (Math.random() - .5) * .35, r: Math.random() * 1.6 + .4 }));
  };
  addEventListener("resize", resize); resize();
  addEventListener("mousemove", e => { mouse.x = e.clientX; mouse.y = e.clientY; });
  (function loop() {
    ctx.clearRect(0, 0, innerWidth, innerHeight);
    for (const p of pts) {
      p.x += p.vx; p.y += p.vy;
      if (p.x < 0 || p.x > innerWidth) p.vx *= -1;
      if (p.y < 0 || p.y > innerHeight) p.vy *= -1;
      const dm = Math.hypot(p.x - mouse.x, p.y - mouse.y);
      if (dm < 140) { p.x += (p.x - mouse.x) * .01; p.y += (p.y - mouse.y) * .01; }
      ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 7); ctx.fillStyle = "rgba(120,200,255,.75)"; ctx.fill();
    }
    for (let i = 0; i < pts.length; i++) for (let j = i + 1; j < pts.length; j++) {
      const d = Math.hypot(pts[i].x - pts[j].x, pts[i].y - pts[j].y);
      if (d < 120) { ctx.strokeStyle = `rgba(139,92,255,${(1 - d / 120) * .35})`; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(pts[i].x, pts[i].y); ctx.lineTo(pts[j].x, pts[j].y); ctx.stroke(); }
    }
    requestAnimationFrame(loop);
  })();
})();

/* ---------- Início ---------- */
$("#year").textContent = new Date().getFullYear();
setRole("leitor");
const saved = Session.get();
if (saved?.usuario) enterApp(saved.usuario);
else document.body.dataset.auth = "out";
