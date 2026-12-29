// Testes da validação da capa (não precisam de banco: o pool do MySQL só conecta na primeira consulta).
const test = require('node:test');
const assert = require('node:assert');
const { decodificarCapa } = require('../src/services/livros.service');

const jpeg = (n, cabecalho = [0xff, 0xd8, 0xff, 0xe0]) =>
  'data:image/jpeg;base64,' + Buffer.concat([Buffer.from(cabecalho), Buffer.alloc(n)]).toString('base64');

test('aceita um JPEG de tamanho normal', () => {
  const buf = decodificarCapa(jpeg(5000));
  assert.ok(Buffer.isBuffer(buf));
  assert.strictEqual(buf[0], 0xff);
});

test('recusa quando não é data URL de JPEG', () => {
  assert.throws(() => decodificarCapa('data:image/png;base64,AAAA'), /JPEG/);
  assert.throws(() => decodificarCapa('http://exemplo.com/capa.jpg'), /JPEG/);
  assert.throws(() => decodificarCapa(undefined), /JPEG/);
});

test('recusa arquivo que diz ser JPEG mas não é', () => {
  assert.throws(() => decodificarCapa(jpeg(5000, [0x89, 0x50, 0x4e, 0x47])), /JPEG válida/);
});

test('recusa imagem grande demais (mais de 300 KB)', () => {
  assert.throws(() => decodificarCapa(jpeg(301 * 1024)), /grande demais/);
});

test('recusa imagem minúscula ou vazia', () => {
  assert.throws(() => decodificarCapa(jpeg(10)), /inválida/);
});
