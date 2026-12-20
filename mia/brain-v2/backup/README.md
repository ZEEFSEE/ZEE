# MIA Brain V2 — GitHub Backup

## Security boundary

The source repository `ZEEFSEE/ZEE` is currently public. It may contain architecture, SQL migrations, runtime code, tests, and recovery documentation, but **must never contain plaintext personal data or encrypted database snapshots**.

Database snapshots are written only to a separate **private** repository: `ZEEFSEE/MIA-BRAIN-VAULT`. The workflow template is stored here as documentation and must be installed and run inside that private vault repository. It refuses to run outside the named private repository.

## Operating model

- Manual `workflow_dispatch` only. No cron, polling, heartbeat, or background worker is added.
- Backup scope: PostgreSQL schema and data in the `mia_brain` schema of the explicitly guarded Brain V2 project `oqhdqdigxugbwblgkknb`.
- Schema and data dumps are packed and encrypted with GPG AES-256 before being committed.
- The workflow decrypts a temporary verification copy and checks the archive before saving ciphertext.
- The public source repository receives no dump, ciphertext, credential, or personal record.
- Existing migration files and Edge Function source remain the code-level recovery source.

## Required GitHub configuration

1. Create a separate private repository named `ZEEFSEE/MIA-BRAIN-VAULT`, with a default branch (for example `main`). Do not make it public.
2. Copy `mia/brain-v2/backup/workflow-template.yml` from the source repository into the private vault as `.github/workflows/mia-brain-v2-backup.yml`.
3. In **the private vault repository** → Settings → Secrets and variables → Actions, add:

| Name | Type | Purpose |
|---|---|---|
| `SUPABASE_DB_URL` | Secret | Session-pooler connection string for Brain V2 project `oqhdqdigxugbwblgkknb` |
| `BACKUP_ENCRYPTION_PASSPHRASE` | Secret | Strong, unique backup encryption passphrase |

The workflow uses its repository-scoped `GITHUB_TOKEN` to commit encrypted snapshots into the same private vault. No cross-repository token is required. Never paste credentials into chat or commit them to either repository.

## Run a backup

1. Open Actions in `ZEEFSEE/MIA-BRAIN-VAULT` → **MIA Brain V2 — Manual Encrypted Backup**.
2. Choose Run workflow.
3. Enter the exact confirmation value `oqhdqdigxugbwblgkknb`.
4. Keep the default source branch `mia-brain-v2-foundation` unless you intentionally need another source branch.\n5. Review the run summary and confirm the encrypted snapshot and manifest were committed to the private vault. The manifest pins the exact source commit used for recovery.

The workflow intentionally has no scheduled trigger. Run it after meaningful memory milestones, schema changes, or before infrastructure changes.

## Scope and limitations

This logical dump covers the `mia_brain` PostgreSQL schema only. It does not by itself export Supabase Auth users/settings, Storage object bytes, Edge Function deployment configuration or secrets, Realtime settings, project settings, or Supabase Vault/root encryption keys. Edge Function source and SQL migrations are versioned in this source repository; runtime secrets must be backed up separately in a secure password manager or equivalent secret escrow.

This backup can preserve only records that exist in the target database at backup time. It cannot reconstruct historical records already deleted from an unavailable former Supabase project unless those records exist in another surviving source.

See [recovery-coverage.md](./recovery-coverage.md) for the full asset boundary and [restore-runbook.md](./restore-runbook.md) before attempting recovery.
