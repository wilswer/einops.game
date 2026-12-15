"""Search for a single einops call (rearrange or reduce) that reproduces a target."""

from dataclasses import dataclass
from itertools import combinations, permutations, product

import einops
import numpy as np

REDUCTIONS = ("mean", "sum", "max", "min")


@dataclass
class SearchResult:
    found: str | None  # e.g. "rearrange(x, 'b h w -> h (b w)')"
    exhausted: bool  # False when max_candidates was hit or the target grew


class _CapReached(Exception):
    pass


def _factorizations(n: int) -> list[list[int]]:
    """Ordered factorizations of n into factors > 1 (n == 1 gives [[]])."""
    if n == 1:
        return [[]]
    out = []
    for f in range(2, n + 1):
        if n % f == 0:
            out += [[f] + rest for rest in _factorizations(n // f)]
    return out


def _group(axes: list[tuple[str, int]], target_shape) -> str | None:
    """Greedily group consecutive axes into the target dims, or None."""
    parts, i = [], 0
    for dim in target_shape:
        if dim == 1:
            parts.append("1")
            continue
        names, prod = [], 1
        while i < len(axes) and prod < dim:
            names.append(axes[i][0])
            prod *= axes[i][1]
            i += 1
        if prod != dim:
            return None
        parts.append(names[0] if len(names) == 1 else "(" + " ".join(names) + ")")
    return " ".join(parts) if i == len(axes) else None


def find_one_step(
    x: np.ndarray, target: np.ndarray, max_candidates: int = 20_000
) -> SearchResult:
    if target.size > x.size:
        # Neither rearrange nor reduce can grow a tensor, and repeat isn't
        # searched: the search can't rule out a one-step solution.
        return SearchResult(None, False)
    count = 0

    def try_call(
        pattern: str, reduction: str | None, sizes: dict[str, int]
    ) -> str | None:
        nonlocal count
        if count >= max_candidates:
            raise _CapReached
        count += 1
        kwargs = "".join(f", {n}={f}" for n, f in sizes.items())
        try:
            if reduction is None:
                y = einops.rearrange(x, pattern, **sizes)
                call = f"rearrange(x, '{pattern}'{kwargs})"
            else:
                y = einops.reduce(x, pattern, reduction, **sizes)
                call = f"reduce(x, '{pattern}', '{reduction}'{kwargs})"
        except Exception:  # noqa: BLE001 - an invalid candidate is just skipped
            return None
        y = np.asarray(y, dtype=np.float64)
        if y.shape == target.shape and np.allclose(y, target):
            return call
        return None

    try:
        for split in product(*(_factorizations(d) for d in x.shape)):
            axes: list[tuple[str, int]] = []
            lhs = []
            sizes: dict[str, int] = {}
            for factors in split:
                names = []
                for f in factors:
                    names.append(f"e{len(axes)}")
                    axes.append((names[-1], f))
                    if len(factors) > 1:
                        sizes[names[-1]] = f
                if not names:
                    lhs.append("1")
                elif len(names) == 1:
                    lhs.append(names[0])
                else:
                    lhs.append("(" + " ".join(names) + ")")
            lhs_str = " ".join(lhs)

            if x.size == target.size:
                for perm in permutations(axes):
                    rhs = _group(list(perm), target.shape)
                    if rhs is not None:
                        hit = try_call(f"{lhs_str} -> {rhs}", None, sizes)
                        if hit:
                            return SearchResult(hit, True)
            elif target.size < x.size:
                for k in range(1, len(axes) + 1):
                    for dropped in combinations(range(len(axes)), k):
                        kept = [a for i, a in enumerate(axes) if i not in dropped]
                        if int(np.prod([s for _, s in kept])) != target.size:
                            continue
                        for perm in permutations(kept):
                            rhs = _group(list(perm), target.shape)
                            if rhs is None:
                                continue
                            for red in REDUCTIONS:
                                hit = try_call(f"{lhs_str} -> {rhs}", red, sizes)
                                if hit:
                                    return SearchResult(hit, True)
    except _CapReached:
        return SearchResult(None, False)
    return SearchResult(None, True)
