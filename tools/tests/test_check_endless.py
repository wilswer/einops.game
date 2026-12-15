import json

from check_endless import check_puzzle, write_verified


def _p(difficulty, shape, axes, solution):
    return {
        "difficulty": difficulty,
        "seed": "t",
        "start": {"shape": shape, "axes": axes},
        "solution": solution,
    }


def test_good_easy_puzzle_passes_with_the_einops_target():
    problems, entry = check_puzzle(
        _p(
            "easy",
            [2, 3],
            ["h", "w"],
            [{"op": "rearrange", "pattern": "h w -> w h", "sizes": {}}],
        )
    )
    assert problems == []
    assert entry["target"] == {
        "shape": [3, 2],
        "values": [0.0, 3.0, 1.0, 4.0, 2.0, 5.0],
    }


def test_hard_puzzle_that_one_call_does_fails():
    steps = [
        {"op": "rearrange", "pattern": "a b -> (a b)", "sizes": {}},
        {"op": "rearrange", "pattern": "(p q) -> p q", "sizes": {"p": 4}},
    ]
    problems, _ = check_puzzle(_p("hard", [2, 6], ["a", "b"], steps))
    assert any("one call does it" in p for p in problems)


def test_growing_hard_puzzle_must_reduce_then_repeat():
    steps = [
        {"op": "rearrange", "pattern": "h w -> w h", "sizes": {}},
        {"op": "repeat", "pattern": "w h -> w h r", "sizes": {"r": 2}},
    ]
    problems, _ = check_puzzle(_p("hard", [2, 3], ["h", "w"], steps))
    assert problems


def test_step_that_changes_nothing_fails():
    problems, _ = check_puzzle(
        _p(
            "easy",
            [2, 3],
            ["h", "w"],
            [{"op": "rearrange", "pattern": "h w -> h w", "sizes": {}}],
        )
    )
    assert problems


def test_wrong_step_count_fails():
    steps = [{"op": "rearrange", "pattern": "h w -> w h", "sizes": {}}] * 2
    problems, _ = check_puzzle(_p("easy", [2, 3], ["h", "w"], steps))
    assert problems


def test_write_verified_writes_only_when_clean(tmp_path):
    good = _p(
        "easy",
        [2, 3],
        ["h", "w"],
        [{"op": "rearrange", "pattern": "h w -> w h", "sizes": {}}],
    )
    bad = _p(
        "easy",
        [2, 3],
        ["h", "w"],
        [{"op": "rearrange", "pattern": "h w -> h w", "sizes": {}}],
    )
    sample, out = tmp_path / "s.json", tmp_path / "v.json"
    sample.write_text(json.dumps([good, bad]))
    assert write_verified(sample, out) == 1 and not out.exists()
    sample.write_text(json.dumps([good]))
    assert write_verified(sample, out) == 0
    assert json.loads(out.read_text())[0]["target"]["shape"] == [3, 2]
