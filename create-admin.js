// npm run db:admin -- "Nome" email@x.com F-0001 SenhaForte
const bcrypt = require('bcryptjs');
const { query, fechar } = require('../src/db');
const V = require('../src/utils/validate');

(async () => {
  try {
    const [nome, email, mat, senha] = process.argv.slice(2);
    if (!nome || !email || !mat || !senha) {
      console.error('Uso: npm run db:admin -- "Nome" email@exemplo.com MATRICULA SENHA');
      process.exitCode = 1;
      return;
    }
    const d = {
      nome: V.texto(nome, 'nome', { max: 200 }), email: V.email(email),
      mat: V.matricula(mat), senha: V.senha(senha),
    };
    const hash = await bcrypt.hash(d.senha, 10);
    await query('INSERT INTO funcionarios (matricula, nome, email, senha_hash) VALUES (?, ?, ?, ?)',
      [d.mat, d.nome, d.email, hash]);
    console.log(`Funcionário criado: ${d.nome} (${d.email})`);
  } catch (e) {
    console.error('Erro:', e.code === 'ER_DUP_ENTRY' ? 'matrícula ou e-mail já existe.' : e.message);
    process.exitCode = 1;
  } finally {
    await fechar();
  }
})();
