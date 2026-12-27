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
test("locale, media and template changes validate and build", () => {
  for (const path of [
    "src/locales/ru.json",
    "src/locales/en.json",
    "src/content/media.json",
    "scripts/admin-content.mjs",
    "index.html",
  ]) {
    const result = selectChecks([path]);
    assert.ok(result.manifest && result.build && result.deploy, path);
  }
});
