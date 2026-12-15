import json

import pytest

from make_letters import LETTERS, ORDER, OUT, parse

DOTTED = {"i", "j"}  # the dot stands apart from the stem


def shapes(bits: list[int]) -> int:
    """The number of 8-connected shapes of ink in an 8x8 bitmap."""
    ink = {(r, c) for r in range(8) for c in range(8) if bits[r * 8 + c]}
    count = 0
    while ink:
        count += 1
        stack = [ink.pop()]
        while stack:
            r, c = stack.pop()
            for dr in (-1, 0, 1):
                for dc in (-1, 0, 1):
                    if (r + dr, c + dc) in ink:
                        ink.remove((r + dr, c + dc))
                        stack.append((r + dr, c + dc))
    return count


@pytest.mark.parametrize("letter", sorted(LETTERS))
def test_letter_is_drawn_in_one_stroke(letter):
    assert shapes(parse(LETTERS[letter])) == (2 if letter in DOTTED else 1)


def test_asset_matches_the_bitmaps():
    values = [v for letter in ORDER for v in parse(LETTERS[letter])]
    assert json.loads(OUT.read_text()) == {"shape": [6, 8, 8], "values": values}
