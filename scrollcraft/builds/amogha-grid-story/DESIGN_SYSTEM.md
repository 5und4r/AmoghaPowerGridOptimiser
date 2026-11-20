# AMOGHA — Confirmed design system

**Status:** The user confirmed the system with one change: the design should take its tone from the supplied footage, not use a green brand theme. This is the approved implementation direction.

## Design read

- **Artifact:** Editorial product landing page plus the existing multi-route energy-optimization console.
- **Audience:** Project evaluators and energy/engineering professionals, accepted in the approved Option D direction.
- **Visual language:** Grid-to-battery editorial with real infrastructure visuals. Use a near-black night-sky ground, cool steel surfaces, warm amber light, and quiet paper-tone reading panels. The user's clips provide the most visible color; the interface should frame them instead of imposing a single hue.
- **Mode:** Redesign overhaul, preserving routes, API request shapes, and operational interactions.
- **Wordmark:** User-approved AMOGHA lettering in the locally installed Space Grotesk face; do not invent a symbol or box.

## Calibration dials and consequences

| Dial | Score | Decision it changes |
|---|---:|---|
| Visual variance | 7/10 | Asymmetrical, media-led storytelling on the landing page; stable, scannable frame in the console. |
| Motion intensity | 5/10 | Brief intro and restrained section reveals; native video loops only near view. No pinned acts, scroll-jacking, or scroll-scrubbed video. |
| Information density | 5/10 landing; 8/10 console | Explain one concept per editorial chapter; retain operational depth in grouped modules. |
| Asset dependence | 8/10 | Use the hero/grid/lightning/battery/city media in roles specified by the user. |
| Brand fidelity | 6/10 | Preserve the name, “Efficiently Precise”, approved user media, backend routes and interactions; replace the scaffold appearance. |

## Positioning decisions

| Surface | Narrative role | Viewing distance | Temperature | Capacity check |
|---|---|---|---|---|
| Landing hero | Invitation and product promise | Phone through laptop | Cinematic, calm authority | One headline, one short support line, one CTA; film weighted right with copy clear at left. |
| Grid constraints | Explain the problem | Laptop/tablet, then phone stack | Tension without alarmism | Three concise limitations beside `standardpowergrid.jpg`; keep copy off the brightest infrastructure area. |
| BESS chapter | Explanatory/interactive peak | Laptop and touch device | Clarity and agency | One sentence, three state controls, one diagram, a plainly stated illustrative-data label. |
| Capability chapter | Product proof | Laptop, scannable on phone | Precise and credible | Verified capabilities only; the user's overlay clip supports but does not obscure the copy. |
| Mission Control | Operational handoff | Desktop first, then responsive | Focused and trustworthy | Preserve operator controls, group KPIs/actions, avoid decorative cards, provide a stable nav spine. |

## Tokens and visual rules

- **Palette direction:** User-selected media share a dark dusk/night setting, steel-blue equipment/sky, and warm industrial/city light. The proposed UI tones are night-sky graphite `#101820`, elevated slate `#1A232B`, steel `#91A6B2`, warm paper `#F2F0EA`, primary ink `#182027`, and a controlled lamp-amber accent `#DCA45E`. These are initial design tokens chosen to echo the visible supplied stills, not claimed pixel averages from the MP4s. Do not build a green brand theme. Keep intrinsic video color intact; place only a narrow, copy-localized scrim where needed. Green may appear only as a standard, semantically meaningful service/positive-status cue.
- **Video-sampling caveat:** The current device has neither a local FFmpeg decoder nor a working route from the connected preview browser to a device-local HTTP preview, so extracting MP4 color swatches in this pass was not possible. The supplied city-night/grid/BESS stills were visually inspected. No software will be installed and no source assets will be altered merely to extract a swatch. The footage itself remains the final visual authority; the first draft is the next calibration opportunity.
- **Color/accessibility:** Use paired foreground/surface roles; keep paragraph text at AA contrast; use dark ink on amber primary controls. Steel is for large labels/data marks, not light-on-light body text. Warnings/errors and healthy status retain distinct semantic states and readable pairs.
- **Typography:** Space Grotesk for display, Inter for UI/prose, JetBrains Mono only for units, timestamps, and dense telemetry; all are locally installed. Use tabular figures for changing readings.
- **Layout:** 4px base spacing scale; fluid type/gutters via `clamp`; 12-column editorial layout, maximum width about 1,360px; full-bleed media only where the story earns it. A stable content/nav rail anchors the console.
- **Corners:** 8px controls, 12px operational panels, up to 20px image frames; pills only for compact metadata.
- **Elevation:** Tonal surfaces and fine borders establish grouping. Reserve one soft, deep shadow for drawers/popovers; avoid repeated floating-card decoration.
- **Motion:** ScrollCraft natural-flow reveals with mild travel, varied section entrances, and a short GSAP-managed “Loading the Batteries” entry; ~160ms control feedback. Honor `prefers-reduced-motion`; no motion communicates information unavailable in text.
- **Video/performance:** Import local media with exact original filename casing. Prioritize the hero; defer other clips until near view and pause them offscreen. Keep clips muted/inline with stable posters and graceful error states. Footage is illustrative, not live telemetry.
- **Accessibility:** AA contrast, semantic landmarks/headings, keyboard navigation, 44px touch targets, visible focus, labeled interaction states, reduced-motion support, and visible explanatory copy independent of motion.

## Confirmed implementation scope

The landing page will implement the full six-section story, supplied media, the accessible illustrative BESS-flow interaction, restrained loading/reveal motion, and the Mission Control handoff. The console receives a consistent navigation spine, dark steel/amber token layer, route-wide component styling, responsive layout guardrails, and a quieter accessible chat. Existing route components and all backend contracts remain in place; no operational feature is replaced with a static mock.
