# ATENA · Sistema de Biblioteca Escolar

Aplicação web para gerir o acervo, os empréstimos e os leitores de uma biblioteca escolar. O nome é uma homenagem a Atena, deusa grega da sabedoria.

O leitor consulta o catálogo, descobre em que **estante e prateleira** cada livro está, pede emprestado, devolve e recebe **recomendações** com base no que já leu. O funcionário tem acesso total: gere livros, leitores, empréstimos e histórico.

> **Demonstração online:** https://github.com/luisaadorothie/biblioteca-atena
> Funciona com dados de exemplo no próprio navegador, sem banco de dados.

## Sumário

1. [Funcionalidades](#funcionalidades)
2. [Tecnologias](#tecnologias)
3. [Estrutura do projeto](#estrutura-do-projeto)
4. [Instalação e execução passo a passo](#instalação-e-execução-passo-a-passo)
5. [Configuração (`.env`)](#configuração-env)
6. [Modelo do banco de dados](#modelo-do-banco-de-dados)
7. [Segurança](#segurança)
8. [Rotas da API](#rotas-da-api)
9. [Testes](#testes)
10. [Capturas de tela](#capturas-de-tela)
11. [Publicação na internet](#publicação-na-internet)
12. [Problemas comuns](#problemas-comuns)
13. [Autores](#autores)

## Funcionalidades

**Leitor**
- Cadastro pela própria tela de login, entrada e saída da sessão.
- Catálogo com busca instantânea (por título, autor, categoria ou estante), filtros e ordenação.
- Ficha do livro com sinopse, disponibilidade e **armário holográfico** que mostra a estante e a prateleira.
- Empréstimo e devolução; lista dos seus empréstimos com prazo e aviso de atraso.
- Recomendações personalizadas a partir do histórico de leitura.

**Funcionário (área de gestão)**
- Acesso restrito: o servidor confere o perfil em cada requisição, não só o site.
- CRUD completo de **livros** (criar, consultar, atualizar e excluir), incluindo estante e prateleira.
- CRUD de **leitores e funcionários**.
- Registro de empréstimos e devoluções; renovação de prazo.
- **Histórico** de leituras: registrar livros que o leitor já leu, com o ano, e editar datas de retirada e devolução.
- Indicadores (títulos, exemplares, emprestados, atrasados, usuários).

## Tecnologias

| Camada | Tecnologia |
| --- | --- |
| Front-end | HTML, CSS e JavaScript (sem frameworks) |
| Back-end | Node.js 18+ com Express 4 |
| Banco de dados | MySQL (driver `mysql2`, consultas parametrizadas) |
| Autenticação | JWT (`jsonwebtoken`) |
| Senhas | Hash com **bcrypt** (`bcryptjs`) |
| Proteção | `helmet` (cabeçalhos e CSP), `express-rate-limit` (limite de tentativas de login) |
| Configuração | `dotenv` |
| Testes | Executor de testes nativo do Node (`node --test`) |

## Estrutura do projeto

```
biblioteca-api/
├── package.json
├── .env.example              ← modelo de configuração (copie para .env)
├── render.yaml · DEPLOY.md   ← publicação na internet
├── public/                   ← o site (index.html, style.css, app.js)
├── database/base-schema.js   ← tabelas principais (CREATE TABLE IF NOT EXISTS)
├── scripts/
│   ├── setup-db.js           ← npm run db:setup    cria banco e tabelas e aplica os ajustes
│   ├── migrate.js            ← npm run db:migrate  só os ajustes (pode rodar sempre)
│   ├── seed.js               ← npm run db:seed     dados de demonstração
│   └── create-admin.js       ← npm run db:admin    cria o primeiro funcionário
├── src/
│   ├── server.js · createApp.js · config.js · db.js
│   ├── middleware/           ← autenticação (token e perfil) e tratamento de erros
│   ├── routes/               ← camada HTTP
│   ├── services/             ← regras de negócio e todo o SQL
│   └── utils/                ← validação, datas, serialização
├── test/api.test.js
└── docs/
    ├── modelo-banco.md       ← diagrama e dicionário de dados
    └── capturas/             ← capturas de tela
```

## Instalação e execução passo a passo

### 1. Pré-requisitos

- **Node.js 18 ou superior** (https://nodejs.org). Confirme com `node -v`.
- **MySQL 8** (ou XAMPP com MySQL), rodando no computador. Tenha à mão a senha do usuário `root`.
- **Git** (ou GitHub Desktop) para baixar o código.

### 2. Baixar o código

```bash
git clone https://github.com/SEU-USUARIO/NOME-DO-REPOSITORIO.git
cd NOME-DO-REPOSITORIO
```

### 3. Instalar as dependências

```bash
npm install
```

### 4. Configurar o `.env`

Copie o modelo e edite o arquivo novo:

```bash
# Windows (PowerShell)
copy .env.example .env
notepad .env

# Linux / macOS
cp .env.example .env
```

Preencha pelo menos estas linhas:

```
DB_USER=root
DB_PASSWORD=A_SENHA_DO_SEU_MYSQL
DB_NAME=biblioteca
JWT_SECRET=UM_TEXTO_LONGO_COM_32_OU_MAIS_CARACTERES
```

Para gerar um `JWT_SECRET` seguro:

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

Salve o arquivo em **UTF-8** e sem aspas, sem espaços ao redor do `=`. Se a senha contiver `#`, coloque-a entre aspas duplas.

> O arquivo `.env` guarda senhas e está no `.gitignore`: **nunca** o envie para o repositório.

### 5. Criar o banco de dados e as tabelas

```bash
npm run db:setup
```

Cria o banco (se não existir), todas as tabelas e os ajustes necessários. Pode ser repetido sem risco: nada que já exista é apagado.

### 6. Criar um usuário para entrar

Escolha uma das opções.

**a) Demonstração com livros de exemplo** (só funciona em banco vazio):

```bash
npm run db:seed
```

Cria dois acessos de demonstração:

| Perfil | E-mail | Senha |
| --- | --- | --- |
| Leitor | `leitor@nexus.com` | `1234` |
| Funcionário | `func@nexus.com` | `admin` |

**b) Uso real**, criando o primeiro funcionário com a sua própria senha:

```bash
npm run db:admin -- "Seu Nome" voce@email.com F-0001 SuaSenhaForte
```

### 7. Iniciar o servidor

```bash
npm start
```

Abra **http://localhost:3000** no navegador. Não abra o `index.html` com duplo clique: o site precisa do servidor para falar com o banco.

Para confirmar que o servidor está no ar, abra http://localhost:3000/api/saude.

## Configuração (`.env`)

| Variável | Para que serve | Exemplo |
| --- | --- | --- |
| `PORT` | Porta do servidor | `3000` |
| `NODE_ENV` | `development` ou `production` | `development` |
| `JWT_SECRET` | Segredo que assina os logins (mínimo 32 caracteres) | _(gerado)_ |
| `JWT_EXPIRES_IN` | Validade do login | `8h` |
| `LOAN_DAYS` | Prazo do empréstimo em dias (iguale ao `LOAN_DAYS` de `public/app.js`) | `14` |
| `CADASTRO_ABERTO` | Permite que o leitor crie a própria conta | `true` |
| `FUSO` | Fuso das datas dos empréstimos | `-03:00` |
| `DB_HOST` · `DB_PORT` | Endereço do MySQL | `localhost` · `3306` |
| `DB_USER` · `DB_PASSWORD` | Credenciais do MySQL | `root` · _(sua senha)_ |
| `DB_NAME` | Nome do banco | `biblioteca` |
| `DB_NAME_TEST` | Banco separado só para os testes (o nome tem de conter `test`) | `biblioteca_test` |
| `DB_SSL` · `DB_SSL_CA` | Conexão segura ao MySQL na nuvem | `false` |
| `TRUST_PROXY` | `1` quando atrás de um proxy (Render, etc.) | `0` |

## Modelo do banco de dados

Resumo das relações (o diagrama completo e o dicionário de dados estão em [`docs/modelo-banco.md`](docs/modelo-banco.md)):

```mermaid
erDiagram
    AUTORES ||--o{ AUTOR_OBRA : escreve
    OBRAS ||--o{ AUTOR_OBRA : tem
    GENEROS ||--o{ OBRAS : classifica
    OBRAS ||--o{ EDICOES : possui
    EDICOES ||--o{ EXEMPLARES : tem
    EXEMPLARES ||--o{ EMPRESTIMOS : "é emprestado em"
    LEITORES ||--o{ EMPRESTIMOS : realiza
```

Uma **obra** (livro) tem várias **edições**, cada edição tem vários **exemplares** físicos, e cada exemplar guarda a **estante** e a **prateleira** onde está. Um **empréstimo** liga um exemplar a um leitor. Os funcionários têm tabela própria de login.

## Segurança

- **Senhas com bcrypt**: guardadas apenas como hash, nunca em texto.
- **Login com JWT** de validade limitada; a conta é conferida no banco a cada requisição (conta apagada ou sem acesso deixa de funcionar de imediato).
- **Rotas administrativas protegidas no servidor**: o perfil `funcionario` é verificado em cada rota de gestão, não apenas escondido no site.
- **Consultas parametrizadas** (sem concatenar texto em SQL) e validação dos campos de entrada.
- **Limite de tentativas** de login e de cadastro por IP.
- **Cabeçalhos de segurança** com `helmet` e política de conteúdo (CSP).
- Credenciais e chaves ficam no `.env`, fora do repositório.
- Em produção: HTTPS, `NODE_ENV=production`, `JWT_SECRET` forte, usuário do banco com permissões mínimas, cópias de segurança e **não** executar o `db:seed`.

## Rotas da API

| Método | Rota | Quem pode |
| --- | --- | --- |
| POST | `/api/auth/login` · `/api/auth/registro` · `/api/auth/logout` | público (com limite de tentativas) |
| GET | `/api/saude` | público |
| GET | `/api/livros` | usuário autenticado |
| POST, PUT, DELETE, PATCH | `/api/livros`, `/api/livros/:id`, `/api/livros/:id/localizacao` | funcionário |
| PUT, DELETE | `/api/livros/:id/capa` (envia/remove a capa, JPEG em base64) | funcionário |
| GET | `/api/livros/:id/capa` (imagem da capa) | pública (a tag `<img>` não envia token) |
| GET | `/api/emprestimos`, `/api/historico` | autenticado (o leitor vê só os seus) |
| POST | `/api/livros/:id/emprestar` · `/devolver` | autenticado (o funcionário indica a `matricula`) |
| POST | `/api/livros/:id/renovar` | funcionário |
| GET, POST, PUT, DELETE | `/api/usuarios`, `/api/usuarios/:matricula` | funcionário |
| GET | `/api/emprestimos/registros` | funcionário |
| POST, PUT, DELETE | `/api/emprestimos`, `/api/emprestimos/:id` | funcionário |

Erros voltam no formato `{ "message": "..." }`.

## Testes

Crie um banco **separado** (por exemplo `biblioteca_test`), indique o nome em `DB_NAME_TEST` e execute:

```bash
npm test
```

O teste apaga os dados desse banco, por isso o nome precisa conter `test`. Sem `DB_NAME_TEST` o teste é ignorado.

## Capturas de tela

Capturas feitas com os dados de demonstração (`npm run db:seed`).

| Tela | Imagem |
| --- | --- |
| Login e cadastro | ![Login](docs/capturas/01-login.png) |
| Catálogo (visão do leitor) | ![Catálogo](docs/capturas/02-catalogo.png) |
| Busca instantânea | ![Busca](docs/capturas/03-busca.png) |
| Ficha do livro com estante e prateleira | ![Ficha do livro](docs/capturas/04-ficha-livro.png) |
| Gestão de livros (funcionário) | ![Gestão](docs/capturas/05-gestao-livros.png) |
| Histórico e registros (funcionário) | ![Histórico](docs/capturas/06-gestao-historico.png) |

## Publicação na internet

O projeto inclui `render.yaml` e o guia [`DEPLOY.md`](DEPLOY.md) para publicar o servidor e um banco MySQL na nuvem (serviços com plano gratuito). Neste modo, defina `DB_SSL`, `TRUST_PROXY` e as demais variáveis no painel do serviço, nunca no repositório.

## Demonstração no GitHub Pages

O arquivo `.github/workflows/pages.yml` publica a pasta `public/`. No repositório, abra **Settings → Pages**, escolha **GitHub Actions** em *Source* e depois rode o fluxo em **Actions → Publicar demonstração → Run workflow**. Em um endereço `github.io` o site entra sozinho no modo demonstração; no computador, use `?demo` no fim do endereço.

## Problemas comuns

- **`Access denied for user 'root'... (using password: NO)`**: o `.env` não existe, tem outro nome (`.env.txt`) ou a linha `DB_PASSWORD=` está vazia.
- **`Access denied ... (using password: YES)`**: a senha do MySQL no `.env` está errada.
- **`Unknown database`**: confira o `DB_NAME` e rode `npm run db:setup`.
- **`ECONNREFUSED`**: o MySQL não está rodando. Inicie o serviço do MySQL (ou o MySQL no XAMPP).
- **`EADDRINUSE`**: a porta já está em uso. Troque o `PORT` no `.env`.
- **Erro de rede no site**: use http://localhost:3000, não abra o `index.html` direto.
- **Login de leitor falha**: o leitor precisa ter e-mail e senha (cadastre-se na tela de login ou peça ao funcionário).

## Autores

- _Nome do(a) autor(a) 1_ · _curso/turma_
- _Nome do(a) autor(a) 2_ · _curso/turma_

Trabalho da disciplina de Banco de Dados.
