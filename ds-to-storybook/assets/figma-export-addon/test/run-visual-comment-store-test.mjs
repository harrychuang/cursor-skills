import assert from "node:assert/strict";
import { mkdtemp, readFile, readdir, rm, writeFile, mkdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createVisualCommentStore } from "../dist/visual-comment-store.js";

const root = await mkdtemp(join(tmpdir(), "sbfx-comments-"));
const png = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=";
const pngBytes = Buffer.from(png.split(",")[1], "base64");
const differentBytes = Buffer.from(pngBytes);
differentBytes[differentBytes.length - 10] ^= 1;
const differentPng = `data:image/png;base64,${differentBytes.toString("base64")}`;

function request(clientRequestId, body = "Adjust this spacing", dataUrl = png) {
  return {
    clientRequestId,
    authorName: "Mina",
    body,
    story: {
      id: "components-button--primary",
      title: "Components/Button",
      name: "Primary",
      url: "http://localhost:6006/?path=/story/components-button--primary",
      routeId: "/overview",
      stateId: "modal-open",
    },
    pin: { xRatio: 0.43, yRatio: 0.61 },
    viewport: { width: 390, height: 844, devicePixelRatio: 2, scrollX: 0, scrollY: 0 },
    capture: { dataUrl, mimeType: "image/png", width: 1, height: 1, cssWidth: 390, cssHeight: 844 },
  };
}

try {
  const legacyStatusPath = join(root, "design-system/figma-export-review-status.json");
  await mkdir(join(root, "design-system"), { recursive: true });
  await writeFile(legacyStatusPath, '{"version":1,"stories":{"demo":{"notes":"keep me"}}}\n');

  const store = createVisualCommentStore({ cwd: root });
  const started = await store.startMeeting("Weekly design review");
  const meetingId = started.meeting.session.id;
  const [first, second] = await Promise.all([
    store.createComment(meetingId, request("request-1")),
    store.createComment(meetingId, request("request-2", "Align the label")),
  ]);
  assert.equal(first.comment.authorName, "Mina");
  assert.notEqual(first.comment.id, second.comment.id);
  assert.equal((await store.getMeeting(meetingId)).comments.length, 2, "parallel writes are serialized");

  const replay = await store.createComment(meetingId, request("request-1"));
  assert.equal(replay.replay, true);
  assert.equal((await store.getMeeting(meetingId)).comments.length, 2);
  await assert.rejects(
    () => store.createComment(meetingId, request("request-1", "different")),
    (error) => error.code === "CONFLICT" && error.statusCode === 409,
  );

  const restarted = createVisualCommentStore({ cwd: root });
  assert.equal((await restarted.getState()).activeSessionId, meetingId);
  assert.equal((await restarted.getMeeting(meetingId)).comments.length, 2);
  const overview = await restarted.getOverview("components-button--primary");
  assert.equal(overview.comments.length, 2);
  assert.equal(overview.comments[0].resolvedAt ?? null, null, "legacy comments default to Open");
  assert.equal(overview.activeSession.captureCount, 2);
  assert.equal(overview.activeSession.commentCount, 2);
  assert.deepEqual(overview.recentSessions, [], "active meeting is not duplicated in closed history");
  assert.deepEqual(
    overview.comments.map((comment) => comment.state),
    [
      { routeId: "/overview", stateId: "modal-open" },
      { routeId: "/overview", stateId: "modal-open" },
    ],
    "overview derives each comment's recorded route and state from its capture",
  );
  assert.equal(
    overview.activeProjectRelativeSessionPath,
    `design-system/figma-export-review/sessions/${meetingId}`,
    "overview exposes the active session path relative to the project root",
  );
  assert.ok(
    (await restarted.getMeeting(meetingId)).comments.every((comment) => !("state" in comment)),
    "the derived state is never persisted to meeting.json",
  );

  const immutableCommentFields = {
    authorName: first.comment.authorName,
    body: first.comment.body,
    captureId: first.comment.captureId,
    createdAt: first.comment.createdAt,
    pin: first.comment.pin,
  };
  const completed = await restarted.resolveComment(meetingId, first.comment.id, true);
  assert.ok(completed.comment.resolvedAt, "Complete stores a server timestamp");
  assert.deepEqual(
    {
      authorName: completed.comment.authorName,
      body: completed.comment.body,
      captureId: completed.comment.captureId,
      createdAt: completed.comment.createdAt,
      pin: completed.comment.pin,
    },
    immutableCommentFields,
    "resolving does not rewrite immutable comment content",
  );
  const repeatedComplete = await restarted.resolveComment(meetingId, first.comment.id, true);
  assert.equal(
    repeatedComplete.comment.resolvedAt,
    completed.comment.resolvedAt,
    "repeated Complete preserves the original timestamp",
  );
  const reopened = await restarted.resolveComment(meetingId, first.comment.id, false);
  assert.equal(reopened.comment.resolvedAt ?? null, null, "Reopen clears resolved state");
  const beforeBodyEditMeeting = await restarted.getMeeting(meetingId);
  const beforeBodyEditCapture = structuredClone(
    beforeBodyEditMeeting.captures[first.comment.captureId],
  );
  const edited = await restarted.updateCommentBody(
    meetingId,
    first.comment.id,
    "  Align the primary label  ",
  );
  assert.equal(edited.comment.body, "Align the primary label");
  assert.deepEqual(
    {
      authorName: edited.comment.authorName,
      captureId: edited.comment.captureId,
      createdAt: edited.comment.createdAt,
      pin: edited.comment.pin,
      resolvedAt: edited.comment.resolvedAt ?? null,
    },
    {
      authorName: first.comment.authorName,
      captureId: first.comment.captureId,
      createdAt: first.comment.createdAt,
      pin: first.comment.pin,
      resolvedAt: null,
    },
    "body editing preserves comment evidence metadata",
  );
  assert.deepEqual(
    edited.meeting.captures[first.comment.captureId],
    beforeBodyEditCapture,
    "body editing preserves capture and image metadata",
  );
  assert.equal(edited.reportStale, false);
  assert.match(
    await readFile(
      join(root, "design-system/figma-export-review/sessions", meetingId, "index.html"),
      "utf8",
    ),
    /Align the primary label/,
    "body editing regenerates the session report",
  );
  const beforeDetailsEdit = await restarted.getMeeting(meetingId);
  const beforeDetailsCapture = structuredClone(
    beforeDetailsEdit.captures[first.comment.captureId],
  );
  const detailsEdited = await restarted.updateCommentDetails(
    meetingId,
    first.comment.id,
    {
      body: "  Align the label and point  ",
      pin: { xRatio: 0.62, yRatio: 0.74 },
    },
  );
  assert.equal(detailsEdited.comment.body, "Align the label and point");
  assert.deepEqual(detailsEdited.comment.pin, { xRatio: 0.62, yRatio: 0.74 });
  assert.deepEqual(
    {
      authorName: detailsEdited.comment.authorName,
      captureId: detailsEdited.comment.captureId,
      createdAt: detailsEdited.comment.createdAt,
      resolvedAt: detailsEdited.comment.resolvedAt ?? null,
    },
    {
      authorName: first.comment.authorName,
      captureId: first.comment.captureId,
      createdAt: first.comment.createdAt,
      resolvedAt: null,
    },
    "atomic body and point editing preserves comment evidence metadata",
  );
  assert.deepEqual(
    detailsEdited.meeting.captures[first.comment.captureId],
    beforeDetailsCapture,
    "atomic body and point editing preserves capture and image metadata",
  );
  const pinOnlyEdited = await restarted.updateCommentDetails(
    meetingId,
    first.comment.id,
    { pin: { xRatio: 0.18, yRatio: 0.29 } },
  );
  assert.equal(pinOnlyEdited.comment.body, "Align the label and point");
  assert.deepEqual(pinOnlyEdited.comment.pin, { xRatio: 0.18, yRatio: 0.29 });
  assert.match(
    await readFile(
      join(root, "design-system/figma-export-review/sessions", meetingId, "index.html"),
      "utf8",
    ),
    /data-comment-edit-pin[^>]*style="left:18%;top:29%"/,
    "saved point editing regenerates the report with the new canonical pin",
  );
  const beforeInvalidDetails = structuredClone(
    (await restarted.getMeeting(meetingId)).comments.find(
      (entry) => entry.id === first.comment.id,
    ),
  );
  for (const invalidPatch of [
    {},
    { body: "Valid body", pin: { xRatio: 1.01, yRatio: 0.5 } },
    { body: "Valid body", pin: { xRatio: Number.NaN, yRatio: 0.5 } },
  ]) {
    await assert.rejects(
      () => restarted.updateCommentDetails(meetingId, first.comment.id, invalidPatch),
      (error) => error.code === "INVALID" && error.statusCode === 400,
    );
    assert.deepEqual(
      (await restarted.getMeeting(meetingId)).comments.find(
        (entry) => entry.id === first.comment.id,
      ),
      beforeInvalidDetails,
      "invalid detail edit never partially writes a valid body",
    );
  }
  for (const invalidBody of ["   ", "x".repeat(2001)]) {
    await assert.rejects(
      () => restarted.updateCommentBody(meetingId, first.comment.id, invalidBody),
      (error) => error.code === "INVALID" && error.statusCode === 400,
    );
  }
  assert.equal(
    (await restarted.getMeeting(meetingId)).comments.find(
      (entry) => entry.id === first.comment.id,
    ).body,
    "Align the label and point",
    "invalid edits preserve the canonical body",
  );
  await assert.rejects(
    () => restarted.updateCommentBody(meetingId, "missing-comment", "Missing"),
    (error) => error.code === "NOT_FOUND" && error.statusCode === 404,
  );
  await assert.rejects(
    () => restarted.resolveComment(meetingId, "missing-comment", true),
    (error) => error.code === "NOT_FOUND" && error.statusCode === 404,
  );
  await assert.rejects(
    () => restarted.deleteComment(meetingId, "missing-comment"),
    (error) => error.code === "NOT_FOUND" && error.statusCode === 404,
  );

  const canonical = await readFile(
    join(root, "design-system/figma-export-review/sessions", meetingId, "meeting.json"),
    "utf8",
  );
  assert.doesNotMatch(canonical, /data:image/);
  assert.match(canonical, /assets\/[a-f0-9]{64}\.png/);
  const generatedReport = await readFile(
    join(root, "design-system/figma-export-review/sessions", meetingId, "index.html"),
    "utf8",
  );
  assert.match(
    generatedReport,
    new RegExp(`"projectRelativePath":"design-system/figma-export-review/sessions/${meetingId}/assets/[a-f0-9]{64}\\.png"`),
    "default report receives a repository-root-relative screenshot path",
  );
  assert.doesNotMatch(generatedReport, new RegExp(root.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
  assert.equal(await readFile(legacyStatusPath, "utf8"), '{"version":1,"stories":{"demo":{"notes":"keep me"}}}\n');

  const countBeforeInvalid = (await restarted.getMeeting(meetingId)).comments.length;
  await assert.rejects(
    () => restarted.createComment(meetingId, { ...request("bad-pin"), pin: { xRatio: Number.NaN, yRatio: 0 } }),
    (error) => error.statusCode === 400,
  );
  await assert.rejects(
    () => restarted.createComment(meetingId, { ...request("bad-mime"), capture: { ...request("x").capture, mimeType: "image/webp" } }),
    (error) => error.statusCode === 400,
  );
  await assert.rejects(
    () => restarted.createComment(meetingId, { ...request("bad-author"), authorName: "a".repeat(81) }),
    (error) => error.statusCode === 400,
  );
  assert.equal((await restarted.getMeeting(meetingId)).comments.length, countBeforeInvalid);

  await restarted.closeMeeting(meetingId);
  await assert.rejects(
    () => restarted.createComment(meetingId, request("request-3")),
    (error) => error.code === "CLOSED" && error.statusCode === 409,
  );
  const closedComplete = await restarted.resolveComment(meetingId, first.comment.id, true);
  assert.ok(closedComplete.comment.resolvedAt, "closed meeting comments remain maintainable");
  assert.ok(closedComplete.meeting.session.closedAt, "resolving does not reopen the meeting");
  const closedEdited = await restarted.updateCommentDetails(
    meetingId,
    first.comment.id,
    {
      body: "Closed review label",
      pin: { xRatio: 0.36, yRatio: 0.58 },
    },
  );
  assert.equal(closedEdited.comment.body, "Closed review label");
  assert.deepEqual(closedEdited.comment.pin, { xRatio: 0.36, yRatio: 0.58 });
  assert.equal(
    closedEdited.comment.resolvedAt,
    closedComplete.comment.resolvedAt,
    "closed meeting body editing preserves resolved state",
  );
  assert.equal(
    closedEdited.meeting.session.closedAt,
    closedComplete.meeting.session.closedAt,
    "closed meeting body editing does not reopen the meeting",
  );

  const secondCaptureId = second.comment.captureId;
  const secondAssetPath = (await restarted.getMeeting(meetingId)).captures[secondCaptureId].image.path;
  const deleted = await restarted.deleteComment(meetingId, second.comment.id);
  assert.equal(deleted.deletedCommentId, second.comment.id);
  assert.equal(deleted.deletedCaptureId, secondCaptureId);
  assert.equal(deleted.deletedAssetPath, null, "shared image asset is not reported as deleted");
  const afterDelete = await restarted.getMeeting(meetingId);
  assert.equal(afterDelete.comments.length, 1, "Delete removes only one comment");
  assert.equal(Object.keys(afterDelete.captures).length, 1, "Delete removes its unreferenced capture record");
  assert.equal(afterDelete.captures[secondCaptureId], undefined, "the deleted comment's capture is removed");
  assert.ok(
    (await readFile(join(root, "design-system/figma-export-review/sessions", meetingId, secondAssetPath))).length > 0,
    "Delete preserves an image asset still referenced by another capture",
  );
  const nextMeeting = await restarted.startMeeting("Next review");
  const historyOverview = await restarted.getOverview();
  assert.equal(historyOverview.activeSession.id, nextMeeting.meeting.session.id);
  assert.equal(historyOverview.activeSession.captureCount, 0);
  assert.equal(historyOverview.activeSession.commentCount, 0);
  assert.equal(historyOverview.recentSessions[0].id, meetingId);
  assert.equal(historyOverview.recentSessions[0].captureCount, 1);
  assert.equal(historyOverview.recentSessions[0].commentCount, 1);
  assert.ok(historyOverview.recentSessions[0].closedAt);
  assert.equal((await restarted.getMeeting(meetingId)).version, 1, "existing storage schema remains version 1");
  assert.match(
    await readFile(join(root, "design-system/figma-export-review/index.html"), "utf8"),
    /Visual review meetings/,
  );

  const budgetRoot = await mkdtemp(join(tmpdir(), "sbfx-comments-budget-"));
  try {
    const budgetStore = createVisualCommentStore({
      cwd: budgetRoot,
      limits: { maxSessionAssetsBytes: pngBytes.length },
    });
    const budgetMeeting = (await budgetStore.startMeeting("Budget")).meeting.session.id;
    await budgetStore.createComment(budgetMeeting, request("budget-1"));
    const before = await budgetStore.getMeeting(budgetMeeting);
    await assert.rejects(
      () => budgetStore.createComment(budgetMeeting, request("budget-2", "new", differentPng)),
      (error) => error.statusCode === 413,
    );
    assert.equal((await budgetStore.getMeeting(budgetMeeting)).comments.length, before.comments.length);
    assert.equal(
      (await readdir(join(budgetRoot, "design-system/figma-export-review/sessions", budgetMeeting, "assets"))).length,
      1,
      "budget failure leaves no orphan asset",
    );
  } finally {
    await rm(budgetRoot, { recursive: true, force: true });
  }

  const staleRoot = await mkdtemp(join(tmpdir(), "sbfx-comments-stale-"));
  try {
    let failReports = true;
    const staleStore = createVisualCommentStore({
      cwd: staleRoot,
      reportRenderer: {
        index: () => {
          if (failReports) throw new Error("report failure");
          return "index repaired";
        },
        meeting: () => "meeting repaired",
      },
    });
    const staleStart = await staleStore.startMeeting("Stale report");
    assert.equal(staleStart.reportStale, true);
    failReports = false;
    const repaired = await staleStore.createComment(staleStart.meeting.session.id, request("repair-1"));
    assert.equal(repaired.reportStale, false);
    assert.equal(
      await readFile(join(staleRoot, "design-system/figma-export-review/index.html"), "utf8"),
      "index repaired",
    );
  } finally {
    await rm(staleRoot, { recursive: true, force: true });
  }

  const externalProjectRoot = await mkdtemp(join(tmpdir(), "sbfx-comments-project-"));
  const externalCommentsRoot = await mkdtemp(join(tmpdir(), "sbfx-comments-external-"));
  try {
    const externalStore = createVisualCommentStore({
      cwd: externalProjectRoot,
      commentsDir: externalCommentsRoot,
    });
    const externalMeeting = (await externalStore.startMeeting("External evidence")).meeting.session.id;
    await externalStore.createComment(externalMeeting, request("external-1"));
    const externalReport = await readFile(
      join(externalCommentsRoot, "sessions", externalMeeting, "index.html"),
      "utf8",
    );
    assert.match(
      externalReport,
      /"projectRelativePath":null/,
      "reports outside the project mark the project-relative path unavailable",
    );
    assert.doesNotMatch(
      externalReport,
      new RegExp(externalCommentsRoot.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")),
      "external absolute host paths are not embedded in reports",
    );
    assert.equal((await externalStore.getMeeting(externalMeeting)).version, 1);
    assert.equal(
      (await externalStore.getOverview()).activeProjectRelativeSessionPath,
      null,
      "a session outside the project root has no project-relative path",
    );
    const externalStoryOverview = await externalStore.getOverview("components-button--primary");
    assert.ok(
      externalStoryOverview.meetings.length > 0 &&
        externalStoryOverview.meetings.every((meeting) => meeting.projectRelativeSessionPath === null),
      "every meeting row outside the project root has no project-relative path",
    );
  } finally {
    await rm(externalProjectRoot, { recursive: true, force: true });
    await rm(externalCommentsRoot, { recursive: true, force: true });
  }

  const ordinalRoot = await mkdtemp(join(tmpdir(), "sbfx-comments-ordinals-"));
  try {
    const ordinalStore = createVisualCommentStore({ cwd: ordinalRoot });
    const ordinalMeeting = (await ordinalStore.startMeeting("Ordinal review")).meeting.session.id;
    const alpha = await ordinalStore.createComment(
      ordinalMeeting,
      request("ordinal-alpha", "Alpha comment"),
    );
    const betaRequest = request("ordinal-beta", "Beta comment");
    betaRequest.story = { ...betaRequest.story, id: "components-card--beta" };
    betaRequest.pin = { xRatio: 0.25, yRatio: 0.75 };
    const beta = await ordinalStore.createComment(ordinalMeeting, betaRequest);
    const gammaRequest = request("ordinal-gamma", "Gamma comment");
    gammaRequest.story = { ...gammaRequest.story, id: "components-card--beta" };
    gammaRequest.pin = { xRatio: 0.6, yRatio: 0.4 };
    await ordinalStore.createComment(ordinalMeeting, gammaRequest);

    const statelessRequest = request("ordinal-stateless", "Stateless comment");
    statelessRequest.story = { id: "components-plain--default", title: "Components/Plain", name: "Default" };
    await ordinalStore.createComment(ordinalMeeting, statelessRequest);
    assert.deepEqual(
      (await ordinalStore.getOverview("components-plain--default")).comments.map(
        (comment) => comment.state,
      ),
      [{}],
      "a comment without a recorded route or state has an empty derived state",
    );
    assert.deepEqual(
      (await ordinalStore.getOverview("components-plain--default")).activeTracking,
      { open: 0, total: 0 },
      "a meeting without tracking comments counts none",
    );
    const trackingOpenRequest = request("ordinal-tracking-open", "Tracking open comment");
    trackingOpenRequest.kind = "tracking";
    trackingOpenRequest.story = { ...trackingOpenRequest.story, id: "components-card--beta" };
    const trackingOpen = await ordinalStore.createComment(ordinalMeeting, trackingOpenRequest);
    const trackingDoneRequest = request("ordinal-tracking-done", "Tracking completed comment");
    trackingDoneRequest.kind = "tracking";
    const trackingDone = await ordinalStore.createComment(ordinalMeeting, trackingDoneRequest);
    await ordinalStore.resolveComment(ordinalMeeting, trackingDone.comment.id, true);
    for (const storyId of [undefined, "components-plain--default"]) {
      assert.deepEqual(
        (await ordinalStore.getOverview(storyId)).activeTracking,
        { open: 1, total: 2 },
        "activeTracking counts the whole meeting, whatever Story the overview is filtered to",
      );
    }
    await ordinalStore.deleteComment(ordinalMeeting, trackingOpen.comment.id);
    await ordinalStore.deleteComment(ordinalMeeting, trackingDone.comment.id);
    const filteredOverview = await ordinalStore.getOverview("components-card--beta");
    assert.deepEqual(
      filteredOverview.comments.map((comment) => comment.ordinal),
      [2, 3],
      "overview derives meeting-wide ordinals before Story filtering",
    );
    assert.deepEqual(
      filteredOverview.comments[0].preview,
      {
        imagePath: filteredOverview.comments[0].preview.imagePath,
        width: 1,
        height: 1,
        pin: { xRatio: 0.25, yRatio: 0.75 },
      },
      "overview exposes stored preview dimensions and pin without an HTTP URL",
    );
    assert.match(filteredOverview.comments[0].preview.imagePath, /^assets\/[a-f0-9]{64}\.png$/);

    const meetingPath = join(
      ordinalRoot,
      "design-system/figma-export-review/sessions",
      ordinalMeeting,
      "meeting.json",
    );
    const damagedMeeting = JSON.parse(await readFile(meetingPath, "utf8"));
    delete damagedMeeting.captures[beta.comment.captureId];
    await writeFile(meetingPath, `${JSON.stringify(damagedMeeting, null, 2)}\n`);
    const damagedOverview = await createVisualCommentStore({ cwd: ordinalRoot }).getOverview();
    assert.deepEqual(
      damagedOverview.comments.map((comment) => comment.ordinal),
      [1, 2, 3, 4],
      "missing evidence still participates in the canonical meeting ordinal sequence",
    );
    assert.equal(damagedOverview.comments[1].preview, null);
    assert.equal(damagedOverview.comments[2].preview?.width, 1);
    const canonicalOrdinalMeeting = await readFile(meetingPath, "utf8");
    assert.doesNotMatch(canonicalOrdinalMeeting, /"ordinal"|"imageUrl"/);
    assert.ok(alpha.comment.id, "cross-Story fixture keeps the first canonical ordinal occupied");
  } finally {
    await rm(ordinalRoot, { recursive: true, force: true });
  }

  const kindRoot = await mkdtemp(join(tmpdir(), "sbfx-comments-kind-"));
  try {
    const kindStore = createVisualCommentStore({ cwd: kindRoot });
    const kindMeeting = (await kindStore.startMeeting("Kind review")).meeting.session.id;
    const kindMeetingPath = join(
      kindRoot,
      "design-system/figma-export-review/sessions",
      kindMeeting,
      "meeting.json",
    );
    const kindCount = async () => (await kindStore.getMeeting(kindMeeting)).comments.length;
    const isConflict = (error) => error.code === "CONFLICT" && error.statusCode === 409;

    const tracking = await kindStore.createComment(kindMeeting, {
      ...request("kind-tracking", "Send order_submit_click with item_id"),
      kind: "tracking",
    });
    assert.equal(tracking.comment.kind, "tracking", "tracking comment returns its kind");
    const defaulted = await kindStore.createComment(
      kindMeeting,
      request("kind-default", "Tighten the gap"),
    );
    assert.equal(defaulted.comment.kind, "visual-fix", "a request without kind is stored as visual-fix");
    const explicitFix = await kindStore.createComment(kindMeeting, {
      ...request("kind-explicit-fix", "Fix the radius"),
      kind: "visual-fix",
    });
    assert.deepEqual(
      JSON.parse(await readFile(kindMeetingPath, "utf8")).comments.map((comment) => comment.kind),
      ["tracking", "visual-fix", "visual-fix"],
      "the server writes kind on every comment it creates",
    );

    for (const invalidKind of ["analytics", "", null, 1]) {
      await assert.rejects(
        () => kindStore.createComment(kindMeeting, { ...request("kind-invalid"), kind: invalidKind }),
        (error) => error.code === "INVALID" && error.statusCode === 400,
        `kind ${JSON.stringify(invalidKind)} is rejected`,
      );
    }
    assert.equal(await kindCount(), 3, "an unknown kind does not modify the meeting");

    // Replay outcomes: kind is compared after treating an absent kind as visual-fix.
    const legacyMeeting = JSON.parse(await readFile(kindMeetingPath, "utf8"));
    const legacyComment = legacyMeeting.comments.find(
      (comment) => comment.id === defaulted.comment.id,
    );
    delete legacyComment.kind;
    await writeFile(kindMeetingPath, `${JSON.stringify(legacyMeeting, null, 2)}\n`);
    const legacyCanonical = await readFile(kindMeetingPath, "utf8");
    assert.equal(
      (await kindStore.createComment(kindMeeting, request("kind-default", "Tighten the gap"))).replay,
      true,
      "legacy comment replays for a request without kind",
    );
    assert.equal(
      (
        await kindStore.createComment(kindMeeting, {
          ...request("kind-default", "Tighten the gap"),
          kind: "visual-fix",
        })
      ).replay,
      true,
      "legacy comment replays for a visual-fix request",
    );
    assert.equal(
      (await kindStore.createComment(kindMeeting, request("kind-explicit-fix", "Fix the radius"))).replay,
      true,
      "visual-fix comment replays for a request without kind",
    );
    assert.equal(
      (
        await kindStore.createComment(kindMeeting, {
          ...request("kind-tracking", "Send order_submit_click with item_id"),
          kind: "tracking",
        })
      ).replay,
      true,
      "tracking comment replays for a tracking request",
    );
    await assert.rejects(
      () =>
        kindStore.createComment(kindMeeting, {
          ...request("kind-tracking", "Send order_submit_click with item_id"),
          kind: "visual-fix",
        }),
      isConflict,
      "tracking comment conflicts with a visual-fix replay",
    );
    await assert.rejects(
      () =>
        kindStore.createComment(
          kindMeeting,
          request("kind-tracking", "Send order_submit_click with item_id"),
        ),
      isConflict,
      "tracking comment conflicts with a replay that has no kind",
    );
    await assert.rejects(
      () =>
        kindStore.createComment(kindMeeting, {
          ...request("kind-explicit-fix", "Fix the radius"),
          kind: "tracking",
        }),
      isConflict,
      "visual-fix comment conflicts with a tracking replay",
    );
    assert.equal(await kindCount(), 3, "replays and conflicts never append a comment");

    // Legacy meeting: comments without kind read as visual-fix and are not rewritten.
    const legacyOverview = await createVisualCommentStore({ cwd: kindRoot }).getOverview();
    assert.deepEqual(
      legacyOverview.comments.map((comment) => comment.kind),
      ["tracking", "visual-fix", "visual-fix"],
      "overview reads a comment without kind as visual-fix",
    );
    await kindStore.refreshReports(kindMeeting);
    assert.equal(
      await readFile(kindMeetingPath, "utf8"),
      legacyCanonical,
      "reading and replaying a legacy meeting does not rewrite its comments",
    );
    assert.equal((await kindStore.getMeeting(kindMeeting)).version, 1, "kind keeps storage schema version 1");

    // Kind-only edit preserves evidence.
    const beforeKindEdit = await kindStore.getMeeting(kindMeeting);
    const beforeKindComment = structuredClone(
      beforeKindEdit.comments.find((comment) => comment.id === explicitFix.comment.id),
    );
    const beforeKindCapture = structuredClone(
      beforeKindEdit.captures[explicitFix.comment.captureId],
    );
    const otherCommentsBefore = structuredClone(
      beforeKindEdit.comments.filter((comment) => comment.id !== explicitFix.comment.id),
    );
    const kindEdited = await kindStore.updateCommentDetails(
      kindMeeting,
      explicitFix.comment.id,
      { kind: "tracking" },
    );
    assert.deepEqual(
      kindEdited.comment,
      { ...beforeKindComment, kind: "tracking" },
      "kind-only edit preserves body, pin, author, capture, and timestamps",
    );
    assert.deepEqual(
      kindEdited.meeting.captures[explicitFix.comment.captureId],
      beforeKindCapture,
      "kind-only edit preserves capture and image metadata",
    );
    assert.deepEqual(
      kindEdited.meeting.comments.filter((comment) => comment.id !== explicitFix.comment.id),
      otherCommentsBefore,
      "kind-only edit does not change another comment",
    );
    const allFieldsEdited = await kindStore.updateCommentDetails(
      kindMeeting,
      explicitFix.comment.id,
      { body: "Radius is fine", kind: "visual-fix", pin: { xRatio: 0.1, yRatio: 0.2 } },
    );
    assert.equal(allFieldsEdited.comment.kind, "visual-fix");
    assert.equal(allFieldsEdited.comment.body, "Radius is fine");
    assert.deepEqual(allFieldsEdited.comment.pin, { xRatio: 0.1, yRatio: 0.2 });

    // Invalid kind does not partially update.
    for (const invalidPatch of [
      { body: "Valid body", kind: "analytics" },
      { kind: "" },
      { kind: null },
      { kind: "tracking", resolved: true },
      { kind: "tracking", author: "Other" },
    ]) {
      await assert.rejects(
        () => kindStore.updateCommentDetails(kindMeeting, explicitFix.comment.id, invalidPatch),
        (error) => error.code === "INVALID" && error.statusCode === 400,
        `patch ${JSON.stringify(invalidPatch)} is rejected`,
      );
      assert.deepEqual(
        (await kindStore.getMeeting(kindMeeting)).comments.find(
          (comment) => comment.id === explicitFix.comment.id,
        ),
        allFieldsEdited.comment,
        "an invalid kind edit never partially writes a valid body",
      );
    }
  } finally {
    await rm(kindRoot, { recursive: true, force: true });
  }

  // Story comments across meetings: written as canonical files so startedAt is exact.
  const crossRoot = await mkdtemp(join(tmpdir(), "sbfx-comments-cross-"));
  try {
    const commentsDir = join(crossRoot, "design-system/figma-export-review");
    const asset = (seed) => `assets/${seed.repeat(64).slice(0, 64)}.png`;
    const writeMeetingFile = async (id, { title, startedAt, closedAt = null, comments = [] }) => {
      const captures = {};
      const records = comments.map((entry, index) => {
        const captureId = `${id}-capture-${index + 1}`;
        if (entry.story) {
          captures[captureId] = {
            id: captureId,
            capturedAt: entry.createdAt,
            story: { id: entry.story, title: "Fixture", name: entry.story },
            viewport: { width: 375, height: 812, devicePixelRatio: 2, scrollX: 0, scrollY: 0 },
            image: { path: asset(String(index + 1)), mimeType: "image/png", width: 1, height: 1, cssWidth: 375, cssHeight: 812, sha256: "x", bytes: 1 },
          };
        }
        return {
          id: entry.id,
          clientRequestId: `request-${entry.id}`,
          captureId,
          authorName: "Harry",
          body: entry.body ?? entry.id,
          ...(entry.kind ? { kind: entry.kind } : {}),
          pin: { xRatio: 0.5, yRatio: 0.5 },
          createdAt: entry.createdAt,
          ...(entry.resolved ? { resolvedAt: "2026-10-02T00:00:00.000Z" } : {}),
        };
      });
      await mkdir(join(commentsDir, "sessions", id), { recursive: true });
      const text = `${JSON.stringify({ version: 1, session: { id, title, startedAt, closedAt }, captures, comments: records }, null, 2)}\n`;
      await writeFile(join(commentsDir, "sessions", id, "meeting.json"), text);
      return text;
    };
    const setActive = (id) =>
      writeFile(join(commentsDir, "state.json"), `${JSON.stringify({ version: 1, activeSessionId: id })}\n`);

    // Closed meeting comments are returned for the Story (a project may keep only closed meetings).
    const inventory = "prototypes-inventory-prototype--default";
    const reviewText = await writeMeetingFile("20260729-77db03bf", {
      title: "Design review 7/29/2026, 10:40:02 AM",
      startedAt: "2026-07-29T02:40:02.000Z",
      closedAt: "2026-10-02T00:58:11.936Z",
      comments: [
        { id: "c1", story: "components-settings-account-menu--default", createdAt: "2026-07-29T02:41:00.000Z", resolved: true },
        { id: "c2", story: "components-feedback-feature-introduction-card--default", createdAt: "2026-07-29T02:42:00.000Z" },
        { id: "c3", story: inventory, kind: "tracking", body: "下單埋點", createdAt: "2026-07-29T02:43:00.000Z" },
        { id: "c4", story: inventory, kind: "tracking", body: "設定埋點", createdAt: "2026-07-29T02:44:00.000Z" },
        { id: "c5", createdAt: "2026-07-29T02:45:00.000Z" },
      ],
    });
    await setActive(null);
    const crossStore = createVisualCommentStore({ cwd: crossRoot });
    const closedOverview = await crossStore.getOverview(inventory);
    assert.deepEqual(
      closedOverview.comments.map((comment) => [comment.id, comment.sessionId, comment.ordinal, comment.kind]),
      [
        ["c3", "20260729-77db03bf", 3, "tracking"],
        ["c4", "20260729-77db03bf", 4, "tracking"],
      ],
      "a closed meeting's comments are returned for the Story with meeting-wide ordinals",
    );
    assert.equal(closedOverview.activeSession, null);
    assert.deepEqual(
      closedOverview.meetings.map((meeting) => ({
        id: meeting.id,
        active: meeting.active,
        commentCount: meeting.commentCount,
        storyCommentCount: meeting.storyCommentCount,
        tracking: meeting.tracking,
        projectRelativeSessionPath: meeting.projectRelativeSessionPath,
      })),
      [{
        id: "20260729-77db03bf",
        active: false,
        commentCount: 5,
        storyCommentCount: 2,
        tracking: { open: 2, total: 2 },
        projectRelativeSessionPath: "design-system/figma-export-review/sessions/20260729-77db03bf",
      }],
      "the meeting row carries whole-meeting and Story counts",
    );
    assert.ok(
      closedOverview.comments.every((comment) => !("storyOrdinal" in comment)),
      "no cross-meeting numbering is introduced",
    );

    // Comments from an active meeting follow the closed meeting's comments.
    const activeMeeting = (await crossStore.startMeeting("Design review 10/2")).meeting.session.id;
    await crossStore.createComment(activeMeeting, {
      ...request("cross-new", "按鈕改色"),
      story: { id: inventory, title: "Prototypes/Inventory", name: "Default" },
    });
    const mixedOverview = await crossStore.getOverview(inventory);
    assert.deepEqual(
      mixedOverview.comments.map((comment) => [comment.id === "c3" || comment.id === "c4" ? comment.id : "new", comment.sessionId, comment.ordinal]),
      [
        ["c3", "20260729-77db03bf", 3],
        ["c4", "20260729-77db03bf", 4],
        ["new", activeMeeting, 1],
      ],
      "comments from every meeting are returned, oldest meeting first",
    );
    assert.deepEqual(
      mixedOverview.meetings.map((meeting) => [meeting.id, meeting.active, meeting.storyCommentCount]),
      [
        [activeMeeting, true, 1],
        ["20260729-77db03bf", false, 2],
      ],
    );
    assert.equal(
      await readFile(join(commentsDir, "sessions", "20260729-77db03bf", "meeting.json"), "utf8"),
      reviewText,
      "reading across meetings never rewrites a closed meeting",
    );

    // Meeting list combines active, recent, and Story meetings.
    const listRoot = await mkdtemp(join(tmpdir(), "sbfx-comments-list-"));
    try {
      const listDir = join(listRoot, "design-system/figma-export-review");
      const writeListMeeting = async (id, startedAt, closedAt, comments) => {
        await mkdir(join(listDir, "sessions", id), { recursive: true });
        const captures = Object.fromEntries(comments.filter((entry) => entry.story).map((entry) => [
          `${entry.id}-capture`,
          {
            id: `${entry.id}-capture`,
            capturedAt: startedAt,
            story: { id: entry.story, title: "Fixture", name: entry.story },
            viewport: { width: 375, height: 812, devicePixelRatio: 2, scrollX: 0, scrollY: 0 },
            image: { path: asset("a"), mimeType: "image/png", width: 1, height: 1, cssWidth: 375, cssHeight: 812, sha256: "x", bytes: 1 },
          },
        ]));
        await writeFile(join(listDir, "sessions", id, "meeting.json"), JSON.stringify({
          version: 1,
          session: { id, title: id, startedAt, closedAt },
          captures,
          comments: comments.map((entry) => ({
            id: entry.id,
            clientRequestId: `request-${entry.id}`,
            captureId: `${entry.id}-capture`,
            authorName: "Harry",
            body: entry.id,
            pin: { xRatio: 0.5, yRatio: 0.5 },
            createdAt: startedAt,
          })),
        }));
      };
      for (const day of [1, 2, 3, 4, 5, 6, 7]) {
        await writeListMeeting(
          `closed-0${day}`,
          `2026-08-0${day}T00:00:00.000Z`,
          `2026-08-0${day}T01:00:00.000Z`,
          day === 1
            ? [{ id: "x1", story: "story-x" }, { id: "lost" }]
            : [{ id: `other-${day}`, story: "story-y" }],
        );
      }
      await writeListMeeting("active-1", "2026-09-01T00:00:00.000Z", null, [{ id: "a1", story: "story-y" }]);
      await mkdir(listDir, { recursive: true });
      await writeFile(join(listDir, "state.json"), JSON.stringify({ version: 1, activeSessionId: "active-1" }));
      const listStore = createVisualCommentStore({ cwd: listRoot });
      const listOverview = await listStore.getOverview("story-x");
      assert.deepEqual(
        listOverview.meetings.map((meeting) => [meeting.id, meeting.storyCommentCount]),
        [
          ["active-1", 0],
          ["closed-07", 0],
          ["closed-06", 0],
          ["closed-05", 0],
          ["closed-04", 0],
          ["closed-03", 0],
          ["closed-01", 1],
        ],
        "meetings lists the active meeting, the five newest closed meetings, and the Story's meeting",
      );
      assert.deepEqual(
        listOverview.comments.map((comment) => comment.id),
        ["x1"],
        "a comment whose capture is missing is not returned for any Story",
      );

      // A parsed file missing the meeting fields is skipped the same way.
      for (const damaged of ["{}", JSON.stringify({ version: 1, session: { id: "closed-06", title: "x", startedAt: "2026-08-06T00:00:00.000Z", closedAt: null }, comments: [] })]) {
        const damagedPath = join(listDir, "sessions", "closed-06", "meeting.json");
        const original = await readFile(damagedPath, "utf8");
        await writeFile(damagedPath, damaged);
        const damagedOverview = await listStore.getOverview("story-x");
        assert.ok(
          !damagedOverview.meetings.some((meeting) => meeting.id === "closed-06") &&
            damagedOverview.comments.map((comment) => comment.id).join(",") === "x1",
          `a meeting file of ${damaged.slice(0, 20)} is skipped without failing the overview`,
        );
        assert.equal(
          (await listStore.listMeetings()).some((meeting) => meeting.id === "closed-06"),
          false,
        );
        await writeFile(damagedPath, original);
      }

      // Unreadable meeting file is skipped.
      await writeFile(join(listDir, "sessions", "closed-05", "meeting.json"), "{ not json");
      const skippedOverview = await listStore.getOverview("story-x");
      assert.deepEqual(
        skippedOverview.meetings.map((meeting) => meeting.id),
        ["active-1", "closed-07", "closed-06", "closed-04", "closed-03", "closed-02", "closed-01"],
        "an unreadable meeting is omitted without an error",
      );
      assert.deepEqual(skippedOverview.comments.map((comment) => comment.id), ["x1"]);

      // Overview without a Story is unchanged.
      const unscoped = await listStore.getOverview();
      assert.deepEqual(
        unscoped.comments.map((comment) => [comment.id, comment.sessionId, comment.ordinal]),
        [["a1", "active-1", 1]],
        "without a Story only the active meeting's comments are returned",
      );
      assert.equal("meetings" in unscoped, false, "without a Story there is no meetings field");
      assert.equal(unscoped.activeSession.id, "active-1");
    } finally {
      await rm(listRoot, { recursive: true, force: true });
    }
  } finally {
    await rm(crossRoot, { recursive: true, force: true });
  }

  // Host-declared views and anchors (add-anchored-visual-comments).
  const anchorRoot = await mkdtemp(join(tmpdir(), "sbfx-comments-anchor-"));
  try {
    const anchorStore = createVisualCommentStore({ cwd: anchorRoot });
    const anchorMeetingId = (await anchorStore.startMeeting("Anchor review")).meeting.session.id;
    const anchorMeetingPath = join(
      anchorRoot,
      "design-system/figma-export-review/sessions",
      anchorMeetingId,
      "meeting.json",
    );
    const anchoredRequest = (clientRequestId, extra = {}) => ({
      ...request(clientRequestId, `Anchored ${clientRequestId}`),
      ...extra,
    });
    const commentCount = async () => (await anchorStore.getMeeting(anchorMeetingId)).comments.length;
    const elementAnchor = {
      type: "element",
      id: "route:review",
      label: "Review Request",
      route: "review",
      x: 100,
      y: 200,
      width: 375,
      height: 812,
    };

    // Example "anchor validation".
    const validationRows = [
      { anchor: { type: "element", id: "route:a", x: 10, y: 20, width: 375, height: 812 }, accepted: true },
      { anchor: { type: "element", id: "", x: 10, y: 20, width: 375, height: 812 }, accepted: false },
      { anchor: { type: "path", id: "edge:a->b", t: 1.2 }, accepted: false },
      {
        anchor: {
          type: "canvas",
          x: 600,
          y: 300,
          nearby: [
            { id: "a", dx: 1, dy: 1 },
            { id: "b", dx: 2, dy: 2 },
            { id: "c", dx: 3, dy: 3 },
          ],
        },
        accepted: false,
      },
      { anchor: { type: "frame", id: "a" }, accepted: false },
    ];
    for (const [index, row] of validationRows.entries()) {
      const before = await commentCount();
      const create = () =>
        anchorStore.createComment(anchorMeetingId, anchoredRequest(`validate-${index}`, { anchor: row.anchor }));
      if (row.accepted) {
        const created = await create();
        assert.deepEqual(created.comment.anchor, row.anchor, `anchor row ${index} is stored as sent`);
        assert.equal(await commentCount(), before + 1);
      } else {
        await assert.rejects(
          create,
          (error) => error.code === "INVALID" && error.statusCode === 400,
          `anchor row ${index} is rejected`,
        );
        assert.equal(await commentCount(), before, `rejected anchor row ${index} writes nothing`);
      }
    }

    // A replayed request from before anchors and views keeps its hash; an
    // explicit `story` view is the same request.
    const legacy = await anchorStore.createComment(anchorMeetingId, anchoredRequest("legacy-1"));
    assert.equal(legacy.comment.anchor, undefined, "a request without anchor stores no anchor");
    const legacyReplay = await anchorStore.createComment(anchorMeetingId, anchoredRequest("legacy-1"));
    assert.equal(legacyReplay.replay, true, "a request without anchor or view replays");
    const explicitStory = anchoredRequest("legacy-1");
    explicitStory.story = { ...explicitStory.story, view: "story" };
    assert.equal(
      (await anchorStore.createComment(anchorMeetingId, explicitStory)).replay,
      true,
      "story.view `story` hashes like a request without a view",
    );

    // Comments saved before views existed read as story without a rewrite.
    const bytesBeforeOverview = await readFile(anchorMeetingPath, "utf8");
    const legacyOverview = await anchorStore.getOverview("components-button--primary");
    assert.equal(
      legacyOverview.comments.find((comment) => comment.id === legacy.comment.id)?.view,
      "story",
      "a capture without story.view reads as the story view",
    );
    assert.equal(await readFile(anchorMeetingPath, "utf8"), bytesBeforeOverview, "reading views rewrites nothing");

    // A UI Flow comment records its view; an invalid view is rejected.
    const flowRequest = anchoredRequest("flow-1", { anchor: elementAnchor });
    flowRequest.story = { ...flowRequest.story, view: "ui-flow" };
    const flowComment = await anchorStore.createComment(anchorMeetingId, flowRequest);
    const storedFlow = await anchorStore.getMeeting(anchorMeetingId);
    assert.equal(
      storedFlow.captures[flowComment.comment.captureId].story.view,
      "ui-flow",
      "the capture stores story.view",
    );
    const flowOverview = await anchorStore.getOverview("components-button--primary");
    const flowEntry = flowOverview.comments.find((comment) => comment.id === flowComment.comment.id);
    assert.equal(flowEntry.view, "ui-flow", "the overview reports the recorded view");
    assert.deepEqual(flowEntry.anchor, elementAnchor, "the overview projects the anchor unchanged");
    const invalidView = anchoredRequest("flow-invalid");
    invalidView.story = { ...invalidView.story, view: "UI Flow" };
    const beforeInvalidView = await commentCount();
    await assert.rejects(
      () => anchorStore.createComment(anchorMeetingId, invalidView),
      (error) => error.code === "INVALID" && error.statusCode === 400,
    );
    assert.equal(await commentCount(), beforeInvalidView, "an invalid view writes nothing");

    // The anchor is part of the replay hash only when present.
    assert.equal(
      (await anchorStore.createComment(anchorMeetingId, flowRequest)).replay,
      true,
      "an anchored request replays",
    );
    await assert.rejects(
      () =>
        anchorStore.createComment(anchorMeetingId, {
          ...flowRequest,
          anchor: { ...elementAnchor, x: 101 },
        }),
      (error) => error.code === "CONFLICT" && error.statusCode === 409,
      "a replay with a different anchor conflicts",
    );

    // Editing the pin of a frame comment moves its anchor.
    const edited = await anchorStore.updateCommentDetails(anchorMeetingId, flowComment.comment.id, {
      pin: { xRatio: 0.5, yRatio: 0.25 },
    });
    assert.deepEqual(
      [edited.comment.anchor.x, edited.comment.anchor.y],
      [187.5, 203],
      "the element anchor follows the edited pin",
    );

    // Line and canvas comments keep their pin.
    const pathComment = await anchorStore.createComment(
      anchorMeetingId,
      anchoredRequest("path-1", { anchor: { type: "path", id: "edge:intake->review", label: "Intake → Review", t: 0.25 } }),
    );
    const canvasComment = await anchorStore.createComment(
      anchorMeetingId,
      anchoredRequest("canvas-1", {
        anchor: { type: "canvas", x: 600, y: 300, nearby: [{ id: "route:intake", label: "Intake", dx: 600, dy: 300 }] },
      }),
    );
    for (const comment of [pathComment.comment, canvasComment.comment]) {
      const bytesBefore = await readFile(anchorMeetingPath, "utf8");
      await assert.rejects(
        () => anchorStore.updateCommentDetails(anchorMeetingId, comment.id, { pin: { xRatio: 0.1, yRatio: 0.1 } }),
        (error) => error.code === "INVALID" && error.statusCode === 400,
        `a ${comment.anchor.type} comment rejects a pin edit`,
      );
      assert.equal(await readFile(anchorMeetingPath, "utf8"), bytesBefore, "a rejected pin edit writes nothing");
    }
    assert.equal(
      (await anchorStore.updateCommentDetails(anchorMeetingId, pathComment.comment.id, { body: "Edited line comment" })).comment.body,
      "Edited line comment",
      "a line comment still accepts body edits",
    );

    // Location edits (add-direct-pin-editing): moves and restores.
    const isIsoNow = (value) =>
      typeof value === "string" && Math.abs(Date.parse(value) - Date.now()) < 60_000;
    const moveTarget = await anchorStore.createComment(
      anchorMeetingId,
      anchoredRequest("move-1", { anchor: elementAnchor, pin: { xRatio: 0.2, yRatio: 0.2 } }),
    );
    // Moving within the same frame keeps the screenshot pin aligned.
    const sameFrame = await anchorStore.updateCommentDetails(anchorMeetingId, moveTarget.comment.id, {
      anchor: { type: "element", id: "route:review", x: 300, y: 203, width: 375, height: 812 },
    });
    assert.deepEqual(sameFrame.comment.pin, { xRatio: 0.8, yRatio: 0.25 }, "a same-frame move moves the screenshot pin");
    assert.equal(sameFrame.comment.anchor.x, 300, "a same-frame move stores the anchor");
    assert.equal(sameFrame.comment.movedAt, undefined, "a same-frame move is not marked moved");
    // Moving to another frame keeps the screenshot pin and marks the move.
    const otherFrame = await anchorStore.updateCommentDetails(anchorMeetingId, moveTarget.comment.id, {
      anchor: { type: "element", id: "route:handoff", label: "Handoff", x: 40, y: 60, width: 375, height: 812 },
    });
    assert.deepEqual(otherFrame.comment.pin, { xRatio: 0.8, yRatio: 0.25 }, "a move to another frame keeps the screenshot pin");
    assert.equal(otherFrame.comment.anchor.id, "route:handoff", "a move to another frame stores the new anchor");
    assert.ok(isIsoNow(otherFrame.comment.movedAt), "a move to another frame sets movedAt");
    const firstMovedAt = otherFrame.comment.movedAt;
    await new Promise((resolve) => setTimeout(resolve, 5));
    // A moved comment moved again within its new frame keeps its screenshot pin.
    const movedAgain = await anchorStore.updateCommentDetails(anchorMeetingId, moveTarget.comment.id, {
      anchor: { type: "element", id: "route:handoff", label: "Handoff", x: 200, y: 400, width: 375, height: 812 },
    });
    assert.deepEqual(movedAgain.comment.pin, { xRatio: 0.8, yRatio: 0.25 }, "moving a moved comment again keeps its screenshot pin");
    assert.ok(movedAgain.comment.movedAt > firstMovedAt, "moving a moved comment again updates movedAt");
    // A moved comment's screenshot pin cannot be edited alone.
    const bytesBeforeMovedPin = await readFile(anchorMeetingPath, "utf8");
    await assert.rejects(
      () => anchorStore.updateCommentDetails(anchorMeetingId, moveTarget.comment.id, { pin: { xRatio: 0.1, yRatio: 0.1 } }),
      (error) => error.code === "INVALID" && error.statusCode === 400,
      "a moved comment rejects a pin edit",
    );
    assert.equal(await readFile(anchorMeetingPath, "utf8"), bytesBeforeMovedPin, "a rejected moved pin edit writes nothing");
    const movedOverview = await anchorStore.getOverview("components-button--primary");
    assert.equal(
      movedOverview.comments.find((comment) => comment.id === moveTarget.comment.id)?.movedAt,
      movedAgain.comment.movedAt,
      "the overview projects movedAt",
    );
    // Restoring puts back exactly the previous location.
    const restored = await anchorStore.updateCommentDetails(anchorMeetingId, moveTarget.comment.id, {
      anchor: sameFrame.comment.anchor,
      pin: sameFrame.comment.pin,
      movedAt: null,
    });
    assert.deepEqual(restored.comment.anchor, sameFrame.comment.anchor, "a restore puts back the anchor");
    assert.deepEqual(restored.comment.pin, sameFrame.comment.pin, "a restore puts back the pin");
    assert.equal(restored.comment.movedAt, undefined, "a restore with movedAt null removes the mark");
    // A restore can also put back a moved mark and remove an anchor.
    const ratioComment = await anchorStore.createComment(anchorMeetingId, anchoredRequest("move-ratio"));
    const restoredMark = await anchorStore.updateCommentDetails(anchorMeetingId, ratioComment.comment.id, {
      anchor: null,
      pin: { xRatio: 0.2, yRatio: 0.3 },
      movedAt: firstMovedAt,
    });
    assert.equal(restoredMark.comment.anchor, undefined, "a restore with anchor null removes the anchor");
    assert.equal(restoredMark.comment.movedAt, firstMovedAt, "a restore puts back movedAt");
    // A move of a comment without an anchor to the canvas marks the move.
    const canvasMove = await anchorStore.updateCommentDetails(anchorMeetingId, legacy.comment.id, {
      anchor: { type: "canvas", x: 600, y: 300 },
    });
    assert.deepEqual(canvasMove.comment.pin, legacy.comment.pin, "a move to the canvas keeps the screenshot pin");
    assert.ok(isIsoNow(canvasMove.comment.movedAt), "a move to the canvas sets movedAt");

    // Example "edit request validation".
    const editRequestRows = [
      { patch: { anchor: { type: "canvas", x: 600, y: 300 } }, accepted: true },
      { patch: { anchor: null }, accepted: false },
      { patch: { anchor: { type: "canvas", x: 600, y: 300 }, pin: { xRatio: 0.1, yRatio: 0.1 } }, accepted: false },
      { patch: { anchor: null, pin: { xRatio: 0.2, yRatio: 0.3 }, movedAt: null }, accepted: true },
      {
        patch: {
          anchor: { type: "path", id: "edge:a->b", t: 0.5 },
          pin: { xRatio: 0.2, yRatio: 0.3 },
          movedAt: "2999-01-01T00:00:00.000Z",
        },
        accepted: false,
      },
      { patch: { movedAt: null }, accepted: false },
    ];
    for (const [index, row] of editRequestRows.entries()) {
      const target = await anchorStore.createComment(anchorMeetingId, anchoredRequest(`patch-validate-${index}`));
      const bytesBefore = await readFile(anchorMeetingPath, "utf8");
      if (row.accepted) {
        await anchorStore.updateCommentDetails(anchorMeetingId, target.comment.id, row.patch);
      } else {
        await assert.rejects(
          () => anchorStore.updateCommentDetails(anchorMeetingId, target.comment.id, row.patch),
          (error) => error.code === "INVALID" && error.statusCode === 400,
          `edit request row ${index} is rejected`,
        );
        assert.equal(await readFile(anchorMeetingPath, "utf8"), bytesBefore, `rejected edit request row ${index} writes nothing`);
      }
    }
    // movedAt is not part of the create replay hash: a mark alone keeps replays.
    const markedRequest = anchoredRequest("mark-only", { anchor: elementAnchor });
    const marked = await anchorStore.createComment(anchorMeetingId, markedRequest);
    await anchorStore.updateCommentDetails(anchorMeetingId, marked.comment.id, {
      anchor: marked.comment.anchor,
      pin: marked.comment.pin,
      movedAt: firstMovedAt,
    });
    assert.equal(
      (await anchorStore.createComment(anchorMeetingId, markedRequest)).replay,
      true,
      "a comment that only gained movedAt still replays its create request",
    );
  } finally {
    await rm(anchorRoot, { recursive: true, force: true });
  }

  const tempFiles = (await readdir(join(root, "design-system/figma-export-review"))).filter((file) => file.endsWith(".tmp"));
  assert.deepEqual(tempFiles, [], "atomic writes leave no temp files");
  console.log("visual comment store checks passed");
} finally {
  await rm(root, { recursive: true, force: true });
}
