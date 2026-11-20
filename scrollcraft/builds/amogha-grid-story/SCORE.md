# AMOGHA landing score

## Grammar and constraints

**Grid-to-dispatch field guide.** One evidence-led product explanation in ordinary document flow. Six sections follow the user's requested order; each section changes the visitor's understanding, not just the background. Navigation is a compact wordmark with two section anchors and one real application action. The hero puts the supplied moving grid footage to the far right, with the left-side headline in front. The public story does not pin the viewport, scrub footage, simulate a live operations dashboard, or repeat one centered card layout. The close is the user's city-night still with one centered button.

The eight established grammars do not fit: filmic one-shot imposes a pinned continuous sequence; typographic poster would waste the supplied footage; catalog/gallery fragments a causal explanation; live surface risks implying live or operational data; worldflight conflicts with distinct chapters; split-stage makes every chapter use the same composition; rhythmic cutlist hurries the technical story. The custom field guide stays in normal flow and has a different ending from the existing console.

The fingerprint registry was empty before this first AMOGHA entry, so the first-build gate passes. The new record is: custom field-guide grammar; wordmark plus two anchors and one CTA; right-weighted natural-flow video hero; six varied unpinned sections; citylights still close; interactive charge/hold/discharge energy-flow rail.

## Journey, feeling curve, and score

| Beat and section | Intended feeling | Cause on screen | Device family | Pace and notes |
|---|---|---|---|---|
| 1. Invitation, hero | Curiosity | Grid footage is weighted to the far right while the exact tagline stays in the foreground | Natural-flow parallax | About one viewport. Short GSAP loader resolves before access. No text is hidden while motion runs. |
| 2. The conventional grid | Recognition, then tension | A real substation image shares space with concise, qualified grid constraints | Image reveal | About one viewport. Contrast is localized behind copy, not painted over the whole photo. |
| 3. The change of state | Anticipation | `lightning.mp4` marks the turn into “AMOGHA. Efficiently Precise.” | ScrollCraft flow entrance | Shorter, near-view muted video loop; one causal turn, not a feature list. |
| 4. BESS response, the peak | Agency | The visitor switches the explanatory drawing among charge, hold, and discharge; arrows and caption change together | Bespoke interactive rail | Largest section at about 1.4 viewports. Labeled illustrative cycle, explicitly not live telemetry. No invented telemetry values. |
| 5. What AMOGHA optimizes | Confidence | Verified capabilities and real model/hardware facts sit beside the supplied BESS-overlay clip | Real-specification count | About one viewport. Count only configured hardware facts, never fabricated impact or performance. |
| 6. Mission Control close | Resolve | One centered “Explore Mission Control” action holds against `citylights.jpg` | Image reveal | About one viewport. Closing content remains visible and useful without motion. |

Total target is approximately 6.5 to 7 natural-flow viewport-heights; no viewport-height pinning or filler. Sequence is parallax, reveal, flow entrance, bespoke interaction, real-spec count, reveal. No family repeats consecutively. Motion uses short transforms/opacity/clip reveals only, pauses non-hero videos outside the near-view range, and honors reduced-motion preferences.

**Peak / tell-someone:** “It’s the site where I can switch one battery from absorbing daytime power to supplying the evening peak, then see what AMOGHA is actually optimizing.” This is the Act 4 interaction and the page's only engineered peak.

## Visual scores

| Dial | Score | Implementation consequence |
|---|---:|---|
| Visual variance | 7/10 | Alternate full-bleed/right-weighted film, editorial problem photo, interactive diagram, evidence section, and centered close. |
| Motion intensity | 4/10 | Brief intro, small near-view reveals, and mild hero drift; no pinned sequence or parallax text. |
| Information density | 6/10 | One idea per chapter; use compact, sourced facts rather than generic marketing prose. |
| Asset fidelity | 9/10 | Use the exact requested local photographs and video clips. No generated substitutes or altered source files. |
| Brand fidelity | 7/10 | Plain AMOGHA wordmark, “Efficiently Precise,” real API routes, verified project facts, no invented green identity. |

## Layer contract and responsive intent

- **Hero footage:** `powergridHero.mp4` is the far/right environment and moving subject, cropped with `object-fit: cover`. It plays muted and inline with `standardpowergrid.jpg` as the stable poster. Only the video plane drifts slightly.
- **Copy plane:** headline, short support line, and single primary action stay stable in the left foreground. A narrow gradient mask softens only the video edge beneath this copy.
- **Mobile hero:** recomposed, not scaled down. The poster/video fill the upper scene, the headline remains whole and readable over a localized lower-left scrim, and controls remain at least 44px high.
- **Other scenes:** images retain natural geometry in fixed aspect-ratio frames; offscreen video is deferred until near view and paused when it exits.
- **Motion fallback:** reduced-motion users get stable posters and visible copy/controls. No section's meaning depends on animation.

## Functional and content guardrails

Use only verified system claims: a configured 10 MWh / 2.5 MW LFP battery, 88% round-trip efficiency, 15-minute steps and 96 intervals per day; forecasting quantiles, SAC dispatch, physics-informed battery wear, benchmarks, and explanation routes as implemented. State that the local default data path is synthetic and CAISO-aligned rather than current live market telemetry. Label the public charge/hold/discharge cycle illustrative. Avoid projected savings, customer proof, AI accuracy, “every action” XAI claims, or live-feed language. Keep arena, forecast, benchmarks, stress lab, mission controls, ledger, topology, XAI, and chat routes/handlers available.

## Validation record

**Completed:** `npm.cmd run build` passes. The app entry is split from the large chart/operations chunk and individual operator routes are emitted as async modules; the landing JS is ~397 KB before gzip (~131 KB gzip), while routes and chart code load on demand. `oxlint` on all rewritten React files passes with 0 warnings and 0 errors. Source checks pass for the exact tagline, source video filenames, CTA routes, illustrative/synthetic-data caveat, and retained benchmark route. Poster JPEG derivatives are 2200px wide and reduced from about 2.86 MB to 506 KB (grid) and 1.80 MB to 599 KB (city lights), with original inputs unchanged.

**Not verified here:** the development browser/localhost route could not be reached from this execution context. Thus actual screenshots, composited-footage contrast, autoplay on physical mobile hardware, and the cold-scroll feel test remain unverified; treat the browser smoke as a next-check on the user's machine rather than a claim of visual QA. The full existing lint command still reports repository-wide warnings in legacy pages/components and the copied ScrollCraft runtime, but the rewritten app files are clean.
