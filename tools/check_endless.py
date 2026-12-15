"""Check the endless-mode sample with real einops and write the verified fixture.

Reads fixtures/endless-sample.json (written by `npm run endless:sample`) and
writes fixtures/endless-verified.json: each entry plus the einops target.

Usage: uv run --project tools python tools/check_endless.py
"""

import json
import sys
from pathlib import Path

import numpy as np

from levels_lib import MAX_RANK, TILE_CAP, apply_step, make_start
from par_search import find_one_step

ROOT = Path(__file__).resolve().parent.parent
SAMPLE = ROOT / "fixtures" / "endless-sample.json"
OUT = ROOT / "fixtures" / "endless-verified.json"

STEP_COUNT = {"easy": 1, "medium": 1, "hard": 2}


def check_puzzle(p: dict) -> tuple[list[str], dict | None]:
    """Return (problems, entry); entry is p plus its einops target, or None."""
    name = f"{p['difficulty']}/{p['seed']}"
    problems: list[str] = []
    start = p["start"]
    if len(start["shape"]) != len(start["axes"]):
        problems.append(f"{name}: shape and axes differ in length")
    if "fill" in start:
        problems.append(f"{name}: start has a fill")
    steps = p["solution"]
    want = STEP_COUNT[p["difficulty"]]
    if len(steps) != want:
        problems.append(f"{name}: {len(steps)} steps, expected {want}")
    if problems:
        return problems, None

    x = start_tensor = make_start(start, Path("."))
    for i, step in enumerate(steps, 1):
        try:
            y = apply_step(x, step)
        except Exception as e:  # noqa: BLE001 - report any einops failure
            return [f"{name}: step {i} fails in einops: {e}"], None
        if y.ndim > MAX_RANK:
            problems.append(f"{name}: step {i} has rank {y.ndim} > {MAX_RANK}")
        if y.size > TILE_CAP:
            problems.append(f"{name}: step {i} has {y.size} elements > {TILE_CAP}")
        if y.shape == x.shape and np.array_equal(y, x):
            problems.append(f"{name}: step {i} changes nothing")
        x = y
    target = x
    if target.shape == start_tensor.shape and np.array_equal(target, start_tensor):
        problems.append(f"{name}: the target equals the start")

    if p["difficulty"] == "hard":
        if target.size <= start_tensor.size:
            r = find_one_step(start_tensor, target)
            if r.found is not None:
                problems.append(f"{name}: one call does it: {r.found}")
            elif not r.exhausted:
                problems.append(f"{name}: search incomplete")
        else:
            ops = [s["op"] for s in steps]
            if ops != ["reduce", "repeat"]:
                problems.append(f"{name}: growing target built by {ops}")
            if set(start_tensor.ravel()) <= set(target.ravel()):
                problems.append(f"{name}: growing target keeps every start value")

    if problems:
        return problems, None
    entry = {
        **p,
        "target": {
            "shape": list(target.shape),
            "values": [float(v) for v in target.ravel()],
        },
    }
    return [], entry


def write_verified(sample: Path, out: Path) -> int:
    """Check every sample entry; write the verified entries to out if clean."""
    problems: list[str] = []
    entries: list[dict] = []
    for p in json.loads(sample.read_text()):
        pr, entry = check_puzzle(p)
        problems += pr
        if entry is not None:
            entries.append(entry)
    for line in problems:
        print(line)
    if problems:
        return 1
    out.parent.mkdir(exist_ok=True)
    out.write_text(json.dumps(entries, indent=1) + "\n")
    print(f"wrote {len(entries)} verified puzzles to {out}")
    return 0


def main() -> int:
    return write_verified(SAMPLE, OUT)


if __name__ == "__main__":
    sys.exit(main())
