"""Check every course with real einops and write fixtures/level-targets.json.

Usage: uv run --project tools python tools/check_levels.py
"""

import json
import sys
from pathlib import Path

from levels_lib import check_course

ROOT = Path(__file__).resolve().parent.parent
COURSES = ROOT / "src" / "content" / "courses"
ASSETS = ROOT / "src" / "content" / "assets"
OUT = ROOT / "fixtures" / "level-targets.json"


def write_targets(courses_dir: Path, assets_dir: Path, out: Path) -> int:
    """Check every course under courses_dir; write targets to out if clean."""
    problems: list[str] = []
    targets: dict[str, dict] = {}
    warnings: list[str] = []
    seen: set[str] = set()
    for course_json in sorted(courses_dir.glob("*/course.json")):
        p, t = check_course(course_json.parent, assets_dir, seen, warnings)
        problems += p
        targets.update(t)
    for line in warnings:
        print(f"warning: {line}")
    for line in problems:
        print(line)
    if problems:
        return 1
    out.parent.mkdir(exist_ok=True)
    out.write_text(json.dumps(targets, sort_keys=True, indent=1) + "\n")
    print(f"wrote {len(targets)} level targets to {out}")
    return 0


def main() -> int:
    return write_targets(COURSES, ASSETS, OUT)


if __name__ == "__main__":
    sys.exit(main())
