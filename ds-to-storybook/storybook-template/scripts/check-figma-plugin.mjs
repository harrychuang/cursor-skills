import { existsSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const rootDir = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const pluginDir = resolve(rootDir, "figma/storybook-code-to-design");
const manifestPath = resolve(pluginDir, "manifest.json");
const issues = [];

function checkRuntimeSyntax(file, source) {
  try {
    new Function(source);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    issues.push(`${file} is not valid JavaScript: ${message}`);
    return;
  }

  // The Figma plugin sandbox rejects these even though Node.js accepts them.
  const unsupportedPatterns = [
    { label: "optional chaining", pattern: /\?\./ },
    { label: "nullish coalescing", pattern: /\?\?/ },
    { label: "optional catch binding", pattern: /catch\s*\{/ },
  ];

  for (const { label, pattern } of unsupportedPatterns) {
    if (pattern.test(source)) {
      issues.push(`${file} contains unsupported ${label} syntax.`);
    }
  }
}

if (!existsSync(manifestPath)) {
  issues.push("figma/storybook-code-to-design/manifest.json is missing.");
} else {
  const manifest = JSON.parse(readFileSync(manifestPath, "utf8"));

  for (const field of ["main", "ui"]) {
    const file = manifest[field];

    if (!file) {
      issues.push(`manifest.json has no "${field}" file.`);
      continue;
    }

    if (!existsSync(resolve(pluginDir, file))) {
      issues.push(`manifest.json names a missing "${field}" file: ${file}.`);
      continue;
    }

    if (field === "main") {
      checkRuntimeSyntax(file, readFileSync(resolve(pluginDir, file), "utf8"));
    }
  }
}

if (issues.length > 0) {
  console.error("Figma importer plugin check failed:");
  for (const issue of issues) {
    console.error(`- ${issue}`);
  }
  process.exit(1);
}

console.log("Figma importer plugin check passed.");
