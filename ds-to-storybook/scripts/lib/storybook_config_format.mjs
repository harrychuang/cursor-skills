// Storybook 11's CLI writes config files as defineMain({...}) and definePreview({...}) (CSF
// factories). With those, Storybook ignores preview code that addons contribute through presets,
// which the bundled tools rely on.
const factoryCall = /\bdefine(?:Main|Preview)\s*\(/;

export function usesFactoryConfig(source) {
  return factoryCall.test(source);
}

// Rewrites a config file the CLI has just generated into a plain typed object. It only knows
// that generated shape and throws on anything else, so never run it on a config a person edited.
export function toClassicConfig(source, { typescript }) {
  if (!usesFactoryConfig(source)) return source;

  const isPreview = /\bdefinePreview\s*\(/.test(source);
  const type = isPreview ? "Preview" : "StorybookConfig";
  const name = isPreview ? "preview" : "config";
  let next = source.replace(
    /^import\s*\{\s*define(?:Main|Preview)\s*\}\s*from\s*(['"])(.+?)(?:\/node)?\1;?[ \t]*\r?\n/m,
    typescript ? `import type { ${type} } from "$2";\n` : "",
  );
  if (isPreview) {
    // Without the factory, Storybook loads these from the addons list in main.
    next = next
      .replace(/^import\s+(\w+)\s+from\s*(['"])[^'"]+\2;?[ \t]*\r?\n/gm, (line, local) =>
        new RegExp(`\\b${local}\\(\\)`).test(source) ? "" : line)
      .replace(/^[ \t]*addons:\s*\[(?:\s*\w+\(\)\s*,?)*\s*\],?[ \t]*\r?\n/m, "");
  }
  next = next.replace(
    /export\s+default\s+define(?:Main|Preview)\s*\(\s*(\{[\s\S]*\})\s*\)\s*;?\s*$/,
    // The CLI quotes its keys; the Prototype Inspector installer looks for a bare "addons:".
    (_match, body) => `const ${name}${typescript ? `: ${type}` : ""} = ${body.replace(/^([ \t]*)"([A-Za-z]\w*)":/gm, "$1$2:")};\n\nexport default ${name};\n`,
  );
  if (usesFactoryConfig(next) || !next.includes(`export default ${name};`)) {
    throw new Error(
      `The Storybook CLI wrote a ${isPreview ? "preview" : "main"} config in a form this script does not know. Rewrite it by hand as a plain object with a default export, without define${isPreview ? "Preview" : "Main"}.`,
    );
  }
  return next;
}
