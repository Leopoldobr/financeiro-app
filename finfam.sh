#!/usr/bin/env bash
# FinFam — sobe e para os runtimes do projeto (backend + frontend).
#
# Uso:
#   ./finfam.sh start     sobe backend e frontend em segundo plano
#   ./finfam.sh stop      para os dois
#   ./finfam.sh restart   para e sobe de novo
#   ./finfam.sh status    mostra se cada um está rodando
#   ./finfam.sh logs [backend|frontend] [-f]
#
# PIDs e logs ficam em .run/ (fora do Git). Portas podem ser trocadas
# com FINFAM_BACKEND_PORT e FINFAM_FRONTEND_PORT.

set -u

# Raiz do monorepo = pasta deste script, chame de onde chamar.
SCRIPT_PATH="${BASH_SOURCE[0]}"
if command -v readlink >/dev/null 2>&1; then
  RESOLVIDO="$(readlink -f "$SCRIPT_PATH" 2>/dev/null || true)"
  [ -n "$RESOLVIDO" ] && SCRIPT_PATH="$RESOLVIDO"
fi
ROOT="$(cd "$(dirname "$SCRIPT_PATH")" && pwd)"

RUN_DIR="$ROOT/.run"
BACKEND_PORT="${FINFAM_BACKEND_PORT:-3001}"
FRONTEND_PORT="${FINFAM_FRONTEND_PORT:-5173}"
BACKEND_URL="http://127.0.0.1:$BACKEND_PORT"
FRONTEND_URL="http://localhost:$FRONTEND_PORT"

pid_file() { echo "$RUN_DIR/$1.pid"; }
log_file() { echo "$RUN_DIR/$1.log"; }

# Marcador esperado na linha de comando do processo, para não confundir
# um PID reaproveitado pelo sistema com o nosso processo.
marcador() {
  case "$1" in
    backend)  echo "server.js" ;;
    frontend) echo "vite" ;;
  esac
}

ler_pid() {
  local arquivo
  arquivo="$(pid_file "$1")"
  [ -f "$arquivo" ] || return 1
  local pid
  pid="$(cat "$arquivo" 2>/dev/null || true)"
  case "$pid" in
    ''|*[!0-9]*) return 1 ;;
  esac
  echo "$pid"
}

esta_rodando() {
  local nome="$1" pid
  pid="$(ler_pid "$nome")" || return 1
  kill -0 "$pid" 2>/dev/null || return 1
  # Se der para ler a linha de comando, confirma que é o processo certo.
  if [ -r "/proc/$pid/cmdline" ]; then
    tr '\0' ' ' 2>/dev/null < "/proc/$pid/cmdline" | grep -q "$(marcador "$nome")" || return 1
  fi
  return 0
}

http_ok() {
  local url="$1"
  if command -v curl >/dev/null 2>&1; then
    curl -fsS -m 2 -o /dev/null "$url" 2>/dev/null
  elif command -v wget >/dev/null 2>&1; then
    wget -q -T 2 -O /dev/null "$url" 2>/dev/null
  else
    # Sem curl/wget: só confirma que a porta aceita conexão.
    local host porta
    host="$(echo "$url" | sed -E 's#^https?://([^:/]+).*#\1#')"
    porta="$(echo "$url" | sed -E 's#^https?://[^:/]+:([0-9]+).*#\1#')"
    (exec 3<>"/dev/tcp/$host/$porta") 2>/dev/null
  fi
}

esperar_http() {
  # esperar_http <nome> <url> <timeout em segundos>
  local nome="$1" url="$2" limite="$3" tentativas i
  tentativas=$((limite * 2))
  for i in $(seq 1 "$tentativas"); do
    if http_ok "$url"; then
      return 0
    fi
    if ! esta_rodando "$nome"; then
      echo "Erro: o $nome morreu durante a subida. Últimas linhas do log:"
      tail -n 20 "$(log_file "$nome")" 2>/dev/null || true
      return 1
    fi
    sleep 0.5
  done
  echo "Erro: o $nome não respondeu em ${limite}s ($url). Últimas linhas do log:"
  tail -n 20 "$(log_file "$nome")" 2>/dev/null || true
  return 1
}

verificar_node() {
  if ! command -v node >/dev/null 2>&1; then
    echo "Erro: Node.js não encontrado no PATH. Instale o Node >= 20 e tente de novo."
    return 1
  fi
  local versao maior
  versao="$(node --version 2>/dev/null | sed 's/^v//')"
  maior="${versao%%.*}"
  case "$maior" in
    ''|*[!0-9]*)
      echo "Aviso: não consegui ler a versão do Node ($versao). O FinFam pede Node >= 20."
      ;;
    *)
      if [ "$maior" -lt 20 ]; then
        echo "Erro: Node $versao é antigo demais. O FinFam pede Node >= 20."
        return 1
      fi
      ;;
  esac
  return 0
}

# Sobe um processo em segundo plano, em grupo próprio quando possível,
# para o stop conseguir encerrar também os filhos (ex.: esbuild do Vite).
subir_processo() {
  # subir_processo <nome> <diretório> <comando...>
  local nome="$1" diretorio="$2"
  shift 2
  mkdir -p "$RUN_DIR"
  (
    cd "$diretorio" || exit 1
    if command -v setsid >/dev/null 2>&1; then
      setsid "$@" >>"$(log_file "$nome")" 2>&1 </dev/null &
    else
      nohup "$@" >>"$(log_file "$nome")" 2>&1 </dev/null &
    fi
    echo $! > "$(pid_file "$nome")"
  )
}

parar_processo() {
  local nome="$1" pid i
  if ! esta_rodando "$nome"; then
    rm -f "$(pid_file "$nome")"
    echo "$nome: já estava parado."
    return 0
  fi
  pid="$(ler_pid "$nome")"
  # TERM no grupo inteiro; se não houver grupo, só no processo.
  kill -TERM -- "-$pid" 2>/dev/null || kill -TERM "$pid" 2>/dev/null || true
  for i in $(seq 1 20); do
    esta_rodando "$nome" || break
    sleep 0.25
  done
  if esta_rodando "$nome"; then
    kill -KILL -- "-$pid" 2>/dev/null || kill -KILL "$pid" 2>/dev/null || true
    sleep 0.5
  fi
  rm -f "$(pid_file "$nome")"
  echo "$nome: parado (PID $pid)."
}

cmd_start() {
  verificar_node || return 1
  mkdir -p "$RUN_DIR"

  local subiu_algo=0

  if esta_rodando backend; then
    echo "backend: já está rodando (PID $(ler_pid backend))."
  else
    rm -f "$(pid_file backend)"
    echo "backend: subindo em $BACKEND_URL ..."
    PORT="$BACKEND_PORT" HOST="127.0.0.1" \
      subir_processo backend "$ROOT/backend" node server.js
    subiu_algo=1
    if ! esperar_http backend "$BACKEND_URL/api/health" 30; then
      parar_processo backend >/dev/null
      return 1
    fi
    echo "backend: no ar (PID $(ler_pid backend))."
  fi

  if esta_rodando frontend; then
    echo "frontend: já está rodando (PID $(ler_pid frontend))."
  else
    rm -f "$(pid_file frontend)"
    if [ ! -d "$ROOT/frontend/node_modules" ]; then
      echo "frontend: dependências não instaladas, rodando npm install (só na primeira vez)..."
      if ! command -v npm >/dev/null 2>&1; then
        echo "Erro: npm não encontrado. Instale o Node >= 20 (vem com npm) e tente de novo."
        return 1
      fi
      if ! (cd "$ROOT/frontend" && npm install); then
        echo "Erro: npm install falhou. Veja a saída acima."
        return 1
      fi
    fi
    echo "frontend: subindo em $FRONTEND_URL ..."
    subir_processo frontend "$ROOT/frontend" \
      ./node_modules/.bin/vite --host 127.0.0.1 --port "$FRONTEND_PORT" --strictPort
    subiu_algo=1
    if ! esperar_http frontend "http://127.0.0.1:$FRONTEND_PORT/" 60; then
      parar_processo frontend >/dev/null
      return 1
    fi
    echo "frontend: no ar (PID $(ler_pid frontend))."
  fi

  echo
  echo "FinFam rodando:"
  echo "  Tela (frontend): $FRONTEND_URL"
  echo "  API (backend):   $BACKEND_URL  (saúde: $BACKEND_URL/api/health)"
  echo "  Logs:            ./finfam.sh logs"
  echo "  Parar:           ./finfam.sh stop"
  return 0
}

cmd_stop() {
  parar_processo frontend
  parar_processo backend
  return 0
}

cmd_status() {
  local nome url
  for nome in backend frontend; do
    if [ "$nome" = backend ]; then
      url="$BACKEND_URL/api/health"
    else
      url="http://127.0.0.1:$FRONTEND_PORT/"
    fi
    if esta_rodando "$nome"; then
      if http_ok "$url"; then
        echo "$nome: rodando (PID $(ler_pid "$nome"), respondendo em $url)."
      else
        echo "$nome: processo vivo (PID $(ler_pid "$nome")), mas não responde em $url. Veja ./finfam.sh logs $nome"
      fi
    else
      echo "$nome: parado."
    fi
  done
  return 0
}

cmd_logs() {
  local alvo="" seguir=0 arg
  for arg in "$@"; do
    case "$arg" in
      backend|frontend) alvo="$arg" ;;
      -f|--follow) seguir=1 ;;
      *)
        echo "Uso: ./finfam.sh logs [backend|frontend] [-f]"
        return 1
        ;;
    esac
  done

  local arquivos=()
  if [ -n "$alvo" ]; then
    arquivos=("$(log_file "$alvo")")
  else
    arquivos=("$(log_file backend)" "$(log_file frontend)")
  fi

  local existentes=() arquivo
  for arquivo in "${arquivos[@]}"; do
    [ -f "$arquivo" ] && existentes+=("$arquivo")
  done
  if [ "${#existentes[@]}" -eq 0 ]; then
    echo "Ainda não há logs. Suba o FinFam com ./finfam.sh start"
    return 0
  fi

  if [ "$seguir" -eq 1 ]; then
    tail -n 50 -f "${existentes[@]}"
  else
    tail -n 50 "${existentes[@]}"
  fi
}

uso() {
  cat <<'EOF'
FinFam — sobe e para backend + frontend.

Uso:
  ./finfam.sh start     sobe os dois em segundo plano
  ./finfam.sh stop      para os dois
  ./finfam.sh restart   para e sobe de novo
  ./finfam.sh status    mostra se cada um está rodando
  ./finfam.sh logs [backend|frontend] [-f]
EOF
}

case "${1:-}" in
  start)   cmd_start ;;
  stop)    cmd_stop ;;
  restart) cmd_stop; echo; cmd_start ;;
  status)  cmd_status ;;
  logs)    shift; cmd_logs "$@" ;;
  ""|-h|--help|help) uso ;;
  *)
    echo "Comando desconhecido: $1"
    echo
    uso
    exit 1
    ;;
esac
