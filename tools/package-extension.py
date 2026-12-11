"""Build local Chrome and Firefox store archives from the same extension code."""

import argparse
import json
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / "extension"
FIREFOX_BACKGROUND = (
    '<!doctype html>\n<meta charset="utf-8">\n'
    '<script type="module" src="background.js"></script>\n'
)


def build(browser, output):
    manifest = json.loads((SOURCE / "manifest.json").read_text())
    if browser == "firefox":
        manifest.pop("minimum_chrome_version")
        manifest["background"] = {"page": "background.html"}
        manifest["browser_specific_settings"] = {
            "gecko": {
                "id": "rushour-cf@joyboy147.github.io",
                "strict_min_version": "140.0",
                "data_collection_permissions": {"required": ["authenticationInfo"]},
            }
        }
    archive = output / f"rusHour-{browser}-{manifest['version']}.zip"
    files = sorted(
        path for path in SOURCE.glob("*")
        if path.is_file() and path.suffix in {".js", ".css", ".html"}
    )
    files.extend(sorted((SOURCE / "icons").glob("*.png")))
    with ZipFile(archive, "w", compression=ZIP_DEFLATED) as package:
        for path in files:
            package.write(path, path.relative_to(SOURCE).as_posix())
        package.writestr("manifest.json", json.dumps(manifest, indent=2) + "\n")
        if browser == "firefox":
            package.writestr("background.html", FIREFOX_BACKGROUND)
    return archive


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", type=Path, default=ROOT / "dist", help="Output directory")
    args = parser.parse_args()
    args.output.mkdir(parents=True, exist_ok=True)
    for target in ("chrome", "firefox"):
        print(build(target, args.output))
