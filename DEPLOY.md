# Colocar a ATENA na internet de graça (Aiven + Render)

Resultado: um endereço `https://atena-biblioteca.onrender.com` que qualquer pessoa acessa, sem depender de computador ligado.
Limites do plano grátis: o site "dorme" após 15 min sem uso (o primeiro acesso demora ~1 min) e a Aiven pode desligar o banco
por inatividade (você religa no painel). Confira os limites atuais nas páginas dos serviços.

## 1. Banco MySQL na Aiven
1. Crie conta em https://aiven.io (não pede cartão) e crie um serviço **MySQL** no plano **Free**.
2. Quando ficar "Running", copie da página do serviço: **Host, Port, User (avnadmin), Password** e o nome do banco (**defaultdb**).
   Baixe também o **CA certificate** (opcional, mais seguro).

## 2. Levar seus dados para a nuvem
No computador onde está o MySQL atual (PowerShell; se `mysqldump` não for reconhecido, use o caminho completo da pasta `bin` do MySQL):

```
mysqldump -u root -p --default-character-set=utf8mb4 --no-create-db --no-tablespaces biblíoteca > backup.sql
mysql -h HOST -P PORTA -u avnadmin -p --ssl-mode=REQUIRED --default-character-set=utf8mb4 defaultdb < backup.sql
```

Depois, ainda no seu computador, aponte o `.env` para a Aiven (`DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME=defaultdb`, `DB_SSL=true`) e rode:

```
npm run db:setup
```

(ele confere tudo; é seguro rodar de novo). Se preferir começar do zero na nuvem, pule o `mysqldump`, rode só o `db:setup`
e crie o funcionário com `npm run db:admin -- "Nome" email@x.com F-0001 Senha`.
Depois **volte o `.env` para o seu banco local**, se quiser continuar testando por aqui.

## 3. Código no GitHub
1. Crie um repositório no GitHub (**público**, se for para o portfólio) e envie o conteúdo da pasta do projeto (o `.gitignore` já impede o envio do `.env`).
   **Nunca** envie o `.env` nem senhas.

## 4. Servidor no Render
1. Crie conta em https://render.com e escolha **New + → Blueprint**, apontando para o repositório (ele lê o `render.yaml`).
   Ou **New + → Web Service** manualmente: Build `npm install`, Start `npm start`, Health check `/api/saude`.
2. Preencha as variáveis: `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME` (valores da Aiven).
   O `render.yaml` já define `NODE_ENV=production`, `DB_SSL=true`, `TRUST_PROXY=1` e gera o `JWT_SECRET`.
   (Opcional) `DB_SSL_CA`: conteúdo do certificado, com `\n` no lugar das quebras de linha.
3. Aguarde o deploy e abra o endereço `.onrender.com`. Teste `/api/saude` (deve mostrar `{"ok":true}`).

## Depois de publicar
- Troque senhas fracas (inclusive a do funcionário criado nos testes).
- Faça backup periódico com `mysqldump`.
- Para evitar que o site durma, dá para usar um monitor externo que acesse `/api/saude` a cada ~10 min (confira as regras do plano).
- Para atualizar o site: envie as mudanças ao GitHub e o Render publica de novo.
