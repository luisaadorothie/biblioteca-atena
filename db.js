const mysql = require('mysql2/promise');
const config = require('./config');

// Banco na nuvem (Aiven etc.) exige conexão segura: DB_SSL=true.
// Com DB_SSL_CA (certificado da Aiven) o certificado é conferido; sem ele, só criptografa.
function opcoesSsl() {
  if (!config.db.ssl) return undefined;
  return config.db.sslCa
    ? { ca: config.db.sslCa, minVersion: 'TLSv1.2' }
    : { rejectUnauthorized: false, minVersion: 'TLSv1.2' };
}

let pool = null;

function getPool() {
  if (!pool) {
    pool = mysql.createPool({
      host: config.db.host,
      port: config.db.port,
      user: config.db.user,
      password: config.db.password,
      database: config.db.database,
      charset: 'utf8mb4',
      ssl: opcoesSsl(),
      dateStrings: true, // colunas DATE voltam como 'AAAA-MM-DD' (sem surpresas de fuso)
      waitForConnections: true,
      connectionLimit: 10,
      namedPlaceholders: false,
    });
  }
  return pool;
}

// Executa um SQL. Devolve as linhas (SELECT) ou o ResultSetHeader (INSERT/UPDATE/DELETE).
// Usa .query (e não .execute) para aceitar LIMIT ? e listas em IN (?).
async function query(sql, params = [], conn = null) {
  const [res] = await (conn || getPool()).query(sql, params);
  return res;
}

async function transaction(fn) {
  const conn = await getPool().getConnection();
  try {
    await conn.beginTransaction();
    const out = await fn(conn);
    await conn.commit();
    return out;
  } catch (err) {
    try { await conn.rollback(); } catch { /* conexão já caiu */ }
    throw err;
  } finally {
    conn.release();
  }
}

async function fechar() {
  if (pool) {
    await pool.end();
    pool = null;
  }
}

module.exports = { opcoesSsl, getPool, query, transaction, fechar };
