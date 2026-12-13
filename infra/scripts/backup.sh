#!/usr/bin/env bash
set -euo pipefail

# Nightly backup script for Pariseva production PostgreSQL + uploads volume.
# Usage:
#   ./infra/scripts/backup.sh
# Optional environment overrides:
#   BACKUP_DIR=/var/backups/pariseva
#   RETENTION_DAYS=14
#   COMPOSE_FILE=/path/to/infra/docker-compose.prod.yml
#   ENV_FILE=/path/to/.env.prod
#   POSTGRES_USER=pariseva
#   POSTGRES_DB=pariseva
#   REMOTE_BACKUP_TARGET=backupuser@backup-host:/backups/pariseva

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
INFRA_DIR="$(cd "${SCRIPT_DIR}/.." && pwd)"
REPO_DIR="$(cd "${INFRA_DIR}/.." && pwd)"

COMPOSE_FILE="${COMPOSE_FILE:-${INFRA_DIR}/docker-compose.prod.yml}"
ENV_FILE="${ENV_FILE:-${REPO_DIR}/.env}"
BACKUP_DIR="${BACKUP_DIR:-/var/backups/pariseva}"
RETENTION_DAYS="${RETENTION_DAYS:-14}"

if [[ -f "${ENV_FILE}" ]]; then
  set -a
  # shellcheck disable=SC1090
  source "${ENV_FILE}"
  set +a
fi

POSTGRES_USER="${POSTGRES_USER:-pariseva}"
POSTGRES_DB="${POSTGRES_DB:-pariseva}"

TIMESTAMP="$(date -u +%Y%m%dT%H%M%SZ)"
TARGET_DIR="${BACKUP_DIR}/${TIMESTAMP}"
DB_DUMP_FILE="pariseva-db-${TIMESTAMP}.dump"
UPLOADS_ARCHIVE_FILE="pariseva-uploads-${TIMESTAMP}.tar.gz"

mkdir -p "${TARGET_DIR}"

compose_cmd() {
  if [[ -f "${ENV_FILE}" ]]; then
    docker compose -f "${COMPOSE_FILE}" --env-file "${ENV_FILE}" "$@"
  else
    docker compose -f "${COMPOSE_FILE}" "$@"
  fi
}

compute_sha256() {
  if command -v sha256sum >/dev/null 2>&1; then
    sha256sum "$@"
  else
    shasum -a 256 "$@"
  fi
}

echo "[backup] Starting Pariseva backup at ${TIMESTAMP}"

echo "[backup] Dumping PostgreSQL database '${POSTGRES_DB}' (custom compressed format)..."
compose_cmd exec -T postgres pg_dump \
  -Fc \
  -Z 9 \
  -U "${POSTGRES_USER}" \
  -d "${POSTGRES_DB}" > "${TARGET_DIR}/${DB_DUMP_FILE}"

if [[ ! -s "${TARGET_DIR}/${DB_DUMP_FILE}" ]]; then
  echo "[backup] ERROR: Database dump file is empty: ${TARGET_DIR}/${DB_DUMP_FILE}" >&2
  exit 1
fi

echo "[backup] Verifying pg_dump table of contents..."
compose_cmd exec -T postgres pg_restore --list < "${TARGET_DIR}/${DB_DUMP_FILE}" >/dev/null

echo "[backup] Archiving uploads directory from api container..."
compose_cmd exec -T api sh -c 'mkdir -p /app/apps/api/uploads && tar -czf - -C /app/apps/api uploads' \
  > "${TARGET_DIR}/${UPLOADS_ARCHIVE_FILE}"

if [[ ! -s "${TARGET_DIR}/${UPLOADS_ARCHIVE_FILE}" ]]; then
  echo "[backup] ERROR: Uploads archive is empty: ${TARGET_DIR}/${UPLOADS_ARCHIVE_FILE}" >&2
  exit 1
fi

echo "[backup] Verifying uploads tarball integrity..."
tar -tzf "${TARGET_DIR}/${UPLOADS_ARCHIVE_FILE}" >/dev/null

echo "[backup] Generating SHA-256 checksums..."
(
  cd "${TARGET_DIR}"
  compute_sha256 "${DB_DUMP_FILE}" "${UPLOADS_ARCHIVE_FILE}" > SHA256SUMS
)

ln -sfn "${TARGET_DIR}" "${BACKUP_DIR}/latest"

if [[ -n "${REMOTE_BACKUP_TARGET:-}" ]]; then
  echo "[backup] Syncing backup to remote target '${REMOTE_BACKUP_TARGET}'..."
  rsync -az --delete-delay "${TARGET_DIR}" "${REMOTE_BACKUP_TARGET}/"
fi

echo "[backup] Pruning backups older than ${RETENTION_DAYS} days in ${BACKUP_DIR}..."
find "${BACKUP_DIR}" -mindepth 1 -maxdepth 1 -type d -name '20*' -mtime +"${RETENTION_DAYS}" -exec rm -rf {} +

echo "[backup] Completed successfully: ${TARGET_DIR}"
