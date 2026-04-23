from __future__ import annotations

import sys
import textwrap
from pathlib import Path

import fitz


PAGE_WIDTH = 612
PAGE_HEIGHT = 792
MARGIN_X = 48
MARGIN_Y = 48
BODY_SIZE = 10
HEADING_SIZE = 16
SUBHEADING_SIZE = 12
LINE_STEP = 14
MAX_WIDTH = 92


def wrap_markdown(text: str) -> list[tuple[str, str]]:
    blocks: list[tuple[str, str]] = []
    for raw in text.splitlines():
        line = raw.rstrip()
        if not line:
            blocks.append(("blank", ""))
            continue
        if line.startswith("# "):
            blocks.append(("h1", line[2:].strip()))
            continue
        if line.startswith("## "):
            blocks.append(("h2", line[3:].strip()))
            continue
        if line.startswith("### "):
            blocks.append(("h3", line[4:].strip()))
            continue

        prefix = ""
        if line.startswith("- "):
            prefix = "- "
            line = line[2:].strip()
        else:
            parts = line.split(". ", 1)
            if len(parts) == 2 and parts[0].isdigit():
                prefix = f"{parts[0]}. "
                line = parts[1].strip()
        indent = " " * len(prefix)
        wrapped = textwrap.wrap(
            line,
            width=MAX_WIDTH - len(prefix),
            initial_indent=prefix,
            subsequent_indent=indent,
            break_long_words=False,
            break_on_hyphens=False,
        )
        if not wrapped:
            blocks.append(("body", prefix.rstrip()))
            continue
        for piece in wrapped:
            blocks.append(("body", piece))
    return blocks


def render(input_path: Path, output_path: Path) -> None:
    text = input_path.read_text(encoding="utf-8")
    blocks = wrap_markdown(text)

    doc = fitz.open()
    page = doc.new_page(width=PAGE_WIDTH, height=PAGE_HEIGHT)
    y = MARGIN_Y

    def new_page() -> None:
        nonlocal page, y
        page = doc.new_page(width=PAGE_WIDTH, height=PAGE_HEIGHT)
        y = MARGIN_Y

    for kind, content in blocks:
        if kind == "blank":
            y += LINE_STEP // 2
            if y > PAGE_HEIGHT - MARGIN_Y:
                new_page()
            continue

        if kind == "h1":
            needed = 24
            if y + needed > PAGE_HEIGHT - MARGIN_Y:
                new_page()
            page.insert_text(
                fitz.Point(MARGIN_X, y),
                content,
                fontname="helv",
                fontsize=HEADING_SIZE,
            )
            y += 24
            continue

        if kind in {"h2", "h3"}:
            size = SUBHEADING_SIZE if kind == "h2" else 11
            needed = 18
            if y + needed > PAGE_HEIGHT - MARGIN_Y:
                new_page()
            page.insert_text(
                fitz.Point(MARGIN_X, y),
                content,
                fontname="helv",
                fontsize=size,
            )
            y += 18
            continue

        if y + LINE_STEP > PAGE_HEIGHT - MARGIN_Y:
            new_page()
        page.insert_text(
            fitz.Point(MARGIN_X, y),
            content,
            fontname="cour",
            fontsize=BODY_SIZE,
        )
        y += LINE_STEP

    output_path.parent.mkdir(parents=True, exist_ok=True)
    doc.save(output_path)
    doc.close()


def main() -> int:
    if len(sys.argv) != 3:
        print("Usage: python scripts/render_cheat_sheet_pdf.py <input_md> <output_pdf>")
        return 1

    input_path = Path(sys.argv[1])
    output_path = Path(sys.argv[2])
    render(input_path, output_path)
    print(output_path)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
