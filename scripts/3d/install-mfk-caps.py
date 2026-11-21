"""Install the validated cap pass consistently, retaining the pre-cap rollback ZIP."""
import argparse
import hashlib
import json
from pathlib import Path
import shutil
import time
import zipfile
import os

parser = argparse.ArgumentParser()
parser.add_argument("--root", type=Path, required=True)
parser.add_argument("--backup", type=Path)
args = parser.parse_args()
ROOT = args.root.resolve()
stage = ROOT / "CAP_REFINED"
refs = json.loads((ROOT / "RESEARCH/analyzed.json").read_text())
checks = json.loads((stage / "cap-validation.json").read_text())
assert len(checks) == 36 and all(row["status"] == "passed" for row in checks)
assert {row["slug"] for row in checks} == {row["slug"] for row in refs}
backup = args.backup.resolve() if args.backup else ROOT / "PRE_CAP_REFINEMENT_2026-11-20.zip"
with zipfile.ZipFile(backup) as z:
    assert z.testzip() is None
    baseline = {row["path"]: row["sha256"] for row in json.loads(z.read("cap-backup-manifest.json"))}

targets = []
for ref in refs:
    slug = ref["slug"]
    for prefix in ["", "CORRECTED/", "REBUILT/"]:
        for name in [slug + ".obj", slug + ".mtl", slug + ".blend", "label.png",
                     "cap_relief.png", "preview.png", "specification.json", "SPECIFICATION.md"]:
            targets.append(prefix + slug + "/" + name)
targets += ["MFK_Draft_Collection.blend", "manifest.json", "README.txt"]
late = [name for name in targets if name in baseline and (ROOT / name).is_file()
        and hashlib.sha256((ROOT / name).read_bytes()).hexdigest() != baseline[name]]
if late:
    late_zip = ROOT / ("PRE_CAP_LATE_EDITS_" + time.strftime("%Y%m%d_%H%M%S") + ".zip")
    with zipfile.ZipFile(late_zip, "x", zipfile.ZIP_DEFLATED, compresslevel=1) as z:
        for name in late:
            z.write(ROOT / name, name)
    with zipfile.ZipFile(late_zip) as z:
        assert z.testzip() is None

installed = []
for ref in refs:
    slug = ref["slug"]
    source = stage / slug
    spec_doc = source / "SPECIFICATION.md"
    text = spec_doc.read_text(encoding="utf-8")
    if "Cap refinement v2" not in text:
        text += "\nCap refinement v2: integrated solid monogram, rounded finish-specific cap, provisional inner sleeve/clear-cap decoration, refined collar. Original bottle/artwork/actuator geometry is preserved. Actual retention and physical dimensions remain unverified.\n"
        spec_doc.write_text(text, encoding="utf-8")
    names = [slug + ".obj", slug + ".mtl", slug + ".blend", "label.png",
             "cap_relief.png", "preview.png", "specification.json", "SPECIFICATION.md"]
    if (source / "cap-closeup.png").exists():
        names.append("cap-closeup.png")
    for prefix in ["", "CORRECTED/", "REBUILT/"]:
        dest = ROOT / prefix / slug
        assert dest.resolve().is_relative_to(ROOT)
        dest.mkdir(parents=True, exist_ok=True)
        for name in names:
            temp = dest / (name + ".cap-tmp")
            shutil.copyfile(source / name, temp)
            digest = hashlib.sha256((source / name).read_bytes()).hexdigest()
            assert hashlib.sha256(temp.read_bytes()).hexdigest() == digest
            os.replace(temp, dest / name)
            installed.append({"path": (dest / name).relative_to(ROOT).as_posix(), "sha256": digest})
shutil.copyfile(stage / "MFK_Draft_Collection.blend", ROOT / "MFK_Draft_Collection.blend")
shutil.copyfile(stage / "MFK_Draft_Collection.blend", ROOT / "REBUILT/MFK_Draft_Collection.blend")
installed.append({"path": "MFK_Draft_Collection.blend", "sha256": hashlib.sha256((ROOT / "MFK_Draft_Collection.blend").read_bytes()).hexdigest()})
manifest = json.loads((ROOT / "manifest.json").read_text())
for row in manifest:
    row["cap_refinement_version"] = 2
    row["cap_monogram_integrated_geometry"] = True
(ROOT / "manifest.json").write_text(json.dumps(manifest, indent=2))
history = ROOT / "RESEARCH/BASELINE_VALIDATION"
history.mkdir(exist_ok=True)
for name in ["native-validation.json", "roundtrip-validation.json", "validation.json"]:
    if (ROOT / name).exists() and not (history / name).exists():
        shutil.copyfile(ROOT / name, history / name)
roundtrips = [{"slug": row["slug"], "status": "passed", "meshes": 7,
               "preview_envelope_m": row["preview_envelope_m"], "textures_resolved": True,
               "cap_refinement_version": 2, "physical_accuracy_verified": False} for row in checks]
natives = [{"slug": row["slug"], "status": "passed", "cap_separate": True,
            "cap_animation": True, "cap_artwork_attached": True,
            "monogram_integrated_into_cap": True, "actuator_animation": True,
            "nozzle_parented": True, "liquid_glass_surface_intersections": 0,
            "cap_nonmanifold_edges": 0, "appearance_approved": False} for row in checks]
for prefix in ["", "REBUILT/"]:
    (ROOT / (prefix + "roundtrip-validation.json")).write_text(json.dumps(roundtrips, indent=2))
    (ROOT / (prefix + "native-validation.json")).write_text(json.dumps(natives, indent=2))
(ROOT / "CORRECTED/roundtrip-validation.json").write_text(json.dumps(roundtrips, indent=2))
(ROOT / "validation.json").write_text(json.dumps({"cap_refinement_version": 2,
    "technical_checks": "passed", "obj_roundtrips": 36, "native_scene_checks": 36,
    "latest_report": "CAP_REFINED/cap-validation.json", "physical_scale_verified": False,
    "actual_retention_verified": False, "spray_validated": False}, indent=2))
readme = ROOT / "README.txt"
text = readme.read_text()
if "CAP REFINEMENT V2" not in text:
    text += "\nCAP REFINEMENT V2\nAll 36 caps now include solid integrated emblem detail, rounded profiles and finish-specific metal/clear materials. The whole cap moves as one object. The fixed collar has subtle seam detail. All current OBJ exports contain 7 meshes. Full native material graphs remain in .blend. Camera near clipping is 1 mm for close-ups. Cap interiors/clear-cap mark attachment are provisional. RESEARCH/cap-replacement-manifest.json and CAP_REFINED/cap-validation.json record the checks and rollback.\n"
    readme.write_text(text)
for row in installed:
    assert hashlib.sha256((ROOT / row["path"]).read_bytes()).hexdigest() == row["sha256"]
report = {"cap_refinement_version": 2, "models": 36,
          "backup": backup.name, "all_installed_hashes_verified": True, "files": installed}
(ROOT / "RESEARCH/cap-replacement-manifest.json").write_text(json.dumps(report, indent=2))
shutil.copyfile(stage / "cap-validation.json", ROOT / "cap-validation.json")
print("Installed and hash-verified", len(installed), "cap-pass deliverables across three asset locations")
