// Ajustes NÃO destrutivos no seu banco, para o sistema funcionar.
// Pode rodar quantas vezes quiser: cada passo só age se ainda for necessário.
const { query, fechar } = require('../src/db');

const sch = async (sql, params) => query(sql, params);

async function temColuna(tabela, coluna) {
  const r = await sch(
    `SELECT 1 FROM information_schema.COLUMNS
      WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ?`,
    [tabela, coluna],
  );
  return r.length > 0;
}
async function temIndice(tabela, nome) {
  const r = await sch(
    `SELECT 1 FROM information_schema.STATISTICS
      WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND INDEX_NAME = ? LIMIT 1`,
    [tabela, nome],
  );
  return r.length > 0;
}
async function temTabela(tabela) {
  const r = await sch(
    `SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ?`,
    [tabela],
  );
  return r.length > 0;
}
async function temFk(tabela, nome) {
  const r = await sch(
    `SELECT 1 FROM information_schema.TABLE_CONSTRAINTS
      WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND CONSTRAINT_NAME = ?
        AND CONSTRAINT_TYPE = 'FOREIGN KEY'`,
    [tabela, nome],
  );
  return r.length > 0;
}

async function migrar(log = console.log) {
  const passo = async (descricao, jaFeito, fazer) => {
    if (await jaFeito()) return;
    await fazer();
    log(`  + ${descricao}`);
  };

  for (const t of ['autores', 'obras', 'generos', 'autor_obra', 'edicoes', 'exemplares', 'leitores', 'emprestimos']) {
    if (!(await temTabela(t))) {
      throw new Error(`A tabela "${t}" não existe neste banco. Rode "npm run db:setup" primeiro.`);
    }
  }

  // --- autores ---
  await passo('autores.escritor_preto',
    () => temColuna('autores', 'escritor_preto'),
    () => sch('ALTER TABLE autores ADD COLUMN escritor_preto BOOLEAN DEFAULT FALSE'));

  // --- leitores: matrícula (codigo_leitor) precisa ser preenchida e única ---
  const vazios = await sch(
    `UPDATE leitores SET codigo_leitor = CONCAT('L-', LPAD(id_leitor, 4, '0'))
      WHERE codigo_leitor IS NULL OR TRIM(codigo_leitor) = ''`);
  if (vazios.affectedRows) log(`  + ${vazios.affectedRows} leitor(es) sem código receberam um (L-0001...)`);

  const dup = await sch(
    `SELECT codigo_leitor, COUNT(*) n FROM leitores GROUP BY codigo_leitor HAVING n > 1`);
  if (dup.length) {
    throw new Error(`Há códigos de leitor repetidos: ${dup.map((d) => d.codigo_leitor).join(', ')}. Corrija e rode de novo.`);
  }
  const longos = await sch(`SELECT codigo_leitor FROM leitores WHERE CHAR_LENGTH(codigo_leitor) > 50`);
  if (longos.length) {
    throw new Error('Há códigos de leitor com mais de 50 caracteres. Encurte-os e rode de novo.');
  }

  await sch('ALTER TABLE leitores MODIFY codigo_leitor VARCHAR(50) NOT NULL');
  await passo('leitores.codigo_leitor único',
    () => temIndice('leitores', 'uq_leitores_codigo'),
    () => sch('ALTER TABLE leitores ADD CONSTRAINT uq_leitores_codigo UNIQUE (codigo_leitor)'));

  await passo('leitores.email',
    () => temColuna('leitores', 'email'),
    () => sch('ALTER TABLE leitores ADD COLUMN email VARCHAR(150) NULL'));
  await passo('leitores.senha_hash',
    () => temColuna('leitores', 'senha_hash'),
    () => sch('ALTER TABLE leitores ADD COLUMN senha_hash VARCHAR(100) NULL'));
  await passo('leitores.email único',
    () => temIndice('leitores', 'uq_leitores_email'),
    () => sch('ALTER TABLE leitores ADD CONSTRAINT uq_leitores_email UNIQUE (email)'));

  // --- obras: gênero, sinopse, destaque ---
  await passo('obras.id_genero',
    () => temColuna('obras', 'id_genero'),
    () => sch('ALTER TABLE obras ADD COLUMN id_genero INT NULL'));
  await passo('obras.id_genero -> generos (chave estrangeira)',
    () => temFk('obras', 'fk_obras_genero'),
    () => sch('ALTER TABLE obras ADD CONSTRAINT fk_obras_genero FOREIGN KEY (id_genero) REFERENCES generos(id_genero)'));
  await passo('obras.sinopse',
    () => temColuna('obras', 'sinopse'),
    () => sch('ALTER TABLE obras ADD COLUMN sinopse TEXT NULL'));
  await passo('obras.destaque',
    () => temColuna('obras', 'destaque'),
    () => sch('ALTER TABLE obras ADD COLUMN destaque BOOLEAN NOT NULL DEFAULT FALSE'));

  await passo('obras.capa (imagem da capa)',
    () => temColuna('obras', 'capa'),
    () => sch('ALTER TABLE obras ADD COLUMN capa MEDIUMBLOB NULL'));
  await passo('obras.capa_v (versão da capa, para o cache do navegador)',
    () => temColuna('obras', 'capa_v'),
    () => sch('ALTER TABLE obras ADD COLUMN capa_v INT NOT NULL DEFAULT 0'));

  // --- edições: páginas ---
  await passo('edicoes.paginas',
    () => temColuna('edicoes', 'paginas'),
    () => sch('ALTER TABLE edicoes ADD COLUMN paginas INT NULL'));

  // --- funcionários (contas de login da equipe) ---
  await passo('tabela funcionarios',
    () => temTabela('funcionarios'),
    () => sch(`CREATE TABLE funcionarios (
      id_funcionario INT AUTO_INCREMENT PRIMARY KEY,
      matricula VARCHAR(50) NOT NULL,
      nome VARCHAR(200) NOT NULL,
      email VARCHAR(150) NOT NULL,
      senha_hash VARCHAR(100) NOT NULL,
      criado_em TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      CONSTRAINT uq_func_matricula UNIQUE (matricula),
      CONSTRAINT uq_func_email UNIQUE (email)
    )`));

  // funcionarios e leitores são unidos em uma consulta: precisam da mesma collation
  const [col] = await sch(
    `SELECT l.COLLATION_NAME AS leitores, f.COLLATION_NAME AS func
       FROM information_schema.COLUMNS l JOIN information_schema.COLUMNS f
         ON f.TABLE_SCHEMA = l.TABLE_SCHEMA AND f.TABLE_NAME = 'funcionarios' AND f.COLUMN_NAME = 'nome'
      WHERE l.TABLE_SCHEMA = DATABASE() AND l.TABLE_NAME = 'leitores' AND l.COLUMN_NAME = 'nome'`);
  if (col && col.leitores !== col.func && /^\w+$/.test(col.leitores)) {
    await sch(`ALTER TABLE funcionarios CONVERT TO CHARACTER SET ${col.leitores.split('_')[0]} COLLATE ${col.leitores}`);
    log('  + funcionarios ajustada para a mesma collation de leitores');
  }

  // --- índices para as consultas de empréstimo ---
  await passo('índice emprestimos(id_exemplar, data_devolucao_real)',
    () => temIndice('emprestimos', 'idx_emp_exemplar_aberto'),
    () => sch('CREATE INDEX idx_emp_exemplar_aberto ON emprestimos (id_exemplar, data_devolucao_real)'));
  await passo('índice emprestimos(id_leitor, data_devolucao_real)',
    () => temIndice('emprestimos', 'idx_emp_leitor_aberto'),
    () => sch('CREATE INDEX idx_emp_leitor_aberto ON emprestimos (id_leitor, data_devolucao_real)'));
  await passo('índice edicoes(id_obra)',
    () => temIndice('edicoes', 'idx_edicoes_obra'),
    () => sch('CREATE INDEX idx_edicoes_obra ON edicoes (id_obra)').catch(() => {}));
}

module.exports = { migrar };

if (require.main === module) {
  (async () => {
    try {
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
}
