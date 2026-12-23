// The version line at the bottom of the inspector shows the version the page is running:
// a renewed session keeps the loaded build and version when the manager code changed.
import assert from "node:assert/strict";
import test from "node:test";

import { addon } from "./helpers.mjs";

const { renewedSession } = await addon("manager/session.ts");

const session = (version, build) => ({
  projectId: "p",
  version,
  session: `s-${version}-${build ?? "none"}`,
  instance: `i-${version}`,
  ...(build === undefined ? {} : { build }),
  capabilities: { write: true },
  readOnly: false,
});

test("which version the line shows after a session renewal (the spec's example table)", () => {
  const rows = [
    // loaded, renewed, line shows, reload asked
    [null, session("1.9.0", "b2"), "1.9.0", false],
    [session("1.8.0", "b1"), session("1.8.0", "b1"), "1.8.0", false],
    [session("1.8.0", "b1"), session("1.9.0", "b2"), "1.8.0", true],
    [session("1.8.0", "b1"), session("1.8.1", "b1"), "1.8.1", false],
    [session("1.8.0"), session("1.9.0", "b2"), "1.9.0", false],
  ];
  for (const [previous, next, shows, reload] of rows) {
    const { session: kept, outdated } = renewedSession(previous, next);
    const label = `${previous?.version ?? "none"}/${previous?.build ?? "none"} → ${next.version}/${next.build ?? "none"}`;
    assert.equal(kept.version, shows, label);
    assert.equal(outdated, reload, label);
  }
});

test("the rest of the renewed session is the server's, and the loaded build is kept as before", () => {
  const loaded = session("1.8.0", "b1");
  const renewed = session("1.9.0", "b2");
  const { session: kept } = renewedSession(loaded, renewed);
  assert.deepEqual(kept, { ...renewed, build: "b1", version: "1.8.0" });
  // Same manager code: the build was already kept before this change; the version is the server's.
  assert.deepEqual(renewedSession(loaded, session("1.8.1", "b1")).session, { ...session("1.8.1", "b1"), build: "b1" });
  // No loaded session: the renewed one as it is.
  assert.deepEqual(renewedSession(null, renewed).session, renewed);
});

test("a page that already asked for a reload keeps its loaded version across further renewals", () => {
  const first = renewedSession(session("1.8.0", "b1"), session("1.9.0", "b2"));
  const second = renewedSession(first.session, session("1.9.0", "b2"));
  assert.equal(second.session.version, "1.8.0");
  assert.equal(second.session.build, "b1");
  assert.equal(second.outdated, true);
});
