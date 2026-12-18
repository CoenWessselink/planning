# CWS Planning product film

The 30-second film uses actual interactions captured from the local public demo,
with fictional Staalbouwer project data. Source clips and their SHA-256 hashes,
action markers, project dates and source commit are retained in
`website/video-source/manifest.json`. They are private build inputs, not public
website assets. No customer environment or live payment is recorded.

## Rebuild the published edit

Requirements: Python 3, NumPy, SciPy, Pillow, FFmpeg and the DejaVu Sans fonts
(`/usr/share/fonts/truetype/dejavu`). From the repository root:

```bash
python3 scripts/media/render-product-video.py --work-dir /tmp/cws-product-video
```

This writes `assets/website/product-demo.mp4` and
`assets/website/product-demo-poster.webp`. The soundtrack is original,
deterministic synthesis at 136 BPM, with no samples or voices. The renderer
measures its loudness before encoding, targets -14 LUFS and leaves -3 dBTP PCM
headroom for AAC reconstruction. Measure the delivered file again against a
-1.5 dBTP ceiling; the current measured result is recorded in
`docs/media-sources-20261203.json`.

The first 25 seconds show real app actions and editorial zooms. The final five
seconds use a previously licensed genuine photograph with the demo call to
action. The result of recalculation is held briefly for readability; the later
day-view switch in the source clip is intentionally excluded. Dragging alone
moves the task: the film then shows the real **Planning → Herbereken planning**
command before its successors move.

`website/product-video.json` is the shared source for scene timing, text, media
version and duration. Run `python3 website/source.py` and
`python3 website/branches.py` when changing the authored website templates, and
`npm run build:website` to generate localized pages. Captions and the downloadable
transcript are generated from the same scene data by the authoring script.

## Capture current real demo interactions again

Install the existing project dependencies and a Playwright Chromium browser.
Server and browser must share one process invocation:

```bash
node scripts/media/capture-demo-motion.mjs --out /tmp/cws-new-capture
# A custom browser path is optional:
node scripts/media/capture-demo-motion.mjs --chromium /tmp/chromium --scene capacity --out /tmp/cws-capacity
```

External browser requests are blocked during capture. New captures use the
current demo date and require new timing/crop review; the retained source clips
are the exact footage used in the published edit. The script records exact
Playwright click and drag coordinates in new manifests. Approximate coordinates
from the original recordings are explicitly labelled in the retained manifest.

After an edit, inspect frames across every scene, decode the complete final MP4,
check its audio, duration and stream metadata, and run the existing website and
byte-range checks. The production release still requires the guarded full
verification on the exact clean commit.


## Actual product screenshots

`capture-release-products.mjs` captures the actual local Planbord, mobile Gantt and desktop Gantt in NL/EN/DE, using fictional acceptance data and the built-in starter project with explicitly registered example task statuses. The desktop capture uses the real Focus toolbar and day scale. Full-size WebP is lossless to preserve small text; the compact 840×400 derivative uses Lanczos resizing and quality 85. Existing homepage image dimensions remain 1680×800 and 840×400; Python 3 and Pillow are required for encoding. External origins are blocked. Capture provenance stays in `docs/media`, outside public assets.

For an extracted, complete source archive without Git metadata, pass the exact full source SHA with `--source-commit=<40-character-sha>`. Use `--source-root=/absolute/source/archive` when the capture recipe is run from a separate checkout. In a Git checkout the supplied SHA must match HEAD. Served application files and the capture recipe are hashed separately. Inspect all nine final PNGs and verify the six WebP derivatives before copying the 15 images into the website assets and rebuilding the production website.
