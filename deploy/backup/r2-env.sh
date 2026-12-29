#!/bin/sh
: "${R2_ACCOUNT_ID:?defina R2_ACCOUNT_ID}"
: "${R2_ACCESS_KEY_ID:?defina R2_ACCESS_KEY_ID}"
: "${R2_SECRET_ACCESS_KEY:?defina R2_SECRET_ACCESS_KEY}"
: "${R2_BACKUP_BUCKET:?defina R2_BACKUP_BUCKET}"

# Toda a configuração vem do ambiente; sem arquivo de config do rclone.
export RCLONE_CONFIG=/dev/null
export RCLONE_CONFIG_R2_TYPE="${RCLONE_CONFIG_R2_TYPE:-s3}"
export RCLONE_CONFIG_R2_PROVIDER=Cloudflare
export RCLONE_CONFIG_R2_ACCESS_KEY_ID="$R2_ACCESS_KEY_ID"
export RCLONE_CONFIG_R2_SECRET_ACCESS_KEY="$R2_SECRET_ACCESS_KEY"
export RCLONE_CONFIG_R2_ENDPOINT="https://${R2_ACCOUNT_ID}.r2.cloudflarestorage.com"
export RCLONE_CONFIG_R2_NO_CHECK_BUCKET=true

BACKUP_REMOTE="r2:${R2_BACKUP_BUCKET}/backups"
