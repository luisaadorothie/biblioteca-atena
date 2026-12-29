const config = require('./config');
const { query, fechar } = require('./db');

async function main() {
  config.validar();
  const createApp = require('./createApp');

  try {
    await query('SELECT 1');
  } catch (e) {
    console.error(`Não foi possível conectar ao banco "${config.db.database}": ${e.message}`);
    process.exit(1);
  }
  try {
    await query('SELECT 1 FROM funcionarios LIMIT 1');
  } catch {
    console.warn('Atenção: as tabelas de login ainda não existem. Rode "npm run db:setup".');
  }

  const server = createApp().listen(config.port, () => {
    console.log(`ATENA Biblioteca no ar: http://localhost:${config.port}`);
  });

  const parar = () => server.close(async () => { await fechar(); process.exit(0); });
  process.on('SIGINT', parar);
  process.on('SIGTERM', parar);
}

main().catch((e) => { console.error(e.message); process.exit(1); });
