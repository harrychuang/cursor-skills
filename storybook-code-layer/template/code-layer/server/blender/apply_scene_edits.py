"""Apply a Code Layer AI run's 3D edits to Blender sources in a working copy.

    Blender -b --factory-startup --disable-autoexec --python-exit-code 1 \
        -P apply_scene_edits.py -- <job.json>

The job (written by server/scene-build.mjs, outside the copy):

    {
      "affix":   {"prefix": "clay-", "suffix": ""},      # material name of a token
      "palette": {"pink": "#F28CA8", ...},              # every token after the edit
      "changed": {"pink": "#F28CA8"},                   # tokens whose color changed
      "objects": [{"name": "bunny", "file": "<copy>/blender/source/bunny.blend",
                   "parts": ["nose", ...],              # mesh objects the model exports
                   "assign": [{"part": "nose", "from": null, "token": "crystal"}]}]
    }

For each object: every material of a changed token gets the new color (Base
Color of its Principled BSDF and the viewport color, sRGB to linear as the
palette's own material builder does); each assignment replaces the matching
material slots with the target token's material, copying a token material when
the file has none. The file is saved without a .blend1 backup. One line per
object on stdout: CODE_LAYER_SCENE {json}; a failure prints
CODE_LAYER_SCENE_ERROR {json} and exits with 3.
"""
import json
import sys

import bpy


class Failure(Exception):
    pass


def srgb_to_linear(c):
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def hex_to_linear(value):
    value = value.lstrip("#")
    return tuple(srgb_to_linear(int(value[i:i + 2], 16) / 255) for i in (0, 2, 4))


def principled(material):
    if not material.use_nodes or material.node_tree is None:
        return None
    return next((n for n in material.node_tree.nodes if n.type == "BSDF_PRINCIPLED"), None)


def set_color(material, value):
    node = principled(material)
    if node is None:
        raise Failure(f"material {material.name} has no Principled BSDF node")
    rgb = hex_to_linear(value)
    node.inputs["Base Color"].default_value = (*rgb, 1.0)
    material.diffuse_color = (*rgb, 1.0)


def main():
    job_file = sys.argv[sys.argv.index("--") + 1]
    with open(job_file, encoding="utf-8") as handle:
        job = json.load(handle)
    prefix = job["affix"]["prefix"]
    suffix = job["affix"]["suffix"]

    def token_of(name):
        if name.startswith(prefix) and name.endswith(suffix) and len(name) > len(prefix) + len(suffix):
            return name[len(prefix):len(name) - len(suffix)] if suffix else name[len(prefix):]
        return None

    def material_for(token, template):
        name = f"{prefix}{token}{suffix}"
        material = bpy.data.materials.get(name)
        if material is None:
            material = template.copy()
            material.name = name
            set_color(material, job["palette"][token])
        return material

    # No .blend1 next to the saved file: the copy must hold only expected changes.
    bpy.context.preferences.filepaths.save_version = 0
    for item in job["objects"]:
        current = item["name"]
        try:
            bpy.ops.wm.open_mainfile(filepath=item["file"], load_ui=False)
            recolored = []
            for material in bpy.data.materials:
                token = token_of(material.name)
                if token in job["changed"]:
                    set_color(material, job["changed"][token])
                    recolored.append(material.name)
            assigned = []
            for edit in item["assign"]:
                names = [edit["part"]] if edit.get("part") else item["parts"]
                matched = 0
                replaced = 0
                for name in names:
                    obj = bpy.data.objects.get(name)
                    if obj is None or obj.type != "MESH":
                        if edit.get("part"):
                            raise Failure(f"{current} has no mesh object {name}")
                        continue
                    for slot in obj.material_slots:
                        token = token_of(slot.material.name) if slot.material else None
                        if token is None or (edit.get("from") and token != edit["from"]):
                            continue
                        matched += 1
                        if token == edit["token"]:
                            continue
                        slot.material = material_for(edit["token"], slot.material)
                        replaced += 1
                if matched == 0:
                    raise Failure(f"no palette material of {current} matched {json.dumps(edit)}")
                assigned.append({**edit, "slots": replaced})
            bpy.ops.wm.save_mainfile(filepath=item["file"])
            print("CODE_LAYER_SCENE " + json.dumps({"object": current, "recolored": recolored, "assigned": assigned}), flush=True)
        except Failure as failure:
            print("CODE_LAYER_SCENE_ERROR " + json.dumps({"object": current, "message": str(failure)}), flush=True)
            sys.exit(3)


main()
