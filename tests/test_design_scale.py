"""The site's spacing, text sizes and corners must all come from the scale at the top of style.css."""

import re
from pathlib import Path

CSS = (Path(__file__).resolve().parent.parent / "site" / "css" / "style.css").read_text()
CSS = re.sub(r"/\*.*?\*/", "", CSS, flags=re.S)
CSS = re.sub(r'url\("[^"]*"\)', "", CSS)

SPACING = r"(?<![\w-])((?:margin|padding|gap|row-gap|column-gap)(?:-[a-z-]+)?)\s*:\s*([^;}]+)"


def raw_lengths(pattern: str) -> list[str]:
    """Rules that write a length directly (12px, 1.1rem) instead of using a token."""
    rules = re.findall(pattern, CSS)
    return [f"{name}: {value.strip()}" for name, value in rules if re.search(r"\d(?:px|rem)\b", value)]


def test_every_gap_uses_the_spacing_scale():
    assert raw_lengths(SPACING) == []


def test_every_text_size_uses_the_type_scale():
    assert raw_lengths(r"(font-size)\s*:\s*([^;}]+)") == []


def test_spacing_tokens_sit_on_the_4px_grid():
    steps = [int(v) for v in re.findall(r"--space-\d+: (\d+)px", CSS)]
    assert steps == sorted(steps) and all(v % 4 == 0 for v in steps if v > 2)  # 2px is the hairline step


def test_every_token_used_is_defined():
    used = set(re.findall(r"var\((--(?:space|text|radius)-\d+)\)", CSS))
    assert used <= set(re.findall(r"(--(?:space|text|radius)-\d+):", CSS))


def test_one_font_with_its_natural_spacing():
    """One font family everywhere, never squeezed or stretched (only the capitals in the logo are spaced out)."""
    families = set(re.findall(r"font-family:\s*([^;}]+)", CSS))
    assert families == {'"Titillium stand-in"', "var(--font)", "inherit"}
    assert len(re.findall(r"letter-spacing", CSS)) == 1
