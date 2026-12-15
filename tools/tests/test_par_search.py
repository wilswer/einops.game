import einops
import numpy as np

from par_search import find_one_step


def _arange(*shape):
    return np.arange(int(np.prod(shape)), dtype=np.float64).reshape(shape)


def test_finds_merged_rearrange():
    x = _arange(2, 3, 4)
    target = einops.rearrange(x, "b h w -> h (b w)")
    result = find_one_step(x, target)
    assert result.found is not None
    assert result.found.startswith("rearrange(")
    got = eval(result.found, {"rearrange": einops.rearrange, "x": x})
    assert np.array_equal(got, target)


def test_finds_one_step_reduce():
    x = _arange(2, 3, 4)
    target = einops.reduce(x, "b h w -> b h", "sum")
    result = find_one_step(x, target)
    assert result.found is not None
    assert result.found.startswith("reduce(")


def test_reduce_then_repeat_has_no_one_step():
    x = np.array([[1, 2, 3, 6], [0, 0, 4, 4], [2, 2, 2, 2]], dtype=np.float64)
    target = einops.repeat(einops.reduce(x, "h w -> h", "mean"), "h -> h w", w=4)
    result = find_one_step(x, target)
    assert result.found is None
    assert result.exhausted


def test_cap_reports_not_exhausted():
    x = _arange(2, 3, 4)
    # A scrambled target no single einops call reproduces.
    target = einops.rearrange(x, "b h w -> (h b w)")[::-1].reshape(3, 8).copy()
    target[0, 0], target[1, 1] = target[1, 1], target[0, 0]
    result = find_one_step(x, target, max_candidates=1)
    assert result.found is None
    assert result.exhausted is False


def test_growing_target_reports_not_exhausted():
    # The search tries no repeat calls, so it can't rule out a larger target.
    x = _arange(2, 3)
    target = einops.repeat(x, "h w -> h w c", c=2)
    result = find_one_step(x, target)
    assert result.found is None
    assert result.exhausted is False


def test_finds_rearrange_that_needs_a_split():
    # Regression: split sizes were never passed to einops, so every candidate
    # with a split raised and was skipped, and this one-call solution was missed.
    x = _arange(2, 6)
    target = einops.rearrange(einops.rearrange(x, "a b -> (a b)"), "(p q) -> p q", p=4)
    result = find_one_step(x, target)
    assert result.found is not None
    got = eval(result.found, {"rearrange": einops.rearrange, "x": x})
    assert np.array_equal(got, target)


def test_finds_pooling_reduce():
    x = _arange(4, 4)
    target = einops.reduce(x, "(h h2) (w w2) -> h w", "max", h2=2, w2=2)
    result = find_one_step(x, target)
    assert result.found is not None and result.found.startswith("reduce(")
    got = eval(result.found, {"reduce": einops.reduce, "x": x})
    assert np.array_equal(got, target)


def test_misaligned_reshape_has_no_one_step():
    x = _arange(2, 6)
    target = einops.rearrange(einops.rearrange(x, "a b -> (a b)"), "(p q) -> p q", p=3)
    result = find_one_step(x, target)
    assert result.found is None
    assert result.exhausted
