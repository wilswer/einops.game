"""Level checking with real einops: mirrors src/game/level.ts and the engine."""

import json
import math
from pathlib import Path

import einops
import numpy as np

from par_search import find_one_step

TILE_CAP = 200
PIXEL_CAP = 4096
MAX_RANK = 4


def make_start(start: dict, assets_dir: Path) -> np.ndarray:
    """Build the start tensor (float64), like makeStart in src/game/level.ts."""
    shape = list(start["shape"])
    fill = start.get("fill", "arange")
    n = math.prod(shape)
    if fill == "arange":
        flat = np.arange(n, dtype=np.float64)
    elif isinstance(fill, dict) and "values" in fill:
        flat = np.array(fill["values"], dtype=np.float64)
        if flat.size != n:
            raise ValueError(f"fill has {flat.size} values, shape {shape} needs {n}")
    elif isinstance(fill, dict) and "image" in fill:
        image = json.loads((assets_dir / f"{fill['image']}.json").read_text())
        if list(image["shape"]) != shape:
            raise ValueError(
                f"image '{fill['image']}' has shape {image['shape']}, level wants {shape}"
            )
        flat = np.array(image["values"], dtype=np.float64)
    else:
        raise ValueError(f"unknown fill {fill!r}")
    return flat.reshape(shape)


def apply_step(x: np.ndarray, step: dict) -> np.ndarray:
    sizes = step.get("sizes") or {}
    op = step["op"]
    if op == "rearrange":
        y = einops.rearrange(x, step["pattern"], **sizes)
    elif op == "reduce":
        y = einops.reduce(x, step["pattern"], step["reduction"], **sizes)
    elif op == "repeat":
        y = einops.repeat(x, step["pattern"], **sizes)
    else:
        raise ValueError(f"unknown op {op!r}")
    return np.asarray(y, dtype=np.float64)


def apply_steps(x: np.ndarray, steps: list[dict]) -> list[np.ndarray]:
    """Every intermediate result, one per step."""
    out = []
    for step in steps:
        x = apply_step(x, step)
        out.append(x)
    return out


def _load(path: Path):
    return json.loads(path.read_text())


def _check_level(level_id, level, renderer, assets_dir, is_first, problems, warnings):
    """Return the target dict for a level, or None if it could not be built."""
    p = problems.append
    start = level.get("start", {})
    shape, axes = start.get("shape", []), start.get("axes", [])
    if len(axes) != len(shape):
        p(
            f"level {level_id}: start.axes has {len(axes)} names, shape has rank {len(shape)}"
        )
    if level.get("mode") not in ("learn", "puzzle"):
        p(f'level {level_id}: mode must be "learn" or "puzzle"')
    if not level.get("hints"):
        p(f"level {level_id}: hints is empty")
    if is_first and not level.get("intro"):
        p(f"level {level_id}: first level of its chapter has no intro")
    allowed = set(level.get("allowed_ops", []))
    for step in level.get("solution", []):
        if step.get("op") not in allowed:
            p(f"level {level_id}: solution uses {step.get('op')!r}, not in allowed_ops")

    cap = PIXEL_CAP if renderer == "pixels" else TILE_CAP

    def check_size(what, arr):
        if arr.ndim > MAX_RANK:
            p(f"level {level_id}: {what} has rank {arr.ndim} > {MAX_RANK}")
        if arr.size > cap:
            p(f"level {level_id}: {what} has {arr.size} elements > {cap}")

    try:
        x0 = make_start(start, assets_dir)
    except Exception as e:  # noqa: BLE001
        p(f"level {level_id}: cannot build start: {e}")
        return None
    check_size("start", x0)
    x = x0
    for i, step in enumerate(level.get("solution", []), 1):
        try:
            x = apply_step(x, step)
        except Exception as e:  # noqa: BLE001 - report any einops failure
            p(f"level {level_id}: solution step {i} fails in einops: {e}")
            return None
        check_size(f"step {i} result" if i < len(level["solution"]) else "target", x)
    if x.shape == x0.shape and np.array_equal(x, x0):
        p(f"level {level_id}: target equals start")
    par = len(level.get("solution", []))
    if par >= 2:
        result = find_one_step(x0, x)
        if result.found:
            p(f"{level_id}: par is {par} but a 1-step solution exists: {result.found}")
        elif not result.exhausted:
            warnings.append(f"{level_id}: shorter-solution search hit its cap")
    return {"shape": list(x.shape), "values": x.reshape(-1).tolist()}


def check_course(
    course_dir: Path,
    assets_dir: Path,
    seen_ids: set[str] | None = None,
    warnings: list[str] | None = None,
) -> tuple[list[str], dict[str, dict]]:
    """Check one course folder. Returns (problems, {level_id: target}).

    Non-failing notes (search caps) are appended to `warnings` if given.
    """
    warnings = warnings if warnings is not None else []
    problems: list[str] = []
    targets: dict[str, dict] = {}
    seen = seen_ids if seen_ids is not None else set()
    course = _load(course_dir / "course.json")
    cid = course["id"]
    renderer = course.get("renderer", "tiles")
    levels_dir = course_dir / "levels"

    listed: list[str] = []
    firsts: set[str] = set()
    for chapter in course.get("chapters", []):
        ids = chapter.get("levels", [])
        if not ids:
            problems.append(
                f"chapter {chapter.get('id')}: chapter {chapter.get('id')} has no levels"
            )
        else:
            firsts.add(ids[0])
        listed.extend(ids)

    files = (
        {f.stem for f in levels_dir.glob("*.json")} if levels_dir.is_dir() else set()
    )
    for lid in sorted(set(listed) - files):
        problems.append(
            f"level {lid}: listed in course {cid} but levels/{lid}.json is missing"
        )
    for lid in sorted(files - set(listed)):
        problems.append(f"level {lid}: levels/{lid}.json is not listed in course {cid}")

    for lid in listed:
        if lid in seen:
            problems.append(f"level {lid}: duplicate level id")
            continue
        seen.add(lid)
        if lid not in files:
            continue
        level = _load(levels_dir / f"{lid}.json")
        if level.get("id") != lid:
            problems.append(f"level {lid}: file id is {level.get('id')!r}")
        target = _check_level(
            lid,
            level,
            level.get("renderer", renderer),
            assets_dir,
            lid in firsts,
            problems,
            warnings,
        )
        if target is not None:
            targets[lid] = target
    return problems, targets
