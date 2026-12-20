# MIA Brain V2 — Restore Runbook

## Important

A restore is a deliberate database write. This runbook is documentation and a local helper; the GitHub backup workflow never restores or changes a database.

The backup archive contains only the `mia_brain` PostgreSQL schema and its rows. It does not restore Supabase Auth configuration, Storage object bytes, Edge Function secrets, project settings, Realtime configuration, or Supabase Vault/root encryption keys.

## Prerequisites

- A newly created or explicitly selected Supabase target project.
- The encrypted `.tar.gz.gpg` snapshot and its matching `manifest.json` from the private vault repository. The manifest records the exact `ZEEFSEE/ZEE` source branch and commit (`source_code_ref`, `source_code_commit`) used for that backup.
- The independent `BACKUP_ENCRYPTION_PASSPHRASE`.
- PostgreSQL client `psql`, GPG, and `jq`.
- A target database connection string kept in a local environment variable named `RESTORE_DB_URL`.

Never restore into a live project without a reviewed change plan and a fresh pre-restore backup.

## Restore the exact code baseline

Read `source_code_commit` and `source_code_ref` from the backup manifest. Check out that exact commit before reviewing migrations or redeploying functions:

```sh
git clone https://github.com/ZEEFSEE/ZEE.git
cd ZEE
git checkout <source_code_commit>
```

Apply the versioned SQL migrations from `mia/brain-v2/migrations/` only after reviewing their dependency order against the deployment record. This custom directory is not automatically applied by `supabase db push`. Restore the encrypted `mia_brain` snapshot only after the target project is prepared.

## Verify and restore

From a trusted local machine, set the environment variables without placing their values in shell history:

```sh
export RESTORE_DB_URL='postgresql://...'
export RESTORE_TARGET_PROJECT_REF='20-character-target-ref'
export BACKUP_ENCRYPTION_PASSPHRASE='...'
```

Then run:

```sh
bash scripts/mia-brain-v2/restore-from-github-vault.sh /path/to/mia-brain-v2-<timestamp>.tar.gz.gpg /path/to/manifest.json
```

The helper verifies the ciphertext SHA-256 against the manifest, decrypts into a temporary directory, validates the archive, and displays source and target project references without printing connection credentials. It refuses the source project, requires the target reference to appear in the supplied connection string, and requires the operator to type `RESTORE <target-project-ref>` before applying SQL.

The helper uses a single PostgreSQL transaction with `ON_ERROR_STOP`. If any SQL statement fails, the transaction is rolled back.

## Post-restore verification checklist

- Confirm schema `mia_brain` exists and is not exposed through PostgREST unless intentionally configured.
- Compare table names and row counts with the backup manifest/run summary and source evidence.
- Verify RLS, grants, function execute permissions, indexes, constraints, and append-only protections.
- Verify the private chat tables and RPCs remain restricted to the intended service role.
- Redeploy Edge Functions from the versioned source in `mia/brain-v2/functions/`; restore their secrets separately.
- Reconfigure and test the AGNES-only chat path without introducing alternate providers.
- Test login, session continuity, message history, and bounded retrieval.
- Keep the restored project isolated until all checks pass.

## Recovery boundary

A successful SQL restore is not proof of full application recovery. Supabase project configuration, Auth providers, Storage objects, Edge Function secrets, encryption root keys, and external integrations require separate recovery procedures.
