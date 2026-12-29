#!/bin/sh
set -eu

. r2-env.sh
: "${PGHOST:?defina PGHOST}"
: "${PGUSER:?defina PGUSER}"
: "${PGPASSWORD:?defina PGPASSWORD}"
: "${PGDATABASE:?defina PGDATABASE}"

if [ "$#" -eq 0 ]; then
  echo "Backups disponíveis (do mais novo para o mais antigo):"
  rclone lsf --files-only --include 'embare-*.dump' "$BACKUP_REMOTE" | sort -r
  echo "Uso: restore.sh <nome-do-arquivo.dump>"
  exit 1
fi

name="$1"
file="/tmp/$name"
trap 'rm -f "$file"' EXIT

echo "[restore] baixando $name"
rclone copyto "$BACKUP_REMOTE/$name" "$file"

echo "[restore] restaurando no banco $PGDATABASE (os dados atuais serão substituídos)"
pg_restore --clean --if-exists --no-owner --single-transaction --dbname="$PGDATABASE" "$file"

echo "[restore] concluído"
