"""Generate fixtures/einops-golden.json by running real einops.

Usage: uv run --project tools python tools/make_fixtures.py
"""

import json
import math
import random
import re
from pathlib import Path

import einops
import numpy as np

from golden_cases import HAND_CASES

OUT = Path(__file__).resolve().parent.parent / "fixtures" / "einops-golden.json"
NAMES = list("abcdefghijkmnpqwxyz")
DIMS = [1, 2, 3, 4, 6]
N_GENERATED = 300


def make_input(shape, fill):
    n = math.prod(shape)
    if fill == "arange":
        flat = np.arange(n, dtype=np.float64)
    else:
        flat = np.array([(i * 37 + 11) % 101 for i in range(n)], dtype=np.float64)
    return flat.reshape(shape)


SET_LITERAL = re.compile(r"\{('[^']*'(?:, '[^']*')*)\}")


def stable_message(e):
    """str(e) with set literals sorted: einops prints sets in hash order."""

    def sort_set(m):
        return "{" + ", ".join(sorted(m.group(1).split(", "))) + "}"

    return SET_LITERAL.sub(sort_set, str(e))


def run_einops(shape, fill, op, pattern, reduction, sizes):
    x = make_input(shape, fill)
    try:
        if op == "rearrange":
            y = einops.rearrange(x, pattern, **sizes)
        elif op == "reduce":
            y = einops.reduce(x, pattern, reduction, **sizes)
        else:
            y = einops.repeat(x, pattern, **sizes)
    except Exception as e:  # noqa: BLE001 - any einops failure is the expectation
        return {"error": stable_message(e)}
    y = np.asarray(y, dtype=np.float64)
    return {"shape": list(y.shape), "values": y.reshape(-1).tolist()}


def build_case(name, shape, fill, op, pattern, reduction, sizes):
    step = {"op": op, "pattern": pattern, "sizes": sizes}
    if reduction is not None:
        step["reduction"] = reduction
    return {
        "name": name,
        "shape": shape,
        "fill": fill,
        "step": step,
        "expect": run_einops(shape, fill, op, pattern, reduction, sizes),
    }


def factorize(rng, dim):
    """Split dim into 1-3 factors (product == dim)."""
    if dim == 1 or rng.random() < 0.6:
        return [dim]
    divisors = [d for d in range(2, dim) if dim % d == 0]
    if not divisors:
        return [dim]
    f = rng.choice(divisors)
    return [f, dim // f]


def group_randomly(rng, items):
    """Partition a list into consecutive groups; each group is a list."""
    groups, cur = [], []
    for it in items:
        cur.append(it)
        if rng.random() < 0.5:
            groups.append(cur)
            cur = []
    if cur:
        groups.append(cur)
    return groups


def fmt(groups):
    return " ".join(g[0] if len(g) == 1 else "(" + " ".join(g) + ")" for g in groups)


def random_case(rng, i):
    while True:
        rank = rng.randint(1, 4)
        shape = [rng.choice(DIMS) for _ in range(rank)]
        if math.prod(shape) <= 200:
            break
    names = iter(rng.sample(NAMES, len(NAMES)))
    sizes = {}
    left_groups, elems = [], {}
    for dim in shape:
        fs = factorize(rng, dim)
        ns = [next(names) for _ in fs]
        for n, f in zip(ns, fs):
            elems[n] = f
        if len(ns) > 1:
            # Give all sizes but one (sometimes all).
            skip = rng.randrange(len(ns)) if rng.random() < 0.8 else None
            for k, (n, f) in enumerate(zip(ns, fs)):
                if k != skip:
                    sizes[n] = f
        left_groups.append(ns)
    keys = list(elems)
    op = rng.choice(["rearrange", "reduce", "repeat"])
    reduction = None
    if op == "rearrange":
        out = rng.sample(keys, len(keys))
    elif op == "reduce":
        reduction = rng.choice(["mean", "sum", "max", "min"])
        kept = [k for k in keys if rng.random() < 0.6]
        out = rng.sample(kept, len(kept))
    else:
        out = rng.sample(keys, len(keys))
        for _ in range(rng.randint(1, 2)):
            n = next(names)
            sizes[n] = rng.randint(1, 4)
            out.insert(rng.randint(0, len(out)), n)
    right_groups = group_randomly(rng, out) if out else []
    # Occasionally add a unit axis on the right.
    if op != "reduce" or rng.random() < 0.3:
        if rng.random() < 0.15:
            right_groups.insert(rng.randint(0, len(right_groups)), ["1"])

    # Corrupt about 15%.
    if rng.random() < 0.15:
        kind = rng.choice(["drop", "dup", "size"])
        flat = [(gi, k) for gi, g in enumerate(right_groups) for k in range(len(g))]
        if kind == "drop" and flat:
            gi, k = rng.choice(flat)
            del right_groups[gi][k]
            right_groups = [g for g in right_groups if g]
        elif kind == "dup" and flat:
            gi, k = rng.choice(flat)
            nm = right_groups[gi][k]
            right_groups.insert(rng.randint(0, len(right_groups)), [nm])
        else:
            cands = [k for k in sizes]
            if cands:
                k = rng.choice(cands)
                sizes[k] = sizes[k] + rng.randint(1, 2)
            else:
                sizes[rng.choice(keys)] = rng.choice([5, 7])

    pattern = f"{fmt(left_groups)} -> {fmt(right_groups)}"
    fill = rng.choice(["arange", "scrambled"])
    return build_case(f"gen-{i:03d}-{op}", shape, fill, op, pattern, reduction, sizes)


def main():
    cases = [build_case(*c) for c in HAND_CASES]
    names = [c["name"] for c in cases]
    assert len(set(names)) == len(names), "duplicate hand case names"
    rng = random.Random(1234)
    cases += [random_case(rng, i) for i in range(N_GENERATED)]
    doc = {"einops_version": einops.__version__, "cases": cases}
    OUT.parent.mkdir(exist_ok=True)
    OUT.write_text(json.dumps(doc, sort_keys=True, indent=1) + "\n")
    n_err = sum("error" in c["expect"] for c in cases)
    print(f"wrote {len(cases)} cases ({n_err} errors) to {OUT}")


if __name__ == "__main__":
    main()
