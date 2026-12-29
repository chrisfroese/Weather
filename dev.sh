#!/usr/bin/env bash
# Start the backend and frontend together for local development.
# Works from any folder. Ctrl+C stops both.
set -uo pipefail

root="$(cd "$(dirname "$(readlink -f "${BASH_SOURCE[0]}")")" && pwd)"
uvicorn="$root/backend/.venv/bin/uvicorn"
vite="$root/frontend/node_modules/.bin/vite"
pids=()

fail() {
  echo "dev.sh: $*" >&2
  exit 1
}

port_in_use() {
  (exec 3<>"/dev/tcp/127.0.0.1/$1") 2>/dev/null
}

stop_all() {
  trap - EXIT INT TERM
  ((${#pids[@]})) && kill "${pids[@]}" 2>/dev/null
  wait
}

[[ -f "$root/.env" ]] || fail "no .env file; run: cp $root/.env.example $root/.env"
[[ -x "$uvicorn" ]] || fail "backend is not installed; see Setup in README.md"
[[ -x "$vite" ]] || fail "frontend is not installed; run: cd $root/frontend && npm install"
for port in 8000 5173; do
  port_in_use "$port" && fail "port $port is already in use; is the app already running?"
done

trap stop_all EXIT
trap 'exit 130' INT
trap 'exit 143' TERM

echo "Starting backend..."
(cd "$root/backend" && exec "$uvicorn" app.main:app --reload --port 8000 --timeout-graceful-shutdown 2) &
pids+=($!)

# Wait for the backend so the page doesn't load to a wall of proxy errors.
for ((i = 0; ; i++)); do
  port_in_use 8000 && curl -sf -m 2 -o /dev/null http://127.0.0.1:8000/healthz && break
  kill -0 "${pids[0]}" 2>/dev/null || fail "backend failed to start; see the error above"
  ((i < 60)) || fail "backend did not become ready within 60 seconds"
  sleep 1
done

echo "Starting frontend..."
(cd "$root/frontend" && exec "$vite" --strictPort) &
pids+=($!)

wait -n "${pids[@]}"
fail "one of the servers stopped, so the other is being stopped too"
