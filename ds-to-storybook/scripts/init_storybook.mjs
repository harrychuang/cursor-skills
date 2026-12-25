#!/usr/bin/env node
// Adds Storybook to an existing app with the official CLI, on the newest release the bundled
// tools were tested on, then leaves the config in the form those tools can extend.
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";

import { isVerifiedStorybookMajor, resolveNewestStorybook } from "./lib/storybook_version.mjs";
import { toClassicConfig } from "./lib/storybook_config_format.mjs";

const usage = `Usage: node <skill-root>/scripts/init_storybook.mjs <app-root> [--type <cli-type>] [--builder <builder>] [--package-manager <npm|yarn1|yarn2|pnpm|bun>] [--storybook <latest|x.y.z>] [--dry-run]`;
const valueFlags = ["--type", "--builder", "--package-manager", "--storybook"];

try {
  main(parseArgs(process.argv.slice(2)));
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
}

function main({ appRoot, dryRun, storybook = "latest", ...cli }) {
  assertNoStorybook(appRoot);

  const version = storybook === "latest" ? newestVersion() : storybook;
  // --features docs: Autodocs is all this skill needs. The CLI's defaults also install a browser
  // test runner, edit vite.config, and add Storybook's own agent skills and AGENTS.md rules.
  const args = ["--yes", `create-storybook@${version}`, "--yes", "--no-dev", "--features", "docs"];
  for (const flag of ["type", "builder", "package-manager"]) {
    if (cli[flag]) args.push(`--${flag}`, cli[flag]);
  }
  console.log(`Installing Storybook ${version}: npx ${args.join(" ")}`);
  if (dryRun) return;

  const exampleDirs = ["src/stories", "stories"].filter((dir) => !existsSync(join(appRoot, dir)));
  const result = spawnSync("npx", args, {
    cwd: appRoot,
    shell: process.platform === "win32",
    stdio: ["ignore", "inherit", "inherit"],
  });
  if (result.error || result.status !== 0) {
    throw new Error(
      `The Storybook CLI failed (${result.error?.message ?? `exit code ${result.status}`}). Nothing was changed after it; fix the reported problem before retrying.`,
    );
  }

  const configDir = join(appRoot, ".storybook");
  if (!existsSync(configDir)) {
    throw new Error("The Storybook CLI finished without creating .storybook. Read its output above; the framework may need --type.");
  }
  for (const name of readdirSync(configDir).filter((file) => /^(?:main|preview)\.[cm]?[jt]sx?$/.test(file))) {
    const file = join(configDir, name);
    const source = readFileSync(file, "utf8");
    const classic = toClassicConfig(source, { typescript: /\.[cm]?tsx?$/.test(name) });
    if (classic !== source) {
      writeFileSync(file, classic);
      console.log(`Wrote .storybook/${name} as a plain config object, which the Figma export addon, Prototype Inspector, and Code Layer can extend.`);
    }
  }
  // The CLI's Button/Header/Page samples are not the product's components and import the
  // generated preview. Only a folder this run created is removed.
  for (const dir of exampleDirs) {
    if (!existsSync(join(appRoot, dir))) continue;
    rmSync(join(appRoot, dir), { recursive: true });
    console.log(`Removed the CLI's sample stories (${dir}).`);
  }
  console.log(`Storybook ${version} is ready. Add the first story, then start it with the package's storybook script.`);
}

function newestVersion() {
  const { version, latest } = resolveNewestStorybook();
  if (!version) {
    throw new Error("Could not ask npm for the newest Storybook. Check the network or registry access, then retry.");
  }
  if (latest !== version) {
    console.log(`Storybook ${latest} is out, but the bundled tools were not tested on it yet. Using ${version}.`);
  }
  return version;
}

function assertNoStorybook(appRoot) {
  const packageJsonPath = join(appRoot, "package.json");
  if (!existsSync(packageJsonPath)) throw new Error(`No package.json in ${appRoot}. Pass the app's own folder.`);
  const { dependencies, devDependencies } = JSON.parse(readFileSync(packageJsonPath, "utf8"));
  if (dependencies?.storybook || devDependencies?.storybook || existsSync(join(appRoot, ".storybook"))) {
    throw new Error("This app already has Storybook. Keep its version and config; upgrade only when the user asks, with npx storybook@latest upgrade.");
  }
}

function parseArgs(argv) {
  const parsed = {};
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--dry-run") {
      parsed.dryRun = true;
    } else if (valueFlags.includes(arg)) {
      const value = argv[(index += 1)];
      // The values reach a shell on Windows, so only plain words are accepted.
      if (!/^[\w.]+$/.test(value ?? "")) throw new Error(`Missing or invalid value for ${arg}.\n${usage}`);
      parsed[arg.slice(2)] = value;
    } else if (arg.startsWith("--") || parsed.appRoot) {
      throw new Error(`Unexpected argument: ${arg}\n${usage}`);
    } else {
      parsed.appRoot = resolve(arg);
    }
  }
  if (!parsed.appRoot) throw new Error(usage);
  const { storybook = "latest" } = parsed;
  if (storybook !== "latest" && !(/^\d+\.\d+\.\d+$/.test(storybook) && isVerifiedStorybookMajor(Number.parseInt(storybook, 10)))) {
    throw new Error("--storybook must be latest or an exact version of a major the bundled tools were tested on.");
  }
  return parsed;
}
