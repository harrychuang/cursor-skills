import { spawnSync } from "node:child_process";

// Majors the bundled tools (template, Prototype Inspector, Figma export addon) were tested on.
// Add a major only after running the addon tests and a template build on it.
export const verifiedStorybookMajors = [10, 11];

export function isVerifiedStorybookMajor(major) {
  return verifiedStorybookMajors.includes(major);
}

// Asks npm for the version to install. Returns { version, latest }:
// - version: the newest release the bundled tools were tested on, or null when npm cannot answer;
// - latest: the newest release overall, which differs only when a new major came out.
export function resolveNewestStorybook(query = queryNpm) {
  const latest = [query("storybook@latest")].flat().at(-1) ?? null;
  if (!latest) return { version: null, latest: null };
  if (isVerifiedStorybookMajor(Number.parseInt(latest, 10))) return { version: latest, latest };

  const newestMajor = Math.max(...verifiedStorybookMajors);
  const releases = [query(`storybook@^${newestMajor}.0.0`) ?? []].flat();
  return { version: releases.sort(compareVersions).at(-1) ?? null, latest };
}

function compareVersions(a, b) {
  const [left, right] = [a, b].map((version) => version.split(".").map(Number));
  return left[0] - right[0] || left[1] - right[1] || left[2] - right[2];
}

function queryNpm(spec) {
  const result = spawnSync("npm", ["view", spec, "version", "--json"], {
    encoding: "utf8",
    shell: process.platform === "win32",
    timeout: 30_000,
  });
  if (result.status !== 0 || !result.stdout.trim()) return null;
  try {
    return JSON.parse(result.stdout);
  } catch {
    return null;
  }
}
