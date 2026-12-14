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


def main() -> int:
    problems: list[str] = []
    targets: dict[str, dict] = {}
    seen: set[str] = set()
    for course_json in sorted(COURSES.glob("*/course.json")):
        p, t = check_course(course_json.parent, ASSETS, seen)
        problems += p
        targets.update(t)
    for line in problems:
        print(line)
    if problems:
        return 1
    OUT.parent.mkdir(exist_ok=True)
    OUT.write_text(json.dumps(targets, sort_keys=True, indent=1) + "\n")
    print(f"wrote {len(targets)} level targets to {OUT}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
