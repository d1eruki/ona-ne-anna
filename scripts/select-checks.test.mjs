import test from "node:test";
import assert from "node:assert/strict";
import { selectChecks, compareRevisions } from "./select-checks.mjs";

test("documentation and selector tests do not publish", () => {
  const plan = selectChecks(["README.md", "scripts/select-checks.test.mjs"]);
  assert.equal(plan.deploy, false);
  assert.equal(plan.build, false);
});

test("unknown paths and unavailable revisions require full coverage", () => {
  for (const plan of [
    selectChecks(["README.md", "unknown"]),
    compareRevisions(""),
  ]) {
    assert.ok(plan.deploy && plan.build);
  }
});
test("version-only changes skip deployment but dependencies do not", () => {
  const pair = (pkg) =>
    ["1", "2"].map((version) => JSON.stringify(pkg(version)));
  const version = (path) =>
    pair((version) =>
      path === "package.json"
        ? { version }
        : { version, packages: { "": { version } } },
    );
  assert.equal(
    selectChecks(["package-lock.json", "package.json"], version).deploy,
    false,
  );
  assert.ok(
    selectChecks(["package.json"], () =>
      pair((v) => ({ dependencies: { vue: v } })),
    ).deploy,
  );
  assert.ok(
    selectChecks(["package-lock.json"], () =>
      pair((v) => ({
        packages: { "": {}, "node_modules/vue": { version: v } },
      })),
    ).deploy,
  );
  assert.ok(selectChecks(["package.json"], () => ["{}", "broken"]).deploy);
});
test("editor labels are separate from published replacements", () => {
  const item = (value, group) =>
    JSON.stringify({
      schemaVersion: 1,
      fields: [
        { key: "title", type: "text", sourceValue: "old", value, group },
      ],
    });
  const plan = selectChecks(["content-manifest.json"], () => [
    item("a", "one"),
    item("a", "two"),
  ]);
  assert.ok(plan.manifest && !plan.deploy);
  for (const [a, b] of [
    ["old", "new"],
    ["new", "old"],
    ["a", "b"],
  ]) {
    assert.ok(
      selectChecks(["content-manifest.json"], () => [item(a), item(b)]).deploy,
    );
  }
});
test("generation alone verifies the manifest, while site changes build", () => {
  const rules = ["scripts/generate-content-manifest.mjs"];
  assert.ok(selectChecks(rules).manifest && !selectChecks(rules).build);
  assert.ok(selectChecks([...rules, "scripts/admin-content.mjs"]).deploy);
});
