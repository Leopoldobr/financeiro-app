# FinFam — monorepo

Dois projetos separados, no mesmo repositório, ligados só pelo contrato
da API:

```
finfam/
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
frequência (semanal a anual) e vigência (data de início e fim opcional,
para empréstimo com prazo). Protótipo local, sem login e sem dados
compartilhados ainda. Na tela, os lançamentos do mês vêm primeiro, em
duas colunas (Entradas | Saídas), depois o resumo; o cadastro de
lançamentos recorrentes fica num modal, aberto pelo botão
"+ Novo lançamento recorrente".

## Como rodar (dois terminais)

Pré-requisito: Node >= 20.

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

Abra http://localhost:5173. Em desenvolvimento, as chamadas `/api/...`
da tela são repassadas pelo proxy do Vite para o backend — não precisa
configurar nada. Banco vazio? Use o botão **Carregar exemplos** na tela.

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
start. Bancos criados antes de frequência/vigência são migrados
automaticamente na abertura, sem perder dados. **Resetar o protótipo =
apagar a pasta `backend/data/`.**
Outro caminho: `FINFAM_DB_PATH=/caminho/finfam.db npm start`.

## Estado

Protótipo local para validar o desenho (interface ⇄ serviço ⇄ banco).
Ainda não é produção: sem login, sem endereço público, dados só nesta
máquina. Padrões aguardando confirmação estão no fim de
`docs/contrato-api.md`.
