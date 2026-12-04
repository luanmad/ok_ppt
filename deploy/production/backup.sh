#!/usr/bin/env bash
# OK PPT 备份脚本
# 用法：
#   backup.sh db        每日数据库备份，保留 14 份
#   backup.sh files     每周预览图/上传素材备份，保留 4 份
#   backup.sh env       配置备份（含密钥，注意加密与权限）
set -euo pipefail

APP_DIR="${OKPPT_DIR:-/opt/app/okppt-ppt}"
BACKUP_DIR="${OKPPT_BACKUP_DIR:-/var/backups/okppt-ppt}"
STAMP=$(date '+%Y%m%d-%H%M%S')

mkdir -p "$BACKUP_DIR/db" "$BACKUP_DIR/files" "$BACKUP_DIR/env"
chmod 700 "$BACKUP_DIR"

case "${1:-}" in
  db)
    sqlite3 "$APP_DIR/data/db/app.db" ".backup '$BACKUP_DIR/db/app-$STAMP.db'"
    find "$BACKUP_DIR/db" -type f -name 'app-*.db' -mtime +14 -delete
    echo "db backup: $BACKUP_DIR/db/app-$STAMP.db"
    ;;
  files)
    tar czf "$BACKUP_DIR/files/preview-$STAMP.tar.gz" \
      -C "$APP_DIR/data" materials/preview materials/uploads
    find "$BACKUP_DIR/files" -type f -name 'preview-*.tar.gz' -mtime +28 -delete
    echo "files backup: $BACKUP_DIR/files/preview-$STAMP.tar.gz"
    ;;
  env)
    tar czf "$BACKUP_DIR/env/env-$STAMP.tar.gz" \
      -C "$APP_DIR" apps/api/.env deploy/production
    chmod 600 "$BACKUP_DIR/env/env-$STAMP.tar.gz"
    echo "env backup: $BACKUP_DIR/env/env-$STAMP.tar.gz"
    ;;
  *)
    echo "usage: $0 {db|files|env}" >&2
    exit 2
    ;;
esac
