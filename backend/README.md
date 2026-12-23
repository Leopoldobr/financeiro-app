# FinFam — backend

API dos serviços de regra do FinFam. Node >= 20, **zero dependências**
(só biblioteca padrão, SQLite embutido via `node:sqlite`). Não serve
interface nenhuma — o front é o projeto `../frontend`, e o acordo
entre os dois está em `../docs/contrato-api.md`.

## Rodar

```bash
npm start     # API em http://127.0.0.1:3001 — saúde em /api/health
npm test      # regras, fluxo HTTP e CORS
```

## Estrutura

```
server.js          sobe o HTTP, CORS e rotas de saúde/status
routes/            rotas finas: traduzem HTTP ⇄ serviço, sem regra
services/          as regras de negócio (sem HTTP, sem SQL)
repositories/      única camada com SQL (SQLite)
test/              testes automatizados
data/              banco local (criado no start; apagar reseta)
```

Serviço atual: **recorrências (Contas fixas)** — validação, frequência
(semanal, quinzenal, mensal, bimestral, trimestral, semestral, anual) e
data de início e número de repetições opcional (vazio = sem fim),
garantir o mês sem duplicar respeitando frequência, início e limite de
repetições (a interface chama ao selecionar o mês;
não há botão de gerar), dia 31 em mês curto, previsto × pago,
total comprometido (equivalente mensal) e resumo do mês. Bancos antigos
são migrados na abertura. Endpoints e payloads: `../docs/contrato-api.md`.

## Variáveis de ambiente

| Variável | Padrão | Para quê |
| --- | --- | --- |
| `PORT` | `3001` | porta HTTP |
| `HOST` | `127.0.0.1` | endereço de escuta |
| `FINFAM_DB_PATH` | `data/finfam.db` | arquivo do SQLite |
| `FINFAM_CORS_ORIGIN` | `http://localhost:5173,http://127.0.0.1:5173` | origens do front liberadas (vírgula separa; `*` só para teste rápido) |
