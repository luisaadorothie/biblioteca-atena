# Modelo do banco de dados

Banco MySQL da biblioteca ATENA. As tabelas são criadas por `npm run db:setup` (arquivos `database/base-schema.js` e `scripts/migrate.js`).

## Diagrama entidade-relacionamento

```mermaid
erDiagram
    AUTORES {
        int id_autor PK
        varchar nome_autor
        boolean escritor_preto
    }
    GENEROS {
        int id_genero PK
        varchar nome_genero
    }
    OBRAS {
        int id_obra PK
        varchar titulo
        int id_genero FK
        text sinopse
        boolean destaque
        mediumblob capa
        int capa_v
    }
    AUTOR_OBRA {
        int id_autor PK, FK
        int id_obra PK, FK
    }
    EDICOES {
        int id_edicao PK
        int id_obra FK
        int numero_edicao
        varchar editora
        int ano_publicacao
        varchar formato
        int paginas
    }
    EXEMPLARES {
        int id_exemplar PK
        int id_edicao FK
        varchar codigo_tombamento UK
        varchar estante
        varchar prateleira
        varchar status_exemplar
    }
    LEITORES {
        int id_leitor PK
        varchar nome
        varchar codigo_leitor UK
        varchar endereco
        varchar turma
        varchar email UK
        varchar senha_hash
    }
    EMPRESTIMOS {
        int id_emprestimo PK
        int id_exemplar FK
        int id_leitor FK
        date emprestado_em
        date a_ser_devolvido
        date data_devolucao_real
        varchar status_emprestimo
    }
    FUNCIONARIOS {
        int id_funcionario PK
        varchar matricula UK
        varchar nome
        varchar email UK
        varchar senha_hash
        timestamp criado_em
    }

    AUTORES ||--o{ AUTOR_OBRA : escreve
    OBRAS ||--o{ AUTOR_OBRA : tem
    GENEROS ||--o{ OBRAS : classifica
    OBRAS ||--o{ EDICOES : possui
    EDICOES ||--o{ EXEMPLARES : tem
    EXEMPLARES ||--o{ EMPRESTIMOS : "é emprestado em"
    LEITORES ||--o{ EMPRESTIMOS : realiza
```

A coluna `leitores.endereço` tem cedilha no banco; no diagrama aparece como `endereco` porque o Mermaid não aceita acentos em nomes de atributos.

## Dicionário de dados

### `autores`
| Coluna | Tipo | Observação |
| --- | --- | --- |
| `id_autor` | INT, PK, auto incremento | |
| `nome_autor` | VARCHAR(150), obrigatório | |
| `escritor_preto` | BOOLEAN, padrão FALSE | marca autoria negra (selo e filtro no site) |

### `generos`
| Coluna | Tipo | Observação |
| --- | --- | --- |
| `id_genero` | INT, PK | |
| `nome_genero` | VARCHAR(100), obrigatório | categoria exibida no catálogo |

### `obras` (o "livro" do site)
| Coluna | Tipo | Observação |
| --- | --- | --- |
| `id_obra` | INT, PK | |
| `titulo` | VARCHAR(400), obrigatório | |
| `id_genero` | INT, FK → `generos` | |
| `sinopse` | TEXT | |
| `destaque` | BOOLEAN, padrão FALSE | aparece em "Em destaque" |
| `capa` | MEDIUMBLOB, nulo | imagem JPEG da capa (até 300 KB); sem ela o site gera uma capa colorida |
| `capa_v` | INT, padrão 0 | versão da capa; muda a cada envio para o navegador não mostrar a imagem antiga |

### `autor_obra` (muitos para muitos)
| Coluna | Tipo | Observação |
| --- | --- | --- |
| `id_autor` | INT, PK composta, FK → `autores` | |
| `id_obra` | INT, PK composta, FK → `obras` | |

### `edicoes`
| Coluna | Tipo | Observação |
| --- | --- | --- |
| `id_edicao` | INT, PK | |
| `id_obra` | INT, FK → `obras`, obrigatório | |
| `numero_edicao` | INT, obrigatório | |
| `editora` | VARCHAR(100) | |
| `ano_publicacao` | INT | |
| `formato` | VARCHAR(50), padrão "Livro" | |
| `paginas` | INT | |

### `exemplares` (cópias físicas)
| Coluna | Tipo | Observação |
| --- | --- | --- |
| `id_exemplar` | INT, PK | |
| `id_edicao` | INT, FK → `edicoes`, obrigatório | |
| `codigo_tombamento` | VARCHAR(100), único | identificação do exemplar |
| `estante` | VARCHAR(20), obrigatório | onde o exemplar está |
| `prateleira` | VARCHAR(10), obrigatório | texto, aceita "2" ou "2A" |
| `status_exemplar` | VARCHAR, padrão "disponível" | |

### `leitores`
| Coluna | Tipo | Observação |
| --- | --- | --- |
| `id_leitor` | INT, PK | |
| `nome` | VARCHAR(200), obrigatório | |
| `codigo_leitor` | VARCHAR(50), único, obrigatório | matrícula do leitor |
| `endereço` | VARCHAR(800) | |
| `turma` | VARCHAR(30) | |
| `email` | VARCHAR(150), único | opcional; sem e-mail e senha o leitor existe, mas não entra no site |
| `senha_hash` | VARCHAR(100) | hash bcrypt, nunca a senha em texto |

### `emprestimos`
| Coluna | Tipo | Observação |
| --- | --- | --- |
| `id_emprestimo` | INT, PK | |
| `id_exemplar` | INT, FK → `exemplares`, obrigatório | |
| `id_leitor` | INT, FK → `leitores`, obrigatório | |
| `emprestado_em` | DATE, obrigatório | retirada |
| `a_ser_devolvido` | DATE, obrigatório | prazo |
| `data_devolucao_real` | DATE, nulo enquanto aberto | |
| `status_emprestimo` | VARCHAR(40), padrão "Ativo" | passa a "Devolvido" na devolução |

Índices extras para as consultas: `(id_exemplar, data_devolucao_real)` e `(id_leitor, data_devolucao_real)`.

### `funcionarios` (contas da equipe)
| Coluna | Tipo | Observação |
| --- | --- | --- |
| `id_funcionario` | INT, PK | |
| `matricula` | VARCHAR(50), única | |
| `nome` | VARCHAR(200), obrigatório | |
| `email` | VARCHAR(150), único | usado no login |
| `senha_hash` | VARCHAR(100) | hash bcrypt |
| `criado_em` | TIMESTAMP, padrão agora | |

## Regras de negócio

- Livro disponível = exemplar com status "disponível" e **sem** empréstimo aberto (`data_devolucao_real IS NULL`).
- Empréstimo pega o primeiro exemplar livre, com transação e trava para que dois pedidos não peguem o mesmo.
- Livro com qualquer empréstimo no histórico não é excluído; leitor com histórico também não.
- Um funcionário não pode excluir a si mesmo nem o último funcionário.
- A tabela avulsa `estante` (do script original) não é usada: a localização vem de `exemplares.estante` e `exemplares.prateleira`.
