// Tabelas do banco da biblioteca, iguais ao seu script original.
// Todas usam IF NOT EXISTS: se a tabela já existir, nada é alterado.
module.exports = [
  `CREATE TABLE IF NOT EXISTS autores (
    id_autor INT AUTO_INCREMENT,
    nome_autor VARCHAR(150) NOT NULL,
    PRIMARY KEY (id_autor)
  )`,
  `CREATE TABLE IF NOT EXISTS obras (
    id_obra INT AUTO_INCREMENT,
    titulo VARCHAR(400) NOT NULL,
    PRIMARY KEY (id_obra)
  )`,
  `CREATE TABLE IF NOT EXISTS generos (
    id_genero INT AUTO_INCREMENT,
    nome_genero VARCHAR(100) NOT NULL,
    PRIMARY KEY (id_genero)
  )`,
  `CREATE TABLE IF NOT EXISTS autor_obra (
    id_autor INT NOT NULL,
    id_obra INT NOT NULL,
    PRIMARY KEY (id_autor, id_obra),
    FOREIGN KEY (id_autor) REFERENCES autores(id_autor),
    FOREIGN KEY (id_obra) REFERENCES obras(id_obra)
  )`,
  `CREATE TABLE IF NOT EXISTS edicoes (
    id_edicao INT AUTO_INCREMENT,
    id_obra INT NOT NULL,
    numero_edicao INT NOT NULL,
    editora VARCHAR(100),
    ano_publicacao INT,
    formato VARCHAR(50) NOT NULL DEFAULT 'Livro',
    PRIMARY KEY (id_edicao),
    FOREIGN KEY (id_obra) REFERENCES obras(id_obra)
  )`,
  `CREATE TABLE IF NOT EXISTS exemplares (
    id_exemplar INT AUTO_INCREMENT,
    id_edicao INT NOT NULL,
    codigo_tombamento VARCHAR(100) UNIQUE NOT NULL,
    estante VARCHAR(20) NOT NULL,
    prateleira VARCHAR(10) NOT NULL,
    status_exemplar VARCHAR(9000) DEFAULT 'disponível',
    PRIMARY KEY (id_exemplar),
    FOREIGN KEY (id_edicao) REFERENCES edicoes(id_edicao)
  )`,
  `CREATE TABLE IF NOT EXISTS leitores (
    id_leitor INT AUTO_INCREMENT,
    nome VARCHAR(200) NOT NULL,
    codigo_leitor VARCHAR(800),
    endereço VARCHAR(800),
    turma VARCHAR(30),
    PRIMARY KEY (id_leitor)
  )`,
  `CREATE TABLE IF NOT EXISTS emprestimos (
    id_emprestimo INT AUTO_INCREMENT,
    id_exemplar INT NOT NULL,
    id_leitor INT NOT NULL,
    emprestado_em DATE NOT NULL,
    a_ser_devolvido DATE NOT NULL,
    data_devolucao_real DATE NULL,
    status_emprestimo VARCHAR(40) DEFAULT 'Ativo',
    PRIMARY KEY (id_emprestimo),
    FOREIGN KEY (id_exemplar) REFERENCES exemplares(id_exemplar),
    FOREIGN KEY (id_leitor) REFERENCES leitores(id_leitor)
  )`,
  `CREATE TABLE IF NOT EXISTS estante (
    id_estante INT AUTO_INCREMENT PRIMARY KEY,
    estante VARCHAR(20) NOT NULL,
    prateleira VARCHAR(10) NOT NULL
  )`,
];
