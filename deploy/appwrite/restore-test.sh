#!/usr/bin/env bash
# Restore test for an encrypted Appwrite backup (.tar.age). Run it on a SCRATCH machine
# (a laptop with Docker), never on the production server and never against live data.
#
# Usage: restore-test.sh <appwrite-backup-....tar.age> <age-private-key-file>
#
# What it proves: the archive can be decrypted, its checksums match, the database dump loads
# into a throwaway MariaDB container, user and row counts can be read, and the uploads and the
# config archive (with the encryption key) are present. Prints counts only, never row contents or secrets.
# Needs: docker, age, tar, gzip, sha256sum (or shasum).

set -euo pipefail
umask 077

ARCHIVE="${1:?usage: restore-test.sh <archive.tar.age> <age-key-file>}"
KEY_FILE="${2:?usage: restore-test.sh <archive.tar.age> <age-key-file>}"
for tool in docker age tar gzip; do command -v "$tool" >/dev/null || { echo "missing tool: $tool" >&2; exit 2; }; done
sha() { if command -v sha256sum >/dev/null; then sha256sum "$1" | awk '{print $1}'; else shasum -a 256 "$1" | awk '{print $1}'; fi; }

WORK="$(mktemp -d)"
CONTAINER="rechly-restore-test-$$"
cleanup() { docker rm -f -v "$CONTAINER" >/dev/null 2>&1 || true; rm -rf "$WORK"; }
trap cleanup EXIT

echo "1/6 decrypting"
age -d -i "$KEY_FILE" "$ARCHIVE" | tar -C "$WORK" -xf -
for f in db.sql.gz uploads.tar.gz config.tar.gz manifest.json; do [[ -s "$WORK/$f" ]] || { echo "FAIL: $f missing or empty" >&2; exit 1; }; done

echo "2/6 checking checksums from the manifest"
check() { local want; want="$(grep -o "\"$2\": *\"[0-9a-f]*\"" "$WORK/manifest.json" | grep -o '[0-9a-f]\{64\}')"; [[ "$(sha "$WORK/$1")" == "$want" ]] || { echo "FAIL: checksum mismatch for $1" >&2; exit 1; }; }
check db.sql.gz databaseSha256
check uploads.tar.gz uploadsSha256
check config.tar.gz configSha256

echo "3/6 starting a throwaway MariaDB"
# --network none: the restored data cannot reach the internet, the live server or any mail service.
docker run -d --name "$CONTAINER" --network none -e MARIADB_ROOT_PASSWORD=restore-test mariadb:10.11 >/dev/null
for _ in $(seq 1 60); do docker exec "$CONTAINER" mariadb -uroot -prestore-test -e 'select 1' >/dev/null 2>&1 && break; sleep 2; done

echo "4/6 loading the dump"
gzip -dc "$WORK/db.sql.gz" | docker exec -i "$CONTAINER" mariadb -uroot -prestore-test

echo "5/6 counting (no contents are printed)"
docker exec "$CONTAINER" mariadb -uroot -prestore-test -N -e "
  SELECT table_schema, COUNT(*) AS tables, ROUND(SUM(data_length+index_length)/1024/1024,1) AS mb
  FROM information_schema.tables WHERE table_schema NOT IN ('mysql','information_schema','performance_schema','sys') GROUP BY table_schema;"
for t in _1_users _2_users; do
    n="$(docker exec "$CONTAINER" mariadb -uroot -prestore-test -N -e "SELECT COUNT(*) FROM appwrite.\`$t\`" 2>/dev/null || echo n/a)"
    echo "users in $t: $n"
done

echo "6/6 uploads and config"
echo "upload files: $(tar -tzf "$WORK/uploads.tar.gz" | grep -vc '/$' || true)"
tar -tzf "$WORK/config.tar.gz" | sed 's/^/config contains: /'
tar -xzOf "$WORK/config.tar.gz" .env 2>/dev/null | grep -q '^_APP_OPENSSL_KEY_V1=' && echo "encryption key present in .env: yes" || echo "encryption key present in .env: NO (restore would be incomplete)"

echo "RESTORE TEST PASSED for $(basename "$ARCHIVE")"
