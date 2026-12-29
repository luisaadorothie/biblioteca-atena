const config = require('../config');

// '-03:00' -> -180 (minutos)
function offsetMin() {
  const m = /^([+-])(\d{2}):(\d{2})$/.exec(config.fuso);
  if (!m) return 0;
  return (m[1] === '-' ? -1 : 1) * (Number(m[2]) * 60 + Number(m[3]));
}

// Data de hoje no fuso configurado, como 'AAAA-MM-DD'.
function hoje() {
  return new Date(Date.now() + offsetMin() * 60000).toISOString().slice(0, 10);
}

// Soma dias a uma data 'AAAA-MM-DD' (sem depender do fuso da máquina).
function somarDias(data, dias) {
  const [a, m, d] = data.split('-').map(Number);
  return new Date(Date.UTC(a, m - 1, d + dias)).toISOString().slice(0, 10);
}

const maior = (a, b) => (a >= b ? a : b); // datas ISO comparam como texto

// O banco guarda só a data. Ao enviar para o front, fixamos um horário dentro do
// dia (meio-dia / fim do dia) no fuso configurado para que ele nunca mostre o dia errado.
const inicioDoDia = (data) => (data ? `${data}T12:00:00${config.fuso}` : null);
const fimDoDia = (data) => (data ? `${data}T23:59:59${config.fuso}` : null);

module.exports = { hoje, somarDias, maior, inicioDoDia, fimDoDia };
