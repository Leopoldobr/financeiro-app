# FinFam — monorepo

Dois projetos separados, no mesmo repositório, ligados só pelo contrato
da API:

```
finfam/
├── finfam.sh   sobe/para backend + frontend (start, stop, status, logs)
├── backend/    API dos serviços de regra (Node, zero dependências, SQLite)
├── frontend/   Interface Vue 3 + Vite (só exibe e coleta)
└── docs/
    └── contrato-api.md   o acordo entre os dois — fonte única
```

Desenho combinado: **regra de negócio não mora na interface**. O front
chama a API e mostra o que o serviço responder, inclusive os erros de
validação em português. Cada camada do backend também é separada:
rotas finas → serviço (regras) → repositório (único SQL) → SQLite.

Hoje o único serviço é o de **recorrências (Contas fixas)** — com
frequência (semanal a anual), data de início e número de repetições
opcional (empréstimo de 12 parcelas = mensal, 12 repetições; vazio =
sem fim). Protótipo local, sem login e sem dados
compartilhados ainda. Na tela, os lançamentos do mês vêm primeiro, em
duas colunas (Entradas | Saídas), depois o resumo; o cadastro de
lançamentos recorrentes fica num modal, aberto pelo botão
"+ Novo lançamento recorrente". Não há botão de gerar mês: selecionar
o mês basta — o serviço garante os lançamentos previstos daquele mês
automaticamente ao visualizar.

## Como rodar

Pré-requisito: Node >= 20.

O caminho principal é o script na raiz, que sobe e para os dois
projetos juntos:

```bash
./finfam.sh start     # sobe backend + frontend em segundo plano
./finfam.sh status    # mostra se cada um está rodando
./finfam.sh logs      # últimas linhas dos logs (logs backend|frontend, -f segue)
./finfam.sh stop      # para os dois
./finfam.sh restart   # para e sobe de novo
```

Na primeira vez ele roda o `npm install` do frontend sozinho. PIDs e
logs ficam em `.run/` (fora do Git). Portas alternativas:
`FINFAM_BACKEND_PORT` e `FINFAM_FRONTEND_PORT`.

Abra http://localhost:5173. Em desenvolvimento, as chamadas `/api/...`
da tela são repassadas pelo proxy do Vite para o backend — não precisa
configurar nada. Banco vazio? Use o botão **Carregar exemplos** na tela.

### Alternativa manual (dois terminais)

Terminal 1 — backend (API em http://127.0.0.1:3001):

```bash
cd backend
npm start          # sem npm install: zero dependências
```

Terminal 2 — frontend (tela em http://localhost:5173):

```bash
cd frontend
npm install        # só na primeira vez
npm run dev
```

## Portas e variáveis

| Projeto | Porta padrão | Variáveis |
| --- | --- | --- |
| backend | 3001 | `PORT`, `HOST`, `FINFAM_DB_PATH`, `FINFAM_CORS_ORIGIN` |
| frontend (dev) | 5173 | `VITE_API_URL` (vazio = proxy; veja `frontend/.env.example`) |
| frontend (preview do build) | 4173 | idem |

Se o front rodar em outra origem e chamar a API direto (sem proxy),
libere a origem no backend, ex.:
`FINFAM_CORS_ORIGIN=http://localhost:5173 npm start`.

## Testes e build

```bash
cd backend && npm test        # regras, HTTP e CORS
cd frontend && npm run build  # gera frontend/dist/
```

## Banco de dados

SQLite em `backend/data/finfam.db`, criado automaticamente no primeiro
start. Bancos antigos são migrados automaticamente na abertura, sem
perder dados — inclusive a antiga data de encerramento, convertida
para o número equivalente de repetições. **Resetar o protótipo =
apagar a pasta `backend/data/`.**
Outro caminho: `FINFAM_DB_PATH=/caminho/finfam.db npm start`.

## Releases

As releases são feitas pelo Git, na branch `developer`, com
[versionamento semântico](https://semver.org/lang/pt-BR/)
(`MAIOR.MENOR.CORREÇÃO`) e versão única do monorepo: backend e
frontend andam sempre na mesma versão. O histórico fica no
[CHANGELOG.md](CHANGELOG.md).

Para cortar uma release `vX.Y.Z`:

1. Mover o conteúdo de "Não lançado" do `CHANGELOG.md` para uma seção
   `[X.Y.Z]` com a data, e deixar "Não lançado" vazia para o futuro.
2. Subir `"version"` para `X.Y.Z` em `backend/package.json` e
   `frontend/package.json` (e no `frontend/package-lock.json`).
3. Conferir: `cd backend && npm test` e `cd frontend && npm run build`.
4. Commit na branch `developer` com a mensagem `Release vX.Y.Z`,
   contendo só os arquivos de versão, o changelog e este README.
5. Criar a tag anotada `vX.Y.Z` apontando para esse commit.

A branch `main` segue intocada, guardando a versão anterior do
esboço, até decidirmos promover uma release para ela.

## Estado

Protótipo local para validar o desenho (interface ⇄ serviço ⇄ banco).
Ainda não é produção: sem login, sem endereço público, dados só nesta
máquina. Padrões aguardando confirmação estão no fim de
`docs/contrato-api.md`.
