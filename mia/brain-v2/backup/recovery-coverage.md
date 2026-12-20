# MIA Brain V2 — Recovery Coverage Matrix

This matrix defines what GitHub preserves and what must be recovered separately. It deliberately distinguishes versioned source from private runtime records.

| Asset | Recovery source | Included in encrypted database snapshot? | Recovery action |
|---|---|---:|---|
| Eight-brain architecture, data dictionary, event contracts | Public `ZEEFSEE/ZEE` Git history | No | Check out the recorded source commit |
| SQL migrations and schema evolution | `mia/brain-v2/migrations/` in Git | No; source files are versioned separately | Review and apply the approved migrations to a fresh project |
| Edge Function source | `mia/brain-v2/functions/` in Git | No | Redeploy from the recorded source commit |
| Cognitive runtime and adapters | `mia/brain-v2/runtime/` in Git | No | Restore source and run synthetic tests |
| Automated tests and acceptance contracts | `mia/brain-v2/tests/` in Git | No | Run CI and isolated recovery tests |
| Private identity/personality snapshots, relationship facts, memory items, cognitive events and private chat rows stored in `mia_brain` | Private `ZEEFSEE/MIA-BRAIN-VAULT` encrypted snapshots | Yes | Decrypt, verify and restore to a separate project |
| Supabase-managed Auth users/providers and project settings | Separate provider-side configuration/exports | No | Recreate and verify manually |
| Storage object bytes | Supabase Storage export or separate object backup | No | Restore objects and verify bucket policies |
| Edge Function secrets, AGNES credentials, chat password/HMAC secrets | Independent secret manager / secure escrow | No | Re-enter secrets manually; never commit them |
| Supabase Vault secrets, encryption keys, external provider credentials | Independent secret manager / provider recovery | No | Follow provider-specific rotation and recovery |
| Realtime publications, database extensions and project-level configuration | Supabase project configuration | No | Recreate and verify against the deployment record |

## Recovery order

1. Create a separate fresh Supabase project; never restore over the source project.
2. Check out the exact `source_code_commit` recorded in the private snapshot manifest.
3. Review the deployment record and apply the versioned Brain V2 migrations in their documented dependency order. Do not assume the custom `mia/brain-v2/migrations/` folder is automatically applied by `supabase db push`.
4. Recreate required project-level configuration and install supported extensions.
5. Restore the encrypted `mia_brain` schema snapshot using the guarded restore helper.
6. Redeploy Edge Functions from the recorded source commit.
7. Re-enter secrets from the independent secret manager. Do not copy secrets from logs or Git history.
8. Verify schema, table counts, RLS, grants, append-only guards, RPC permissions, AGNES-only chat, authentication, history continuity and read budgets.
9. Keep the restored project isolated until the full checklist passes.

## Recovery objectives and limitations

- **RPO:** manual-backup model; potential data loss is everything written after the most recent successful snapshot. There is no automatic backup schedule.
- **RTO:** not yet measured; it depends on project provisioning, migration review, snapshot size, secret restoration and end-to-end verification.
- **Restore proof:** a successful decrypt or SQL import is not a successful application recovery. A separate-project restore rehearsal is required.
- **Historical gap:** backups cannot recreate legacy records that were already lost before the first successful snapshot. Search surviving Git history and other archives separately; never fabricate missing memories.
- **Privacy boundary:** public Git stores source and privacy-reviewed architecture only. Personal memory records and encrypted snapshots stay in the private vault.
