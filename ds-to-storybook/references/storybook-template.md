# Storybook Template Bootstrap

Read this when Storybook is absent, when a new Storybook workspace is requested, or when the bundled `storybook-template` is in use.

Use the bundled template only when the user explicitly selects a React/Vite target or a separate React/Vite workspace. It is one bootstrap option, not the default for every greenfield project. Vue and other non-React products use product-native Storybook. A separate React workspace may verify shared tokens/docs or host a separately requested React implementation, but it cannot render or validate the product's Vue, Angular, Svelte, or Web Component implementation. Do not migrate an existing app or Storybook onto the template without explicit migration approval.

When Storybook is absent and the target/stack or workspace choice is not already explicit, ask one short question before installing or scaffolding:

```text
Which app/workspace and frontend stack should Storybook target? I can initialize Storybook with that product-native framework and builder. If you separately need shared token/docs checks or React components, I can also create the bundled React + Vite workspace.
```

For an existing unambiguous app, state the inferred product-native framework/builder and ask only for unresolved setup approval; do not re-ask which framework it uses or offer a separate React workspace by default for a non-React product. For greenfield, multi-root, conflicting, or migration cases, wait for the consequential decision. Product-native setup is the normal choice when components must be consumed by that product. The bundled template adds React + Vite + Storybook, token checks, foundation/catalog checks, Figma review wiring, a local importer manifest, and Prototype UI Flow helpers, but those capabilities apply only inside that separate template workspace.

For product-native setup, run `node <skill-root>/scripts/init_storybook.mjs <app-root>`, which uses the official Storybook CLI's dependency auto-detection. If it cannot detect the framework or the repo is intentionally custom, inspect the current CLI help and pass its supported `--type`. Preserve the selected renderer, builder, meta-framework integration, package manager, and repo-native story/source conventions; record the exact command and evidence. See `references/framework-adaptation.md` for the complete decision flow.

If the user chooses the template, collect or infer:

- target root or subfolder
- project display name
- token prefix, using lowercase ASCII letters, digits, and single hyphens, starting with a lowercase letter
- optional package name
- optional Figma design file URL

Install with the bundled installer:

```sh
node <skill-root>/scripts/install_storybook_template.mjs <target-root> --name "<project-name>" --prefix <token-prefix> [--package-name <package-name>] [--figma-url "<figma-url>"]
```

The installer copies `storybook-template/`, skips local development artifacts such as `.git`, `node_modules`, Storybook build output, local agent/editor folders, and the template's own `openspec/`, `AGENTS.md`, and `CLAUDE.md`, refuses file collisions by default, and runs the template initializer. It then moves the Storybook packages to the newest release the bundled tools were tested on; without network access it keeps the bundled version and says so. Use `--storybook bundled` or `--storybook <x.y.z>` only when the user asks for a specific version. Use `--dry-run` before installing into a non-empty target. Use `--force` only after explicit approval because it overwrites existing files.

After the template is installed:

1. Record the template decision, target root, project name, token prefix, package name, Figma URL, and installer command in the implementation map.
2. Run `npm install` only when dependencies are missing and the user approves registry access if network is required.
3. Run `npm run check`, `npm run storybook:build`, or the nearest available template checks after dependencies are available.
4. Replace starter `example-card` and example prototype content only as the implementation scope requires; keep them until real components or prototypes exist so catalog checks remain meaningful.
5. Replace the starter token values with values backed by the project's own evidence. The template ships neutral placeholders: the primary color is black or white on purpose.
6. Continue with source trace, component planning, token integration, and co-located component/page implementation inside the template workspace.

## Rules For The Template

Do not copy the bundled React/Vite `storybook-template` into a product repo without the user selecting that stack or approving a separate workspace. Do not use it as an implicit replacement for product-native Storybook. A separate React workspace does not render or validate Vue or other non-React product components, and it must not be reported as product-component parity evidence.

Do not install the template over existing files unless the user explicitly accepts the overwrite risk. Prefer a fresh target root or subfolder when the product has existing `package.json`, `src/`, `tokens/`, `.storybook/`, or design-system files.

Do not copy local template development artifacts such as `.git`, `node_modules`, Storybook build output, `.agents`, `.claude`, `.cursor`, `.spectra`, or `openspec` into the product repo.

Do not treat the template's starter tokens, `example-card` specification, or foundation guide text as design evidence for the product.
