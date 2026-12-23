#!/usr/bin/env bash
# Writes the Cloudflare R2 settings into backup.conf with hidden input, so the secret never appears
# in chat, logs or shell history. Run it on the server: sudo bash set-r2-credentials.sh
set -euo pipefail
umask 077
CONF="${CONF_FILE:-/opt/appwrite/backup/backup.conf}"
[[ -f "$CONF" ]] || { echo "missing $CONF" >&2; exit 1; }
read -rp "R2 endpoint (https://<account-id>.eu.r2.cloudflarestorage.com): " endpoint
read -rp "Bucket name [rechly-backups]: " bucket; bucket="${bucket:-rechly-backups}"
read -rp "Access Key ID: " key_id
read -rsp "Secret Access Key (hidden): " secret; echo
for v in "$endpoint" "$bucket" "$key_id" "$secret"; do [[ -n "$v" && "$v" != *\"* && "$v" != *$'\n'* ]] || { echo "empty or invalid value" >&2; exit 1; }; done
[[ "$endpoint" == https://*.r2.cloudflarestorage.com ]] || { echo "endpoint must look like https://<account-id>.eu.r2.cloudflarestorage.com" >&2; exit 1; }
cp -p "$CONF" "$CONF.bak-r2-$(date +%Y%m%d%H%M%S)"
tmp="$(mktemp "${CONF}.XXXXXX")"
grep -vE '^(R2_ENDPOINT|R2_BUCKET|R2_PREFIX|R2_ACCESS_KEY_ID|R2_SECRET_ACCESS_KEY)=' "$CONF" > "$tmp"
{
    printf 'R2_ENDPOINT="%s"\n' "$endpoint"
    printf 'R2_BUCKET="%s"\n' "$bucket"
    printf 'R2_PREFIX="appwrite/"\n'
    printf 'R2_ACCESS_KEY_ID="%s"\n' "$key_id"
    printf 'R2_SECRET_ACCESS_KEY="%s"\n' "$secret"
} >> "$tmp"
chmod 600 "$tmp"; mv "$tmp" "$CONF"
echo "Saved to $CONF (mode 600). Nothing was printed or sent anywhere."
