"""Write src/content/assets/letters.json: the letters e i n o p s as 8x8 bitmaps."""

import json
from pathlib import Path

LETTERS = {
    "e": """
        ........
        ..####..
        .#....#.
        .######.
        .#......
        .#....#.
        ..####..
        ........
    """,
    "i": """
        ...##...
        ........
        ..###...
        ...##...
        ...##...
        ...##...
        ..####..
        ........
    """,
    "n": """
        ........
        .#.###..
        .##...#.
        .#....#.
        .#....#.
        .#....#.
        .#....#.
        ........
    """,
    "o": """
        ........
        ..####..
        .#....#.
        .#....#.
        .#....#.
        .#....#.
        ..####..
        ........
    """,
    "p": """
        ........
        .#.###..
        .##...#.
        .#....#.
        .##...#.
        .#.###..
        .#......
        .#......
    """,
    "s": """
        ........
        ..#####.
        .#......
        ..####..
        .......#
        .......#
        .#####..
        ........
    """,
}

ORDER = "einops"  # e i n o p s, the letters of "einops"
OUT = Path(__file__).resolve().parent.parent / "src/content/assets/letters.json"


def parse(art: str) -> list[int]:
    rows = [line.strip() for line in art.strip().splitlines()]
    assert len(rows) == 8 and all(len(r) == 8 for r in rows), "bitmap must be 8x8"
    return [1 if c == "#" else 0 for r in rows for c in r]


def main() -> None:
    values: list[int] = []
    for letter in ORDER:
        values += parse(LETTERS[letter])
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps({"shape": [len(LETTERS), 8, 8], "values": values}) + "\n")


if __name__ == "__main__":
    main()
