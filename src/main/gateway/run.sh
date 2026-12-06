#!/usr/bin/env bash
set -euo pipefail
cd -- "$(dirname -- "$0")"
umask 077
mkdir -p logs data
exec 9>.gateway.lock
if ! flock -n 9; then
  echo 'Gateway supervisor đang chạy; không khởi động bản thứ hai.'
  exit 0
fi
exec node supervisor.mjs
