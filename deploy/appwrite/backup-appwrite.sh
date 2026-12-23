#!/usr/bin/env bash
# Encrypted daily backup for self-hosted Appwrite 1.8.1 (MariaDB + uploads + config).
#
# Install on host: /opt/appwrite/backup/backup-appwrite.sh (chmod 700)
# Config file:     /opt/appwrite/backup/backup.conf (chmod 600, never in Git)
#
# Security guarantees:
# - Encrypts with an `age` public recipient key only; private key stays offline.
# - Plaintext staging directory is mode 0700 and wiped unconditionally via EXIT trap.
# - Logs contain timestamps, byte sizes, and SHA-256 checksums only — no PII or secrets.

set -euo pipefail
umask 077

CONF_FILE="${CONF_FILE:-/opt/appwrite/backup/backup.conf}"
if [[ ! -f "$CONF_FILE" ]]; then
    echo "[$(date -u +%FT%TZ)] ERROR: missing $CONF_FILE" >&2
    exit 1
fi
# shellcheck source=/dev/null
source "$CONF_FILE"

: "${AGE_RECIPIENT:?AGE_RECIPIENT must be set in backup.conf}"
APPWRITE_DIR="${APPWRITE_DIR:-/opt/appwrite}"
BACKUP_DIR="${BACKUP_DIR:-/var/backups/appwrite}"
UPLOADS_VOLUME="${UPLOADS_VOLUME:-appwrite_appwrite-uploads}"
RETENTION_DAYS="${RETENTION_DAYS:-14}"
SFTP_PORT="${SFTP_PORT:-22}"
SFTP_KEY="${SFTP_KEY:-/opt/appwrite/backup/id_ed25519_backup}"
SFTP_REMOTE_DIR="${SFTP_REMOTE_DIR:-appwrite-backups}"

mkdir -p "$BACKUP_DIR"
chmod 700 "$BACKUP_DIR"

TS="$(date -u +%Y%m%dT%H%M%SZ)"
WORK_DIR="$(mktemp -d "${BACKUP_DIR}/.staging-${TS}-XXXXXX")"
cleanup() {
    local rc=$?
    rm -rf "$WORK_DIR"
    # Any failure after this point (also explicit `exit 1`) reports to the heartbeat monitor.
    if [[ $rc -ne 0 && -n "${HEARTBEAT_URL:-}" ]]; then
        curl -fsS -m 10 -o /dev/null "${HEARTBEAT_URL%/}/fail" || true
    fi
}
trap cleanup EXIT

# Reads KEY=value from .env. Values may be written in quotes (KEY="value");
# the quotes are not part of the value.
env_value() {
    awk -F= -v key="$1" '$1==key {sub(/^[^=]*=/,""); gsub(/\r$/,""); if ($0 ~ /^".*"$/ || $0 ~ /^'"'"'.*'"'"'$/) $0=substr($0,2,length($0)-2); print; exit}' "${APPWRITE_DIR}/.env"
}
DB_USER="$(env_value _APP_DB_USER)"
DB_PASS="$(env_value _APP_DB_PASS)"
DB_NAME="$(env_value _APP_DB_SCHEMA)"
DB_USER="${DB_USER:-user}"
DB_NAME="${DB_NAME:-appwrite}"

echo "[$(date -u +%FT%TZ)] Starting Appwrite backup (${TS})"

# 1. Consistent MariaDB dump (InnoDB single-transaction, no table locks)
docker exec -e "MYSQL_PWD=${DB_PASS}" appwrite-mariadb \
    mariadb-dump -u "${DB_USER}" \
    --single-transaction --quick --routines --triggers --events \
    --databases "${DB_NAME}" | gzip -9 > "${WORK_DIR}/db.sql.gz"

if ! gzip -dc "${WORK_DIR}/db.sql.gz" | tail -n 5 | grep -q "Dump completed"; then
    echo "[$(date -u +%FT%TZ)] ERROR: mariadb-dump did not finish cleanly" >&2
    exit 1
fi

# 2. Uploads volume archive
UPLOADS_MOUNT="$(docker volume inspect -f '{{ .Mountpoint }}' "${UPLOADS_VOLUME}")"
tar -C "${UPLOADS_MOUNT}" -czf "${WORK_DIR}/uploads.tar.gz" .

# 3. Compose + .env (includes _APP_OPENSSL_KEY_V1 — encrypted inside .tar.age)
tar -C "${APPWRITE_DIR}" -czf "${WORK_DIR}/config.tar.gz" docker-compose.yml .env

# 4. Non-PII checksum manifest inside archive
DB_BYTES="$(stat -c '%s' "${WORK_DIR}/db.sql.gz")"
UP_BYTES="$(stat -c '%s' "${WORK_DIR}/uploads.tar.gz")"
DB_SHA="$(sha256sum "${WORK_DIR}/db.sql.gz" | awk '{print $1}')"
UP_SHA="$(sha256sum "${WORK_DIR}/uploads.tar.gz" | awk '{print $1}')"
CFG_SHA="$(sha256sum "${WORK_DIR}/config.tar.gz" | awk '{print $1}')"

cat > "${WORK_DIR}/manifest.json" <<EOF
{
  "timestamp": "${TS}",
  "databaseBytesGz": ${DB_BYTES},
  "databaseSha256": "${DB_SHA}",
  "uploadsBytesGz": ${UP_BYTES},
  "uploadsSha256": "${UP_SHA}",
  "configSha256": "${CFG_SHA}"
}
EOF

# 5. Bundle and encrypt with age public recipient key
ARCHIVE_NAME="appwrite-backup-${TS}.tar.age"
ARCHIVE_PATH="${BACKUP_DIR}/${ARCHIVE_NAME}"
tar -C "${WORK_DIR}" -cf - db.sql.gz uploads.tar.gz config.tar.gz manifest.json \
    | age -r "${AGE_RECIPIENT}" -o "${ARCHIVE_PATH}"

sha256sum "${ARCHIVE_PATH}" > "${ARCHIVE_PATH}.sha256"
ARC_BYTES="$(stat -c '%s' "${ARCHIVE_PATH}")"
ARC_SHA="$(awk '{print $1}' "${ARCHIVE_PATH}.sha256")"

echo "[$(date -u +%FT%TZ)] Encrypted archive ready: ${ARCHIVE_NAME} (${ARC_BYTES} bytes, sha256=${ARC_SHA})"

# 6. Prune local backups older than RETENTION_DAYS
find "${BACKUP_DIR}" -maxdepth 1 -type f -name 'appwrite-backup-*.tar.age*' -mtime "+${RETENTION_DAYS}" -delete

# 7. Optional off-site copy via SFTP
if [[ -n "${SFTP_HOST:-}" && -n "${SFTP_USER:-}" ]]; then
    SFTP_BATCH="${WORK_DIR}/sftp.batch"
    cat > "${SFTP_BATCH}" <<EOF
-mkdir ${SFTP_REMOTE_DIR}
put ${ARCHIVE_PATH} ${SFTP_REMOTE_DIR}/${ARCHIVE_NAME}
put ${ARCHIVE_PATH}.sha256 ${SFTP_REMOTE_DIR}/${ARCHIVE_NAME}.sha256
EOF
    sftp -P "${SFTP_PORT}" \
        -i "${SFTP_KEY}" \
        -o BatchMode=yes \
        -o StrictHostKeyChecking=accept-new \
        -b "${SFTP_BATCH}" \
        "${SFTP_USER}@${SFTP_HOST}" >/dev/null
    echo "[$(date -u +%FT%TZ)] Off-site SFTP upload OK -> ${SFTP_USER}@${SFTP_HOST}:${SFTP_REMOTE_DIR}/${ARCHIVE_NAME}"
fi

# 7b. Optional off-server copy to Cloudflare R2 (S3 API), verified by downloading it again.
# Needs R2_ENDPOINT (jurisdiction buckets use https://<account>.eu.r2.cloudflarestorage.com), R2_BUCKET,
# R2_ACCESS_KEY_ID and R2_SECRET_ACCESS_KEY in backup.conf. Use a token limited to that bucket (Object Read & Write)
# and a bucket lock, so a copy cannot be deleted or overwritten from this server before the retention ends.
# A failed upload or a checksum mismatch fails the whole run (and so the heartbeat).
if [[ -n "${R2_ENDPOINT:-}" && -n "${R2_BUCKET:-}" && -n "${R2_ACCESS_KEY_ID:-}" && -n "${R2_SECRET_ACCESS_KEY:-}" ]]; then
    R2_PREFIX="${R2_PREFIX:-appwrite/}"
    r2_curl() {
        # Credentials go through a config on a pipe, so they never appear in the process list.
        curl -fsS -m 600 --aws-sigv4 "aws:amz:auto:s3" -K <(printf 'user = "%s:%s"\n' "${R2_ACCESS_KEY_ID}" "${R2_SECRET_ACCESS_KEY}") "$@"
    }
    r2_put() { # <local file> <object key>
        r2_curl -H "x-amz-content-sha256: $(sha256sum "$1" | awk '{print $1}')" -T "$1" -o /dev/null "${R2_ENDPOINT%/}/${R2_BUCKET}/$2"
    }
    r2_put "${ARCHIVE_PATH}" "${R2_PREFIX}${ARCHIVE_NAME}"
    r2_put "${ARCHIVE_PATH}.sha256" "${R2_PREFIX}${ARCHIVE_NAME}.sha256"
    r2_curl -o "${WORK_DIR}/r2-check.tar.age" "${R2_ENDPOINT%/}/${R2_BUCKET}/${R2_PREFIX}${ARCHIVE_NAME}"
    R2_SHA="$(sha256sum "${WORK_DIR}/r2-check.tar.age" | awk '{print $1}')"
    if [[ "${R2_SHA}" != "${ARC_SHA}" ]]; then
        echo "[$(date -u +%FT%TZ)] ERROR: R2 copy differs from the local archive" >&2
        exit 1
    fi
    rm -f "${WORK_DIR}/r2-check.tar.age"
    echo "[$(date -u +%FT%TZ)] Off-server copy OK -> R2 ${R2_BUCKET}/${R2_PREFIX}${ARCHIVE_NAME} (downloaded again, sha256 matches)"
else
    echo "[$(date -u +%FT%TZ)] WARN: R2 not configured - no off-server copy" >&2
fi

# 8. Optional push heartbeat
if [[ -n "${HEARTBEAT_URL:-}" ]]; then
    curl -fsS -m 10 "${HEARTBEAT_URL}" >/dev/null || echo "[$(date -u +%FT%TZ)] WARN: heartbeat ping failed" >&2
fi

echo "[$(date -u +%FT%TZ)] Backup completed successfully"
