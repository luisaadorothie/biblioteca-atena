const { httpError } = require('./httpError');

const bad = (msg) => httpError(400, msg);

function texto(valor, campo, { max = 255, obrigatorio = true } = {}) {
  const v = valor === undefined || valor === null ? '' : String(valor).trim();
  if (!v) {
    if (obrigatorio) throw bad(`Preencha o campo ${campo}.`);
    return '';
  }
  if (v.length > max) throw bad(`O campo ${campo} aceita no máximo ${max} caracteres.`);
  return v;
}

function inteiro(valor, campo, { min = 0, max = 1000000, obrigatorio = true } = {}) {
  if (valor === undefined || valor === null || valor === '') {
    if (obrigatorio) throw bad(`Preencha o campo ${campo}.`);
    return null;
  }
  const n = Number(valor);
  if (!Number.isInteger(n) || n < min || n > max) {
    throw bad(`O campo ${campo} deve ser um número inteiro entre ${min} e ${max}.`);
  }
  return n;
}

function matricula(valor) {
  const v = texto(valor, 'matrícula', { max: 50 });
  if (!/^[\p{L}\p{N}._\/-]+$/u.test(v)) {
    throw bad('A matrícula só pode ter letras, números e . _ / -');
  }
  return v;
}

function email(valor, { obrigatorio = true } = {}) {
  const v = texto(valor, 'e-mail', { max: 150, obrigatorio }).toLowerCase();
  if (v && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) throw bad('E-mail inválido.');
  return v;
}

function senha(valor, { obrigatorio = true } = {}) {
  const v = valor === undefined || valor === null ? '' : String(valor);
  if (!v) {
    if (obrigatorio) throw bad('Informe a senha.');
    return '';
  }
  if (v.length < 4) throw bad('A senha precisa ter pelo menos 4 caracteres.');
  if (v.length > 72) throw bad('A senha aceita no máximo 72 caracteres.');
  return v;
}

// "Autor A, Autor B" -> ['Autor A', 'Autor B'] (sem repetidos)
function autores(valor) {
  const lista = String(valor ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  if (!lista.length) throw bad('Informe pelo menos um autor.');
  const unicos = [];
  for (const a of lista) {
    if (a.length > 150) throw bad('Cada nome de autor aceita no máximo 150 caracteres.');
    if (!unicos.some((u) => u.toLowerCase() === a.toLowerCase())) unicos.push(a);
  }
  return unicos;
}

// 'AAAA-MM-DD' de verdade (rejeita 31/02 etc.)
function data(valor, campo, { obrigatorio = true } = {}) {
  const v = valor === undefined || valor === null ? '' : String(valor).trim();
  if (!v) {
    if (obrigatorio) throw bad(`Informe a data: ${campo}.`);
    return null;
  }
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v);
  const d = m && new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  if (!m || d.getUTCFullYear() !== +m[1] || d.getUTCMonth() !== +m[2] - 1 || d.getUTCDate() !== +m[3]
    || +m[1] < 1900 || +m[1] > 2100) {
    throw bad(`Data inválida: ${campo}.`);
  }
  return v;
}

module.exports = { data, texto, inteiro, matricula, email, senha, autores };
