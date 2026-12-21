import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (name) => readFileSync(new URL("../" + name, import.meta.url), "utf8");

test("direction comparison offers greyscale and records both reference states", () => {
  const html = read("assets/direction-comparison.template.html");
  assert.match(html, /href="#no-color"/);
  assert.match(html, /:target[^{]*\{[^}]*grayscale\(/);
  assert.match(read("assets/DESIGN_DIRECTION.template.md"), /## Reference Screen/);
  const direction = read("references/design-direction.md");
  for (const suffix of ["-rest.png", "-open.png", "V15 is not applicable"]) assert.ok(direction.includes(suffix));
});

test("the three UI modes route matching evidence to local specialists under the mode's limits", () => {
  const lists = read("references/reading-list.md");
  for (const mode of ["build", "review", "fix"]) {
    assert.match(lists.split("## " + mode + "\n")[1].split("\n## ")[0], /acceptance\.md/);
  }
  const checks = read("references/acceptance.md");
  for (const skill of ["ui-pixel-alignment", "ui-visual-parity", "cross-platform-parity"]) {
    assert.ok(checks.includes(skill) && read("references/skill-routing.md").includes(skill));
  }
  assert.match(checks, /In `review` never edit UI/);
  assert.match(checks, /Missing profile, pack or platform render .*unverified/);
  assert.match(checks, /selected IDs only/);
});
