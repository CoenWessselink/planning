"""Build website-only WOFF2 subsets; original fonts remain the Unicode fallback.

Reproduce with fontTools 4.61.1 + Brotli. No network or external font service.
The original Open Sans copyright and Apache-2.0 notice remain in assets/fonts.
"""
from pathlib import Path
from fontTools import subset
from fontTools.ttLib import TTFont

ROOT = Path(__file__).resolve().parents[1]
# Latin scripts used by Dutch and nearby languages, combining accents,
# typography/currency, arrows and the mathematical signs in planning examples.
RANGES = ((0x0000, 0x024F), (0x0300, 0x036F), (0x1E00, 0x1EFF), (0x2000, 0x206F),
          (0x20A0, 0x20CF), (0x2100, 0x214F), (0x2190, 0x22FF), (0xFEFF, 0xFEFF), (0xFFFD, 0xFFFD))
characters = [value for start, end in RANGES for value in range(start, end + 1)]
for weight in ("regular", "semibold", "bold"):
    source = ROOT / "assets" / "fonts" / f"open-sans-{weight}.woff2"
    target = source.with_name(f"open-sans-{weight}-latin.woff2")
    font = TTFont(source, recalcTimestamp=False)
    options = subset.Options()
    options.recalc_timestamp = False
    options.flavor = "woff2"
    options.layout_features = ["*"]
    options.name_IDs = ["*"]
    options.name_legacy = True
    options.name_languages = ["*"]
    worker = subset.Subsetter(options=options)
    worker.populate(unicodes=characters)
    worker.subset(font)
    font.flavor = "woff2"
    font.save(target)
    print(target.name, source.stat().st_size, "->", target.stat().st_size, "bytes")
