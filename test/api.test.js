// npm test — roda contra um MySQL DEDICADO a testes (DB_NAME_TEST no .env).
// O banco precisa ter "test" no nome: o teste APAGA os dados dele.
require('dotenv').config();
const test = require('node:test');
const assert = require('node:assert/strict');
const mysql = require('mysql2/promise');

const NOME = process.env.DB_NAME_TEST;
const SKIP = !NOME ? 'defina DB_NAME_TEST no .env para rodar os testes' : !/test/i.test(NOME) ? 'DB_NAME_TEST precisa conter "test"' : false;

test('API da biblioteca (MySQL)', { skip: SKIP }, async (t) => {
  process.env.DB_NAME = NOME;
  process.env.JWT_SECRET = process.env.JWT_SECRET || 'x'.repeat(40);
  const config = require('../src/config');
  const { query, fechar } = require('../src/db');
  const baseSchema = require('../database/base-schema');
  const { migrar } = require('../scripts/migrate');
  const bcrypt = require('bcryptjs');
  const createApp = require('../src/createApp');

  const admin = await mysql.createConnection({
    host: config.db.host, port: config.db.port, user: config.db.user, password: config.db.password,
  });
  await admin.query(`CREATE DATABASE IF NOT EXISTS \`${NOME}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`);
  await admin.end();
  for (const sql of baseSchema) await query(sql);
  await migrar(() => {});
  for (const tb of ['emprestimos', 'exemplares', 'edicoes', 'autor_obra', 'obras', 'autores', 'generos', 'leitores', 'funcionarios']) {
    await query(`DELETE FROM ${tb}`);
  }
  await query('INSERT INTO funcionarios (matricula, nome, email, senha_hash) VALUES (?,?,?,?)',
    ['F-1', 'Func', 'func@t.com', await bcrypt.hash('admin', 4)]);
  await query('INSERT INTO leitores (codigo_leitor, nome, email, senha_hash) VALUES (?,?,?,?)',
    ['L-1', 'Ana', 'ana@t.com', await bcrypt.hash('1234', 4)]);
  await query('INSERT INTO leitores (codigo_leitor, nome) VALUES (?,?)', ['L-2', 'Sem Acesso']);

  const server = createApp().listen(0);
  const base = `http://127.0.0.1:${server.address().port}/api`;
  t.after(async () => { server.close(); await fechar(); });

  const api = async (method, url, body, token) => {
    const r = await fetch(base + url, {
      method,
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
    return { status: r.status, data: await r.json().catch(() => null) };
  };
  const entrar = async (perfil, usuario, senha) => (await api('POST', '/auth/login', { perfil, usuario, senha })).data?.token;

  const func = await entrar('funcionario', 'func@t.com', 'admin');
  const leitor = await entrar('leitor', 'ana@t.com', '1234');
  assert.ok(func && leitor, 'logins funcionam');

  await t.test('login errado e leitor sem acesso', async () => {
    assert.equal((await api('POST', '/auth/login', { perfil: 'leitor', usuario: 'ana@t.com', senha: 'x' })).status, 401);
    assert.equal((await api('POST', '/auth/login', { perfil: 'leitor', usuario: 'L-2', senha: '1234' })).status, 401);
    assert.equal((await api('GET', '/livros')).status, 401);
  });

  let id;
  await t.test('funcionário cria livro; leitor não', async () => {
    const corpo = { titulo: 'Quarto de Despejo', autor: 'Carolina Maria de Jesus', categoria: 'Biografia', ano: 1960,
      paginas: 200, total: 2, estante: 'B', prateleira: '2A', sinopse: 'Diário.', destaque: false, autoriaNegra: true };
    assert.equal((await api('POST', '/livros', corpo, leitor)).status, 403);
    const r = await api('POST', '/livros', corpo, func);
    assert.equal(r.status, 201);
    id = r.data.id;
    assert.equal(r.data.total, 2);
    assert.equal(r.data.disponiveis, 2);
    assert.equal(r.data.autoriaNegra, true);
    assert.equal(r.data.prateleira, '2A');
    assert.equal(r.data.categoria, 'Biografia');
  });

  await t.test('empréstimo, limite e devolução', async () => {
    assert.equal((await api('POST', `/livros/${id}/emprestar`, {}, leitor)).status, 200);
    assert.equal((await api('POST', `/livros/${id}/emprestar`, {}, leitor)).status, 409); // já está com ele
    assert.equal((await api('POST', `/livros/${id}/emprestar`, { matricula: 'L-2' }, func)).status, 200);
    assert.equal((await api('POST', `/livros/${id}/emprestar`, { matricula: 'L-1' }, func)).status, 409);
    const l = (await api('GET', '/livros', null, leitor)).data.find((x) => x.id === id);
    assert.equal(l.disponiveis, 0);
    const ativos = (await api('GET', '/emprestimos', null, leitor)).data;
    assert.equal(ativos.length, 1); // leitor só vê os dele
    assert.equal((await api('GET', '/emprestimos', null, func)).data.length, 2);
    assert.equal((await api('POST', `/livros/${id}/renovar`, { matricula: 'L-1' }, leitor)).status, 403);
    assert.equal((await api('POST', `/livros/${id}/renovar`, { matricula: 'L-1' }, func)).status, 200);
    assert.equal((await api('POST', `/livros/${id}/devolver`, {}, leitor)).status, 200);
    assert.equal((await api('GET', '/historico', null, leitor)).data.length, 1);
    assert.equal((await api('POST', `/livros/${id}/devolver`, {}, leitor)).status, 404);
  });

  await t.test('editar: localização, total e exclusão protegida', async () => {
    const corpo = { titulo: 'Quarto de Despejo', autor: 'Carolina Maria de Jesus', categoria: 'Biografia', ano: 1960,
      paginas: 200, total: 3, estante: 'C', prateleira: '1', sinopse: '', destaque: true };
    const r = await api('PUT', `/livros/${id}`, corpo, func);
    assert.equal(r.status, 200);
    assert.equal(r.data.total, 3);
    assert.equal(r.data.estante, 'C');
    assert.equal(r.data.prateleira, 1);
    assert.equal((await api('PATCH', `/livros/${id}/localizacao`, { estante: 'D', prateleira: '9' }, func)).data.estante, 'D');
    // dois exemplares têm histórico: não dá para ficar com 0
    assert.equal((await api('PUT', `/livros/${id}`, { ...corpo, total: 0 }, func)).status, 409);
    assert.equal((await api('DELETE', `/livros/${id}`, null, func)).status, 409);
  });

  await t.test('cadastro pelo próprio leitor', async () => {
    const base = { nome: 'Maria Silva', email: 'maria@t.com', senha: 'segredo1', turma: '2º A' };
    const novo = await api('POST', '/auth/registro', base);
    assert.equal(novo.status, 201);
    assert.match(novo.data.usuario.matricula, /^L-\d{4}/);
    assert.equal((await api('GET', '/livros', null, novo.data.token)).status, 200);
    assert.equal((await api('POST', '/auth/registro', base)).status, 409); // e-mail repetido
    assert.equal((await api('POST', '/auth/registro', { ...base, email: 'x@t.com', senha: '123' })).status, 400);
    // assumir cadastro existente: L-2 "Sem Acesso"
    const errado = await api('POST', '/auth/registro', { nome: 'Outra Pessoa', email: 'o@t.com', senha: 'segredo1', matricula: 'L-2' });
    assert.equal(errado.status, 403);
    const ok = await api('POST', '/auth/registro', { nome: 'sem  acesso', email: 'sa@t.com', senha: 'segredo1', matricula: 'L-2' });
    assert.equal(ok.status, 201);
    assert.equal(ok.data.usuario.matricula, 'L-2');
    assert.equal((await api('POST', '/auth/registro', { nome: 'Sem Acesso', email: 'sb@t.com', senha: 'segredo1', matricula: 'L-2' })).status, 409); // já tem login
    assert.equal((await api('POST', '/auth/registro', { nome: 'Fulano', email: 'f@t.com', senha: 'segredo1', matricula: 'L-999' })).status, 400);
    assert.equal((await api('POST', '/auth/registro', { nome: 'Fulano de Tal', email: 'f@t.com', senha: 'segredo1', matricula: 'L-999' })).status, 404);
  });

  await t.test('registros: leitura passada, corrigir datas, excluir', async () => {
    const lista0 = (await api('GET', '/emprestimos/registros', null, func)).data;
    assert.ok(Array.isArray(lista0));
    assert.equal((await api('GET', '/emprestimos/registros', null, leitor)).status, 403);
    // leitura de anos atrás (só funcionário)
    const passada = { livroId: id, matricula: 'L-1', dataEmprestimo: '2022-03-10', dataDevolvido: '2022-03-24' };
    assert.equal((await api('POST', '/emprestimos', passada, leitor)).status, 403);
    const r = await api('POST', '/emprestimos', passada, func);
    assert.equal(r.status, 201);
    assert.equal(r.data.dataDevolvido, '2022-03-24');
    // validações
    assert.equal((await api('POST', '/emprestimos', { ...passada, dataDevolvido: '2022-03-01' }, func)).status, 400);
    assert.equal((await api('POST', '/emprestimos', { ...passada, dataEmprestimo: '2022-02-31' }, func)).status, 400);
    assert.equal((await api('POST', '/emprestimos', { ...passada, dataEmprestimo: '2999-01-01', dataDevolvido: '' }, func)).status, 400);
    // corrigir datas
    const ed = await api('PUT', `/emprestimos/${r.data.id}`, { dataEmprestimo: '2022-03-12', dataPrevista: '2022-03-26', dataDevolvido: '2022-03-25' }, func);
    assert.equal(ed.status, 200);
    assert.equal(ed.data.dataEmprestimo, '2022-03-12');
    assert.equal(ed.data.dataDevolvido, '2022-03-25');
    // a leitura aparece no histórico do leitor
    assert.ok((await api('GET', '/historico', null, leitor)).data.some((h) => h.livroId === id));
    assert.equal((await api('DELETE', `/emprestimos/${r.data.id}`, null, func)).status, 200);
    assert.equal((await api('DELETE', `/emprestimos/${r.data.id}`, null, func)).status, 404);
  });

  await t.test('usuários', async () => {
    assert.equal((await api('GET', '/usuarios', null, leitor)).status, 403);
    const novo = { perfil: 'leitor', matricula: 'L-9', nome: 'Novo', turma: '1º A' };
    const r = await api('POST', '/usuarios', novo, func);
    assert.equal(r.status, 201);
    assert.equal(r.data.acesso, false);
    assert.equal((await api('POST', '/usuarios', novo, func)).status, 409);
    assert.equal((await api('POST', '/usuarios', { ...novo, matricula: 'L-8', email: 'a@b.com' }, func)).status, 400);
    assert.equal((await api('PUT', '/usuarios/L-9', { perfil: 'funcionario', nome: 'X' }, func)).status, 400);
    const ed = await api('PUT', '/usuarios/L-9', { nome: 'Novo', email: 'novo@t.com', senha: 'abcd' }, func);
    assert.equal(ed.data.acesso, true);
    assert.ok(await entrar('leitor', 'novo@t.com', 'abcd'));
    assert.equal((await api('DELETE', '/usuarios/F-1', null, func)).status, 400); // a si mesmo
    assert.equal((await api('DELETE', '/usuarios/L-1', null, func)).status, 409); // tem histórico
    assert.equal((await api('DELETE', '/usuarios/L-9', null, func)).status, 200);
  });
});
