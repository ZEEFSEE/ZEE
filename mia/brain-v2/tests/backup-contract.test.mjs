import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const workflow = readFileSync(new URL("../backup/workflow-template.yml", import.meta.url), "utf8");
const restore = readFileSync(new URL("../../../scripts/mia-brain-v2/restore-from-github-vault.sh", import.meta.url), "utf8");
const runbook = readFileSync(new URL("../backup/restore-runbook.md", import.meta.url), "utf8");
const manifest = JSON.parse(readFileSync(new URL("../backup/manifest.schema.json", import.meta.url), "utf8"));

test("backup is manual-only and has no scheduled or polling trigger", () => {
  assert.match(workflow, /workflow_dispatch:/);
  assert.doesNotMatch(workflow, /^\s*(cron:|schedule:)/m);
  assert.doesNotMatch(workflow, /polling|heartbeat|while true/i);
});

test("backup fails closed outside the exact private vault repository", () => {
  assert.match(workflow, /github\.repository == 'ZEEFSEE\/MIA-BRAIN-VAULT'/);
  assert.match(workflow, /github\.repository_visibility == 'private'/);
  assert.match(workflow, /permissions:\n\s+contents: write/);
});

test("backup is scoped to the approved Brain V2 project and private schema", () => {
  assert.match(workflow, /oqhdqdigxugbwblgkknb/);
  assert.match(workflow, /--schema mia_brain/);
  assert.match(workflow, /--remote=/);\n  assert.match(workflow, /git ls-remote https:\/\/github.com\/ZEEFSEE\/ZEE.git/);\n  assert.match(workflow, /source_code_commit:\$source_commit/);
});

test("only encrypted archive and non-sensitive manifest are committed", () => {
  assert.match(workflow, /--cipher-algo AES256/);
  assert.match(workflow, /gpg .*--decrypt/s);
  assert.match(workflow, /git add "\$DEST\//);
  assert.match(workflow, /manifest\.json/);
  assert.match(workflow, /rm -rf "\$RUNNER_TEMP\/mia-brain-backup"/);
});

test("manifest pins the source project, schema, archive digest and format", () => {
  assert.equal(manifest.properties.source_project_ref.const, "oqhdqdigxugbwblgkknb");
  assert.equal(manifest.properties.schema_scope.const, "mia_brain");
  assert.match(manifest.properties.archive_sha256.pattern, /64/);
  assert.equal(manifest.properties.format_version.const, 1);\n  assert.match(manifest.properties.source_code_commit.pattern, /40/);
});

test("restore refuses source-project overwrite and requires exact target confirmation", () => {
  assert.match(restore, /RESTORE_TARGET_PROJECT_REF/);\n  assert.match(restore, /SOURCE_CODE_COMMIT/);
  assert.match(restore, /\$RESTORE_TARGET_PROJECT_REF" != "\$SOURCE_REF/);
  assert.match(restore, /RESTORE \$RESTORE_TARGET_PROJECT_REF/);
  assert.doesNotMatch(restore, /echo .*RESTORE_DB_URL/);
});

test("restore documentation requires a separate target and explicit confirmation", () => {
  assert.match(runbook, /fresh pre-restore backup/i);
  assert.match(runbook, /RESTORE/);
  assert.match(runbook, /target project/i);
});
