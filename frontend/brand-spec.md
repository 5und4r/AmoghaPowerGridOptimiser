# AMOGHA brand and asset specification

## Identity

- **Product:** AMOGHA — grid-scale renewable arbitrage and BESS optimization research prototype.
- **Wordmark:** Plain AMOGHA lettering in the locally installed Space Grotesk face, as approved by the user. This is a typographic wordmark, not an invented symbol or colored box.
- **Approved phrase:** “Efficiently Precise”.
- **Palette direction:** The user asked that the design take its theme from the supplied footage rather than use a green theme. Use neutral night-sky graphite, cool steel, warm paper, and restrained lamp-amber tones to frame the actual videos without color grading them. The videos could not be programmatically sampled on this device, so these are visual direction tokens rather than measured swatches; adjust them against the actual rendered draft. Green is reserved for semantic health/positive status only.

## Supplied assets

Use the supplied files in the project-root `assets/` directory as sources; do not move, rename, or overwrite originals. The story hero and closing still use visually identical, uncropped JPEG derivatives in `frontend/src/assets/landing/` so the initial payload is lighter.

| Path | Intended role | User direction |
|---|---|---|
| `../assets/powergridHero.mp4` | Landing hero film; weighted right and behind the headline | Asked for `powergridhero.mp4`; the on-disk filename uses `Hero` capitalization. |
| `../assets/standardpowergrid.jpg` | Conventional-grid chapter visual | Explicitly requested. |
| `../assets/lightning.mp4` | Change-of-state reveal into AMOGHA | Explicitly requested. |
| `../assets/Bess1.jpg` | BESS benefit/transition image | Explicitly requested, with `Bess2.jpg` as an option. |
| `../assets/Bess2.jpg` | Alternate BESS benefit/support image | Explicitly requested as an option. |
| `../assets/BESSoverlay.mp4` | Feature/technology chapter clip | Asked for `BESSOverlay.mp4`; actual on-disk spelling is `BESSoverlay.mp4`. |
| `../assets/citylights.jpg` | Closing CTA atmosphere | Explicitly selected by the user; it is a still image, not a video. |

The poster derivatives retain the original aspect ratios at up to 2200 px wide and JPEG quality 86:

| Source | Frontend derivative | Role | Approx. original → optimized size |
|---|---|---|---:|
| `assets/standardpowergrid.jpg` | `src/assets/landing/standardpowergrid-2200.jpg` | Hero poster and grid chapter | 2.86 MB → 506 KB |
| `assets/citylights.jpg` | `src/assets/landing/citylights-2200.jpg` | Closing still | 1.80 MB → 599 KB |

Other videos exist but are not part of the approved landing story. Prefer the specifically requested assets over generating replacements.

## Media and interface rules

- Import the supplied clips and original BESS photos in Vite with exact, case-preserved paths; use the two checked-in photo derivatives for the image-heavy hero/closing to reduce first-view payload without changing the user-provided sources.
- Give image/video frames stable aspect ratios/dimensions to prevent layout shift.
- Load off-screen clips only near the viewport; pause while offscreen. Decorative loops are muted and inline, with image poster/fallback and reduced-motion support.
- Do not imply the videos contain live grid telemetry or claim pixel-measured palettes that were not extracted.
- Preserve legible text and clear video controls/labels when motion is unavailable.
