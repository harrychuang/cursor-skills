// A stand-in for Blender in the 3D AI-run tests: started instead of the real
// executable (the test passes a spawn function), with Blender's arguments.
//
//   -P <…/apply_scene_edits.py> -- <job.json>   "applies" the job: appends what it
//        would change to each .blend and prints CODE_LAYER_SCENE lines
//   -P <export script> -- <names…>              "exports": rewrites each model with a
//        stamp, its preview, and the shared manifest (same keys)
//
// FAKE_BLENDER_MODE changes the behaviour: apply-fail, export-fail,
// export-extra (also touches a model of another object), export-skip-model,
// hang (never ends, for cancelling), and FAKE_BLENDER_LOG names a file each
// start is appended to.
import fs from "node:fs";
import path from "node:path";

const args = process.argv.slice(2);
const mode = process.env.FAKE_BLENDER_MODE ?? "";
const script = args[args.indexOf("-P") + 1] ?? "";
const rest = args.slice(args.indexOf("--") + 1);
if (process.env.FAKE_BLENDER_LOG) fs.appendFileSync(process.env.FAKE_BLENDER_LOG, `${path.basename(script)} ${rest.map((a) => path.basename(a)).join(" ")}\n`);
if (mode === "hang") await new Promise((resolve) => setTimeout(resolve, 10 * 60 * 1000));

const stamp = (file, text) => fs.appendFileSync(file, Buffer.concat([Buffer.from([0]), Buffer.from(text)]));

if (script.endsWith("apply_scene_edits.py")) {
  const job = JSON.parse(fs.readFileSync(rest[0], "utf8"));
  for (const item of job.objects) {
    if (mode === "apply-fail") {
      process.stdout.write(`CODE_LAYER_SCENE_ERROR ${JSON.stringify({ object: item.name, message: "material clay-pink has no Principled BSDF node" })}\n`);
      process.exit(3);
    }
    stamp(item.file, JSON.stringify({ changed: job.changed, assign: item.assign }));
    process.stdout.write(`CODE_LAYER_SCENE ${JSON.stringify({ object: item.name, recolored: Object.keys(job.changed).map((t) => `${job.affix.prefix}${t}`), assigned: item.assign })}\n`);
  }
} else {
  if (mode === "export-fail") {
    process.stderr.write("Traceback (most recent call last):\nError: export failed on purpose\n");
    process.exit(1);
  }
  const root = process.cwd();
  const manifestFile = path.join(root, "models/manifest.json");
  const manifest = JSON.parse(fs.readFileSync(manifestFile, "utf8"));
  for (const name of rest) {
    if (mode !== "export-skip-model") stamp(path.join(root, `models/${name}.glb`), `exported ${name}`);
    stamp(path.join(root, `previews/${name}.png`), `rendered ${name}`);
    manifest[name] = { ...manifest[name], exported: true };
  }
  if (mode === "export-extra") {
    const other = Object.keys(manifest).find((name) => !rest.includes(name));
    stamp(path.join(root, `models/${other}.glb`), "touched");
  }
  fs.writeFileSync(manifestFile, `${JSON.stringify(manifest, null, 2)}\n`);
}
