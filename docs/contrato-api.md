# FinFam — Contrato da API

Fonte única do acordo entre os dois projetos deste repositório:

- **`backend/`** implementa este contrato (serviços de regra + SQLite);
- **`frontend/`** consome este contrato (só exibe e coleta; nenhuma regra
  de negócio na interface).

Mudou um endpoint, payload ou erro? Atualize este documento no mesmo
commit. Quando a API sair do protótipo, versionar como `/api/v1/...`.

## Convenções

- Base local de desenvolvimento: `http://127.0.0.1:3001`.
- Requisições e respostas em JSON (`content-type: application/json`).
- Valores monetários são números em reais (ex.: `220.5` = R$ 220,50).
- Datas em `AAAA-MM-DD`; mês de referência em `AAAA-MM`.
- Erro de regra (validação, não encontrado, conflito) volta assim, com a
  mensagem em português pronta para a interface exibir:

```json
{ "erro": { "codigo": "recorrencia_invalida", "mensagem": "O dia deve ser um número inteiro entre 1 e 31." } }
```

- CORS: o backend libera as origens de `FINFAM_CORS_ORIGIN` (padrão: o
  dev server do Vite, `http://localhost:5173` e `http://127.0.0.1:5173`),
  incluindo preflight `OPTIONS`. Em desenvolvimento o front normalmente
  usa o proxy do Vite e nem precisa de CORS.

## Saúde e status

### `GET /api/health`

```json
{ "ok": true, "service": "finfam-backend", "node": "v24.x", "time": "2026-12-22T20:45:22.000Z" }
```

### `GET /api/status`

```json
{
  "ok": true,
  "backend": "prototipo",
  "sharedData": false,
  "servicos": ["recorrencias (protótipo, persistência em SQLite)"],
  "note": "API sem interface: o front fica em ../frontend. Contrato em ../docs/contrato-api.md."
}
```

## Recorrências (Contas fixas)

Objeto **recorrência**:

```json
{
  "id": "uuid",
  "descricao": "Conta de luz",
  "categoria": "Luz",
  "tipo": "Saída",
  "valor": 220.5,
  "dia": 31,
  "frequencia": "mensal",
  "dataInicio": "2026-12-01",
  "quantidadeOcorrencias": null,
  "ativo": true,
  "obs": "",
  "criadoEm": "2026-12-22T20:45:22.665Z"
}
```

Regras (aplicadas pelo backend; a interface não valida):

- `descricao` obrigatória;
- `categoria` uma de: Moradia, Água, Luz, Internet, Telefone, Transporte,
  Escola, Saúde, Outro;
- `tipo`: `Entrada` ou `Saída` (padrão `Saída`);
- `valor` maior que zero;
- `dia` inteiro de 1 a 31 (em mês curto, o vencimento cai no último dia);
- `frequencia`: `semanal`, `quinzenal`, `mensal`, `bimestral`,
  `trimestral`, `semestral` ou `anual` (padrão `mensal`);
- `dataInicio`: a partir de quando a recorrência vale, `AAAA-MM-DD`
  (padrão: hoje);
- `quantidadeOcorrencias`: número de repetições, inteiro positivo, ou
  `null`/ausente/vazio para sem fim. Ex.: empréstimo mensal com
  `quantidadeOcorrencias: 12` gera exatamente 12 lançamentos a partir
  de `dataInicio`, e nada no 13º mês. A N-ésima ocorrência, contada
  desde `dataInicio`, é a última — pular direto para um mês distante
  não fura o limite. Reduzir a quantidade abaixo do já gerado não
  apaga o histórico nem gera nada novo; aumentar volta a gerar até o
  novo limite. (Substituiu o antigo campo `dataFim` em 2026-12-23;
  mandar `dataFim` agora é erro `400` apontando o substituto.)
- `ativo` booleano (padrão `true`); `obs` texto opcional.

Como a frequência, o início e as repetições geram ocorrências:

- **mensal**: uma ocorrência por mês, no `dia` (com clamp em mês curto),
  a partir de `dataInicio`;
- **semanal/quinzenal**: ocorrências de 7 em 7 (ou 14 em 14) dias a
  partir de `dataInicio` — um mês pode ter várias;
- **bimestral/trimestral/semestral/anual**: ocorrências a partir de
  `dataInicio` somando 2/3/6/12 meses, com clamp de fim de mês;
- nada é gerado antes de `dataInicio` nem depois da última repetição
  (`quantidadeOcorrencias`), quando houver limite.

O `totalComprometido` converte cada recorrência ativa para equivalente
mensal conforme a frequência (semanal × 52/12, quinzenal × 26/12,
bimestral ÷ 2, trimestral ÷ 3, semestral ÷ 6, anual ÷ 12).

### `GET /api/recorrencias`

Lista as recorrências e o total mensal comprometido pelas ativas:

```json
{
  "recorrencias": [ /* recorrência, ... */ ],
  "totalComprometido": {
    "recorrenciasAtivas": 2,
    "saidasPrevistas": 2020.5,
    "entradasPrevistas": 7300,
    "saldoPrevisto": 5279.5
  }
}
```

### `POST /api/recorrencias`

Corpo: os campos da recorrência (sem `id`/`criadoEm`). Responde `201`
com `{ "recorrencia": { ... } }`. Inválido: `400`
`recorrencia_invalida` com todas as mensagens juntas.

### `GET /api/recorrencias/:id`

`200` com `{ "recorrencia": { ... } }`, ou `404`
`recorrencia_nao_encontrada`.

### `PATCH /api/recorrencias/:id`

Edição parcial (ex.: `{ "ativo": false }` pausa). O resultado é
revalidado inteiro e vale daqui para frente: lançamentos já gerados não
mudam. Responde `200` com `{ "recorrencia": { ... } }`.

### `DELETE /api/recorrencias/:id`

Exclui a recorrência **sem apagar** os lançamentos já gerados
(histórico). Responde:

```json
{ "excluida": true, "lancamentosMantidos": 3 }
```

A geração dos lançamentos previstos não tem endpoint próprio: ela
acontece em `POST /api/lancamentos/garantir-mes` (abaixo), que a
interface chama automaticamente ao abrir a tela e ao trocar o mês.
Não há botão de gerar — selecionar o mês basta.

## Lançamentos gerados

Objeto **lançamento**:

```json
{
  "id": "uuid",
  "recorrenciaId": "uuid",
  "descricao": "Conta de luz",
  "categoria": "Luz",
  "tipo": "Saída",
  "valorPrevisto": 220.5,
  "valorReal": null,
  "status": "previsto",
  "dataVencimento": "2027-02-28",
  "dataPagamento": null,
  "mesReferencia": "2027-02",
  "forma": "Auto",
  "vinculo": "Recorrência"
}
```

`status` é `previsto` ou `pago`. Previsto × pago: o lançamento nasce
previsto e só vira pago quando marcado, aceitando valor real diferente
do previsto (conta variável, confirmação manual).

### `POST /api/lancamentos/garantir-mes`

Garante o mês e devolve o que a tela precisa, numa chamada só: gera os
lançamentos **previstos** que faltam a partir das recorrências ativas,
respeitando frequência, início e número de repetições de cada uma
(uma semanal gera várias
ocorrências no mesmo mês), e já retorna os lançamentos e o resumo do
mês. Idempotente: garantir o mesmo mês de novo não duplica — a chave
única é (recorrência, data de vencimento).

É um `POST` explícito de propósito: a geração materializa previstos
(é o que permite previsto × pago, valor real ao pagar e histórico
preservado quando a recorrência muda), então o efeito é declarado no
contrato, não escondido num `GET`. A interface chama ao abrir a tela e
ao trocar o mês no seletor; para o usuário, selecionar o mês basta.

Corpo: `{ "ano": 2027, "mes": 2 }`. Resposta:

```json
{
  "mesReferencia": "2027-02",
  "geracao": { "criados": 1, "jaExistiam": 0 },
  "lancamentos": [ /* lançamento, ... */ ],
  "resumo": { "mesReferencia": "2027-02", "saidas": { }, "entradas": { } }
}
```

Ano/mês inválidos: `400` `mes_invalido`.

> Histórico: até a v0.1.0 a geração era manual, pelo botão "Gerar mês"
> (`POST /api/recorrencias/gerar-mes`, removido). Desde então ela é
> automática ao visualizar o mês, a pedido do dono do produto.

### `GET /api/lancamentos?ano=&mes=&status=`

Filtros opcionais: `ano`+`mes` (mês de referência) e `status`
(`previsto`/`pago`; outro valor: `400` `status_invalido`).
Responde `{ "lancamentos": [ ... ] }`.

### `GET /api/lancamentos/resumo?ano=&mes=`

Previsto, pago (valor real) e pendente (valor previsto) do mês, por
tipo:

```json
{
  "mesReferencia": "2027-02",
  "saidas":   { "previsto": 2020.5, "pago": 198.73, "pendente": 1800, "quantidade": 2, "quantidadePendente": 1 },
  "entradas": { "previsto": 0, "pago": 0, "pendente": 0, "quantidade": 0, "quantidadePendente": 0 }
}
```

### `POST /api/lancamentos/:id/pagar`

Marca como pago. Corpo opcional:
`{ "valorReal": 198.73, "dataPagamento": "2027-02-27" }` — sem
`valorReal` usa o previsto; sem `dataPagamento` usa hoje. Responde
`200` com `{ "lancamento": { ... } }`.

Erros: `404` `lancamento_nao_encontrado`; `409` `ja_pago` (pagar de
novo); `400` `valor_invalido` (valor real ≤ 0); `400` `data_invalida`.

## Erros gerais

| Situação | Status | `codigo` |
| --- | --- | --- |
| Rota desconhecida | 404 | `rota_nao_encontrada` |
| Corpo não é JSON válido | 400 | `json_invalido` |
| Corpo acima de 1 MB | 413 | `corpo_muito_grande` |
| Erro inesperado | 500 | `erro_interno` |

## Padrões do protótipo (aguardando confirmação)

Sugestões de 2026-12-11, fáceis de mudar no serviço: previsto × pago
desde já; valor variável com confirmação manual (sem média automática);
lembrete de vencimento ainda fora. Frequência e data de início
entraram em 2026-12-22 a pedido do dono do produto; a data de
encerramento (`dataFim`) foi trocada pelo número de repetições
(`quantidadeOcorrencias`) em 2026-12-23, também a pedido dele. A
geração do mês, que era manual (botão), passou a ser automática ao
visualizar o mês em 2026-12-23, também a pedido dele.
