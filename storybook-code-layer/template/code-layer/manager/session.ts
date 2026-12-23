// Which session the page keeps when it renews one. Kept free of React and the
// store so it can be tested on its own.
import type { SessionInfo } from "./store";

/**
 * The page runs the manager code it loaded with, whatever the server has now:
 * it keeps the build it loaded with, and when the server's manager code is
 * different (only a reload brings it), also the version it loaded with, so the
 * version line says what this page is running.
 */
export function renewedSession(previous: SessionInfo | null | undefined, next: SessionInfo): { session: SessionInfo; outdated: boolean } {
  const outdated = Boolean(previous?.build && next.build && previous.build !== next.build);
  if (!previous?.build) return { session: next, outdated };
  return { session: { ...next, build: previous.build, ...(outdated ? { version: previous.version } : {}) }, outdated };
}
