#!/bin/sh
set -eu

. r2-env.sh
: "${PGHOST:?defina PGHOST}"
: "${PGUSER:?defina PGUSER}"
: "${PGPASSWORD:?defina PGPASSWORD}"
: "${PGDATABASE:?defina PGDATABASE}"
keep="${BACKUP_KEEP:-30}"

name="embare-$(date +%Y-%m-%d_%H%M%S).dump"
file="/tmp/$name"
trap 'rm -f "$file"' EXIT

echo "[backup] gerando $name"
pg_dump --format=custom --compress=gzip:6 --file="$file"

echo "[backup] enviando para $BACKUP_REMOTE/$name"
rclone copyto "$file" "$BACKUP_REMOTE/$name"

rclone lsf --files-only --include 'embare-*.dump' "$BACKUP_REMOTE" \
  | sort \
  | awk -v keep="$keep" '{ names[NR] = $0 } END { for (i = 1; i <= NR - keep; i++) print names[i] }' \
  | while read -r old; do
      echo "[backup] apagando backup antigo $old"
      rclone deletefile "$BACKUP_REMOTE/$old"
    done

echo "[backup] concluído"
