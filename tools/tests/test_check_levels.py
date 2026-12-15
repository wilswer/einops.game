import json
from pathlib import Path

from check_levels import write_targets
from levels_lib import check_course

GOOD = {
    "id": "a-01",
    "title": "T",
    "mode": "learn",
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


def test_empty_chapter_is_named_once(tmp_path):
    problems, _ = run(tmp_path, [], listed=[])
    assert problems == ["chapter ch has no levels"]


def test_solution_op_not_allowed_fails(tmp_path):
    bad = {**GOOD, "allowed_ops": ["reduce"]}
    problems, _ = run(tmp_path, [bad])
    assert mentions(problems, "a-01")


def test_missing_mode_is_a_problem(tmp_path):
    bad = {k: v for k, v in GOOD.items() if k != "mode"}
    problems, _ = run(tmp_path, [bad])
    assert 'level a-01: mode must be "learn" or "puzzle"' in problems


def test_unknown_mode_is_a_problem(tmp_path):
    problems, _ = run(tmp_path, [{**GOOD, "mode": "hard"}])
    assert 'level a-01: mode must be "learn" or "puzzle"' in problems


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


def test_empty_chapter_fails(tmp_path):
    course = build(tmp_path, [GOOD])
    doc = json.loads((course / "course.json").read_text())
    doc["chapters"].append({"id": "empty-ch", "title": "E", "levels": []})
    (course / "course.json").write_text(json.dumps(doc))
    problems, _ = check_course(course, tmp_path / "assets")
    assert mentions(problems, "empty-ch")


def test_duplicate_id_within_course_fails(tmp_path):
    problems, _ = run(tmp_path, [GOOD], listed=["a-01", "a-01"])
    assert any("a-01" in line and "duplicate" in line for line in problems)


def test_duplicate_id_across_courses_fails(tmp_path):
    seen: set[str] = set()
    first = build(tmp_path / "one", [GOOD])
    second = build(tmp_path / "two", [GOOD])
    assert check_course(first, tmp_path / "one" / "assets", seen)[0] == []
    problems, _ = check_course(second, tmp_path / "two" / "assets", seen)
    assert any("a-01" in line and "duplicate" in line for line in problems)


def test_par_two_level_with_one_step_solution_fails(tmp_path):
    two = {
        **GOOD,
        "start": {"shape": [2, 3, 4], "axes": ["b", "h", "w"]},
        "solution": [
            {"op": "rearrange", "pattern": "b h w -> h b w"},
            {"op": "rearrange", "pattern": "h b w -> h (b w)"},
        ],
    }
    problems, _ = run(tmp_path, [two])
    assert any(
        "a-01" in line and "par is 2" in line and "1-step solution" in line
        for line in problems
    )


def test_par_two_level_without_one_step_solution_passes(tmp_path):
    two = {
        **GOOD,
        "start": {
            "shape": [3, 4],
            "axes": ["h", "w"],
            "fill": {"values": [1, 2, 3, 6, 0, 0, 4, 4, 2, 2, 2, 2]},
        },
        "solution": [
            {"op": "reduce", "pattern": "h w -> h", "reduction": "mean"},
            {"op": "repeat", "pattern": "h -> h w", "sizes": {"w": 4}},
        ],
        "allowed_ops": ["reduce", "repeat"],
    }
    problems, _ = run(tmp_path, [two])
    assert problems == []


def test_cli_writes_identical_targets_twice(tmp_path):
    courses = tmp_path / "courses"
    # Listed out of order, so sorted keys differ from insertion order.
    build(courses / "x", [{**GOOD, "id": "a-02"}, GOOD])
    out = tmp_path / "out" / "targets.json"
    assert write_targets(courses / "x", courses / "x" / "assets", out) == 0
    first = out.read_bytes()
    assert write_targets(courses / "x", courses / "x" / "assets", out) == 0
    assert out.read_bytes() == first
    assert first.endswith(b"\n")
    doc = json.loads(first)
    assert list(doc) == sorted(doc)
    assert doc["a-01"]["values"] == [0, 3, 1, 4, 2, 5]
