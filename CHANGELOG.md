# Changelog

Todas as mudanças relevantes do FinFam são registradas aqui, release a
release. O formato segue o [Keep a Changelog](https://keepachangelog.com/pt-BR/1.1.0/)
adaptado, e as versões seguem [versionamento semântico](https://semver.org/lang/pt-BR/)
(`MAIOR.MENOR.CORREÇÃO`). Backend e frontend compartilham a mesma
versão: a do monorepo.

## [Não lançado]

### Alterado

- Número de repetições no lugar da data de encerramento: a recorrência
  ganha `quantidadeOcorrencias` (opcional; vazio = sem fim) e perde o
  campo `dataFim` da API e da interface — **mudança de contrato**.
  Empréstimo mensal com 12 repetições gera exatamente 12 lançamentos a
  partir da data de início, e nada no 13º mês; pular para um mês
  distante não fura o limite, e reduzir a quantidade abaixo do já
  gerado não apaga o histórico. Bancos existentes com data de fim são
  migrados na abertura: a data vira a quantidade equivalente de
  ocorrências dentro da vigência antiga, sem perder histórico, e a
  coluna antiga é removida. No modal, o campo vira "Número de
  repetições (opcional)" e a lista mostra "mensal · 12x".
- Fim do botão "Gerar mês": selecionar o mês basta, como na primeira
  versão. Ao abrir a tela e ao trocar o mês, a interface chama o novo
  `POST /api/lancamentos/garantir-mes`, que gera os previstos que
  faltam (idempotente, respeitando frequência e vigência) e já devolve
  lançamentos + resumo. A geração continua no serviço — é o que
  permite previsto × pago e histórico —, só deixou de ser manual. O
  endpoint antigo `POST /api/recorrencias/gerar-mes` foi removido.

## [0.1.0] - 2026-12-23

Primeira release. Monorepo com dois projetos separados no mesmo
repositório — `backend/` e `frontend/` — ligados só pelo contrato da
API. Regra de negócio não mora na interface: o front exibe e coleta, o
serviço decide.

### Adicionado

- Serviço de recorrências (Contas fixas) no backend, com as regras na
  camada de serviço: validações com erro em português, frequência
  (semanal, quinzenal, mensal, bimestral, trimestral, semestral,
  anual), vigência com data de início e data de fim opcional (para
  empréstimo com prazo), geração do mês idempotente (gerar de novo não
  duplica), dia 31 em mês curto caindo no último dia, previsto × pago
  com valor real ao marcar como pago, pausar/excluir sem apagar o
  histórico e total mensal comprometido.
- Persistência em SQLite (`backend/data/finfam.db`, criado no primeiro
  start), com repositório como única camada com SQL e migração
  automática de bancos antigos.
- API HTTP em `/api/recorrencias` e `/api/lancamentos`, com rotas finas
  e CORS configurável; contrato documentado em `docs/contrato-api.md`.
- Frontend Vue 3 + Vite: lançamentos do mês primeiro, em duas colunas
  (Entradas | Saídas), depois o resumo; cadastro e lista de
  lançamentos recorrentes num modal, aberto pelo botão
  "+ Novo lançamento recorrente", com campos de frequência e vigência.
- `finfam.sh` na raiz para subir, parar, reiniciar e ver status e logs
  dos dois projetos juntos.
- Processo de release pelo Git: este changelog, versão única nos dois
  `package.json`, commit "Release vX.Y.Z" na branch `developer` e tag
  anotada `vX.Y.Z`.
