"""
Monday Review orchestrator — fills all 95 template slides.
Each slide: fill_monday_slide_XX.py. Missing DigiLog values → empty (no template numbers).

Usage: fill_monday_review_slides.py <template.pptx> <data.json> <out.pptx>
"""
from __future__ import annotations

import importlib
import json
import sys
from pathlib import Path

from pptx import Presentation

SLIDE_COUNT = 95


def main():
    if len(sys.argv) < 4:
        print("Usage: fill_monday_review_slides.py <template.pptx> <data.json> <out.pptx>")
        sys.exit(2)

    template = Path(sys.argv[1])
    data_path = Path(sys.argv[2])
    out_path = Path(sys.argv[3])
    data = json.loads(data_path.read_text(encoding="utf-8"))

    # Ensure sibling imports resolve when spawned from Node
    scripts_dir = str(Path(__file__).resolve().parent)
    if scripts_dir not in sys.path:
        sys.path.insert(0, scripts_dir)

    prs = Presentation(str(template))
    filled = 0
    errors = []
    for idx, slide in enumerate(prs.slides, start=1):
        if idx > SLIDE_COUNT:
            break
        mod_name = f"fill_monday_slide_{idx:02d}"
        try:
            mod = importlib.import_module(mod_name)
            mod.fill(slide, data)
            filled += 1
        except Exception as e:
            errors.append(f"slide {idx}: {e}")

    out_path.parent.mkdir(parents=True, exist_ok=True)
    prs.save(str(out_path))
    print(f"Filled {filled}/{min(SLIDE_COUNT, len(prs.slides))} slides; total in file={len(prs.slides)}")
    print("Wrote", out_path)
    if errors:
        print(f"WARN {len(errors)} slide fill errors:")
        for line in errors[:20]:
            print(" ", line)
        if len(errors) > 20:
            print(f"  ... +{len(errors) - 20} more")


if __name__ == "__main__":
    main()
