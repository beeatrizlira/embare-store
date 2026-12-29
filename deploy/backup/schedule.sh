#!/bin/sh
set -eu

. r2-env.sh
at="${BACKUP_TIME:-03:00}"

while true; do
  now=$(date +%s)
  next=$(date -d "$(date +%Y-%m-%d) $at:00" +%s)
  [ "$next" -gt "$now" ] || next=$((next + 86400))
  echo "[backup] próximo backup em $(date -d "@$next" '+%Y-%m-%d %H:%M %Z')"
  sleep $((next - now))
  backup.sh || echo "[backup] FALHOU; nova tentativa no próximo horário"
done
