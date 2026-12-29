require('dotenv').config();

const env = process.env;

const config = {
  port: Number(env.PORT) || 3000,
  nodeEnv: env.NODE_ENV || 'development',
  jwtSecret: env.JWT_SECRET || '',
  jwtExpiresIn: env.JWT_EXPIRES_IN || '8h',
  loanDays: Number(env.LOAN_DAYS) || 14,
  fuso: env.FUSO || '-03:00',
  db: {
    host: env.DB_HOST || 'localhost',
    port: Number(env.DB_PORT) || 3306,
    user: env.DB_USER || 'root',
    password: env.DB_PASSWORD || '',
    database: env.DB_NAME || 'biblíoteca',
    ssl: /^(1|true|sim)$/i.test(env.DB_SSL || ''),
    sslCa: (env.DB_SSL_CA || '').replace(/\\n/g, '\n'),
  },
  cadastroAberto: !/^(0|false|nao|não)$/i.test(process.env.CADASTRO_ABERTO || ''),
  trustProxy: Number(env.TRUST_PROXY) || 0,
};

config.isProd = config.nodeEnv === 'production';

// Chamado só pelo servidor (os scripts de banco não precisam do segredo).
config.validar = function validar() {
  if (!config.jwtSecret || config.jwtSecret.length < 32) {
    throw new Error('Defina JWT_SECRET no arquivo .env (mínimo 32 caracteres).');
  }
  if (!/^[+-]\d{2}:\d{2}$/.test(config.fuso)) {
    throw new Error('FUSO inválido no .env. Use o formato -03:00.');
  }
};

module.exports = config;
