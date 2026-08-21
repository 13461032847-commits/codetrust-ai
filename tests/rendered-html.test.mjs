import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const root = new URL("../", import.meta.url);

test("builds the complete six-step CodeTrust workflow", async () => {
  const [page, api, layout] = await Promise.all([
    readFile(new URL("app/page.tsx", root), "utf8"),
    readFile(new URL("app/api.ts", root), "utf8"),
    readFile(new URL("app/layout.tsx", root), "utf8"),
  ]);

  for (const screen of ["Task Request", "Change Summary", "Risk Assessment", "Explanation Trail", "Permission Control", "Approval Workflow"]) {
    assert.match(page, new RegExp(screen));
  }
  assert.match(page, /createApproval/);
  assert.match(page, /downloadJson/);
  assert.match(page, /Ask the agent/);
  assert.match(api, /local-demo-analysis/);
  assert.match(api, /localStorage/);
  assert.match(api, /knowledge\/upload/);
  assert.match(page, /Knowledge base/);
  assert.match(page, /\.md,\.txt,\.pdf,\.docx/);
  assert.match(layout, /CodeTrust AI/);
});

test("keeps backend and local-demo fallbacks connected", async () => {
  const api = await readFile(new URL("app/api.ts", root), "utf8");
  assert.match(api, /POST|method: "POST"/);
  assert.match(api, /\/analysis/);
  assert.match(api, /\/approvals/);
  assert.match(api, /catch/);
});
