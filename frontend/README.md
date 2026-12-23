# FinFam — frontend

Interface Vue 3 + Vite das Contas fixas (recorrências). **Nenhuma regra
de negócio aqui**: a tela só exibe, coleta e chama a API do backend
(`../backend`), mostrando os erros que o serviço devolver. O acordo
entre os dois projetos está em `../docs/contrato-api.md`.

## Rodar

Pré-requisito: backend rodando (`cd ../backend && npm start`) e
Node >= 20.

```bash
npm install     # só na primeira vez
npm run dev     # tela em http://localhost:5173
npm run build   # build de produção em dist/
npm run preview # serve o build em http://localhost:4173
```

Em desenvolvimento, `/api/...` é repassado pelo proxy do Vite para
`http://127.0.0.1:3001` (configurado em `vite.config.js`). Para chamar
um backend em outro endereço, copie `.env.example` para `.env` e ajuste
`VITE_API_URL` — nesse caso o backend precisa liberar a origem no CORS
(`FINFAM_CORS_ORIGIN`).

## Estrutura

```
index.html                  página raiz
src/main.js                 sobe o Vue
src/App.vue                 tela: lançamentos (Entradas | Saídas), depois resumo
src/api.js                  cliente da API (contrato em ../docs)
src/formatar.js             só formatação (moeda, data, mês)
src/estilo.css              visual verde do FinFam, responsivo
src/components/
  ResumoMes.vue             números vindos da API
  ModalRecorrencias.vue     modal: formulário + lista de recorrentes
  FormularioRecorrencia.vue coleta (frequência, início, repetições); valida o backend
  ListaRecorrencias.vue     recorrentes cadastrados + estado vazio/exemplos
  LancamentosMes.vue        previsto × pago, em colunas Entradas | Saídas
```
