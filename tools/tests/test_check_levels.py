import json
from pathlib import Path

from levels_lib import check_course

GOOD = {
    "id": "a-01",
    "title": "T",
    "start": {"shape": [2, 3], "axes": ["h", "w"]},
    "solution": [{"op": "rearrange", "pattern": "h w -> w h"}],
    "allowed_ops": ["rearrange"],
    "intro": "Hello",
    "hints": ["hint"],
}


def build(tmp_path: Path, levels: list[dict], renderer="tiles", listed=None) -> Path:
    course = tmp_path / "course"
    (course / "levels").mkdir(parents=True)
    ids = listed if listed is not None else [lv["id"] for lv in levels]
    (course / "course.json").write_text(
        json.dumps(
            {
                "id": "c",
                "title": "C",
                "renderer": renderer,
                "chapters": [{"id": "ch", "title": "Ch", "levels": ids}],
            }
        )
    )
    for lv in levels:
        (course / "levels" / f"{lv['id']}.json").write_text(json.dumps(lv))
    (tmp_path / "assets").mkdir()
    return course


def run(tmp_path, levels, **kw):
    course = build(tmp_path, levels, **kw)
    return check_course(course, tmp_path / "assets")


def mentions(problems, level_id):
    return any(level_id in line for line in problems)


def test_valid_course_passes(tmp_path):
    problems, targets = run(tmp_path, [GOOD])
    assert problems == []
    assert targets["a-01"] == {"shape": [3, 2], "values": [0, 3, 1, 4, 2, 5]}


def test_missing_level_file_fails(tmp_path):
    problems, _ = run(tmp_path, [GOOD], listed=["a-01", "a-02"])
    assert mentions(problems, "a-02")


def test_unlisted_level_file_fails(tmp_path):
    other = {**GOOD, "id": "a-02", "intro": None}
    problems, _ = run(tmp_path, [GOOD, other], listed=["a-01"])
    assert mentions(problems, "a-02")


def test_solution_op_not_allowed_fails(tmp_path):
    bad = {**GOOD, "allowed_ops": ["reduce"]}
    problems, _ = run(tmp_path, [bad])
    assert mentions(problems, "a-01")


def test_first_level_without_intro_fails(tmp_path):
    bad = {k: v for k, v in GOOD.items() if k != "intro"}
    problems, _ = run(tmp_path, [bad])
    assert mentions(problems, "a-01")


def test_tile_cap_exceeded_fails(tmp_path):
    bad = {**GOOD, "start": {"shape": [10, 21], "axes": ["h", "w"]}}
    problems, _ = run(tmp_path, [bad])
    assert mentions(problems, "a-01")


def test_target_equal_to_start_fails(tmp_path):
    bad = {**GOOD, "solution": [{"op": "rearrange", "pattern": "h w -> h w"}]}
    problems, _ = run(tmp_path, [bad])
    assert mentions(problems, "a-01")


def test_failing_solution_reports_einops_error(tmp_path):
    bad = {**GOOD, "solution": [{"op": "rearrange", "pattern": "h w -> w x"}]}
    problems, _ = run(tmp_path, [bad])
    assert any("a-01" in line and "einops" in line for line in problems)
