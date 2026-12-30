#!/usr/bin/env bash
set -euo pipefail
umask 077

# Compressed PostgreSQL backup script with 14-day retention rotation.
# Intended to be run via cron on the EC2 host from the repo root, e.g.:
#   0 3 * * * /path/to/repo/scripts/backup-postgres.sh >> /var/log/matchly-backup.log 2>&1

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "${SCRIPT_DIR}/.." && pwd)"
COMPOSE_FILE="${COMPOSE_FILE:-${REPO_ROOT}/docker-compose.yml}"
ENV_FILE="${ENV_FILE:-${REPO_ROOT}/.env}"
BACKUP_DIR="${BACKUP_DIR:-${REPO_ROOT}/backups}"
RETENTION_DAYS="${RETENTION_DAYS:-14}"

if [[ -f "${ENV_FILE}" ]]; then
  set -a
  # shellcheck disable=SC1090
  source "${ENV_FILE}"
  set +a
fi

: "${POSTGRES_USER:?POSTGRES_USER must be set in environment or .env}"
: "${POSTGRES_DB:?POSTGRES_DB must be set in environment or .env}"

mkdir -p "${BACKUP_DIR}"
chmod 700 "${BACKUP_DIR}"

TIMESTAMP="$(date -u +%Y%m%dT%H%M%SZ)"
BACKUP_FILE="${BACKUP_DIR}/matchly-${TIMESTAMP}.sql.gz"
TMP_FILE="${BACKUP_FILE}.tmp"

cleanup() {
  rm -f "${TMP_FILE}"
}
trap cleanup EXIT

echo "[$(date -u +%Y-%m-%dT%H:%M:%SZ)] Starting backup to ${BACKUP_FILE}"

docker compose -f "${COMPOSE_FILE}" exec -T postgres \
  sh -c 'PGPASSWORD="$POSTGRES_PASSWORD" exec pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" --clean --if-exists --no-owner --no-privileges' \
  | gzip -9 > "${TMP_FILE}"

mv "${TMP_FILE}" "${BACKUP_FILE}"
chmod 600 "${BACKUP_FILE}"

echo "[$(date -u +%Y-%m-%dT%H:%M:%SZ)] Backup completed ($(du -h "${BACKUP_FILE}" | cut -f1))"

find "${BACKUP_DIR}" -maxdepth 1 -type f -name "matchly-*.sql.gz" -mtime +"${RETENTION_DAYS}" -print -delete
echo "[$(date -u +%Y-%m-%dT%H:%M:%SZ)] Pruned backups older than ${RETENTION_DAYS} days"
