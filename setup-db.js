// npm run db:setup
// 1) cria o banco (se não existir)  2) cria as tabelas que faltam  3) aplica os ajustes (migrate)
const mysql = require('mysql2/promise');
const config = require('../src/config');
const { query, fechar, opcoesSsl } = require('../src/db');
const baseSchema = require('../database/base-schema');
const { migrar } = require('./migrate');

(async () => {
  try {
    const nome = config.db.database;
    if (!/^[\p{L}\p{N}_$]+$/u.test(nome)) throw new Error(`Nome de banco inválido: ${nome}`);

    const admin = await mysql.createConnection({
      host: config.db.host, port: config.db.port, user: config.db.user,
      password: config.db.password, charset: 'utf8mb4', ssl: opcoesSsl(),
    });
    try {
      await admin.query(`CREATE DATABASE IF NOT EXISTS \`${nome}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`);
    } catch (e) {
      console.log(`(não foi possível criar o banco, usando o que já existe: ${e.message})`);
    }
    await admin.end();
    console.log(`Banco "${nome}" pronto.`);

    for (const sql of baseSchema) await query(sql);
    console.log('Tabelas conferidas.');

    console.log('Ajustando o banco...');
    await migrar();
    console.log('Pronto.');
  } catch (e) {
    console.error('Erro:', e.message);
    process.exitCode = 1;
  } finally {
    await fechar();
  }
})();
