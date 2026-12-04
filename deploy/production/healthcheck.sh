#!/usr/bin/env bash
# OK PPT 健康检查（建议每 5 分钟执行一次）
set -u

DOMAIN="${OKPPT_DOMAIN:-https://ppt.okppt.cc}"
APP_DIR="${OKPPT_DIR:-/opt/app/okppt-ppt}"
FAIL=0

curl -fsS --max-time 10 "$DOMAIN/api/site" >/dev/null || { echo "API 不可用"; FAIL=1; }
systemctl is-active --quiet nginx || { echo "Nginx 未运行"; FAIL=1; }
systemctl is-active --quiet okppt-ppt-api || { echo "API 服务未运行"; FAIL=1; }

USE=$(df -P "$APP_DIR" | awk 'NR==2{gsub("%","",$5); print $5}')
[ "${USE:-0}" -ge 85 ] && { echo "磁盘使用率 ${USE}%"; FAIL=1; }

AVAIL=$(free -m | awk '/Mem:/{print $7}')
[ "${AVAIL:-0}" -lt 200 ] && { echo "可用内存 ${AVAIL}MB"; FAIL=1; }

if [ "$FAIL" -eq 0 ]; then
  echo "OK $(date '+%F %T')"
else
  echo "ALERT $(date '+%F %T')"
fi
exit "$FAIL"
