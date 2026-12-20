#!/usr/bin/env bash
set -Eeuo pipefail
umask 077

ARCHIVE_PATH="${1:-}"
MANIFEST_PATH="${2:-}"

if [[ -z "$ARCHIVE_PATH" || -z "$MANIFEST_PATH" || ! -f "$ARCHIVE_PATH" || ! -f "$MANIFEST_PATH" ]]; then
  echo "Usage: RESTORE_DB_URL=... BACKUP_ENCRYPTION_PASSPHRASE=... $0 <snapshot.tar.gz.gpg> <manifest.json>" >&2
  exit 2
fi

: "${RESTORE_DB_URL:?Set RESTORE_DB_URL to the intended target database connection string}"
: "${BACKUP_ENCRYPTION_PASSPHRASE:?Set BACKUP_ENCRYPTION_PASSPHRASE outside shell history}"

for cmd in gpg jq sha256sum tar psql; do
  command -v "$cmd" >/dev/null 2>&1 || { echo "Missing required command: $cmd" >&2; exit 2; }
done

EXPECTED_FILE="$(jq -r '.archive_file' "$MANIFEST_PATH")"
EXPECTED_HASH="$(jq -r '.archive_sha256' "$MANIFEST_PATH")"
SOURCE_REF="$(jq -r '.source_project_ref' "$MANIFEST_PATH")"
SCHEMA_SCOPE="$(jq -r '.schema_scope' "$MANIFEST_PATH")"
FORMAT_VERSION="$(jq -r '.format_version' "$MANIFEST_PATH")"

[[ "$(basename "$ARCHIVE_PATH")" == "$EXPECTED_FILE" ]] || { echo "Archive filename does not match manifest." >&2; exit 3; }
[[ "$SCHEMA_SCOPE" == "mia_brain" ]] || { echo "Unexpected schema scope: $SCHEMA_SCOPE" >&2; exit 3; }
[[ "$SOURCE_REF" == "oqhdqdigxugbwblgkknb" && "$FORMAT_VERSION" == "1" ]] || { echo "Unsupported backup source or format." >&2; exit 3; }
[[ "$RESTORE_DB_URL" != *"$SOURCE_REF"* ]] || { echo "Refusing to restore over the source project; use a separate target project." >&2; exit 3; }
ACTUAL_HASH="$(sha256sum "$ARCHIVE_PATH" | awk '{print $1}')"
[[ "$ACTUAL_HASH" == "$EXPECTED_HASH" ]] || { echo "Ciphertext SHA-256 mismatch; refusing restore." >&2; exit 3; }

WORKDIR="$(mktemp -d)"
cleanup() { rm -rf "$WORKDIR"; }
trap cleanup EXIT

printf '%s' "$BACKUP_ENCRYPTION_PASSPHRASE" |
  gpg --batch --yes --pinentry-mode loopback --passphrase-fd 0 --decrypt \
    --output "$WORKDIR/backup.tar.gz" "$ARCHIVE_PATH"

tar -tzf "$WORKDIR/backup.tar.gz" >/dev/null
tar -xzf "$WORKDIR/backup.tar.gz" -C "$WORKDIR"
[[ -s "$WORKDIR/schema.sql" && -s "$WORKDIR/data.sql" ]] || {
  echo "Archive must contain non-empty schema.sql and data.sql." >&2
  exit 4
}

TARGET_HOST="$(printf '%s' "$RESTORE_DB_URL" | sed -E 's#^[^@]*@([^:/]+).*#\\1#')"
echo "Backup source project: $SOURCE_REF"
echo "Restore target host: $TARGET_HOST"
echo "Schema scope: $SCHEMA_SCOPE"
echo "No database changes have been made yet."
read -r -p 'Type RESTORE to apply this backup to the target database: ' CONFIRM
[[ "$CONFIRM" == "RESTORE" ]] || { echo "Cancelled; no database changes made."; exit 0; }

psql --no-psqlrc --single-transaction --set ON_ERROR_STOP=1 \
  --dbname "$RESTORE_DB_URL" \
  --file "$WORKDIR/schema.sql" \
  --file "$WORKDIR/data.sql"

echo "SQL restore completed. Run the post-restore verification checklist before enabling the application."
