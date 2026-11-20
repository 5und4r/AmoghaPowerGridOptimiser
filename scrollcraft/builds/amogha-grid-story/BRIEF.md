# AMOGHA — Grid-to-Battery Story

## Source brief

This brief records the user's approved project direction and visual requests for a story-led AMOGHA landing page and full front-end redesign. The recent palette change is also recorded below.

> “We'll go with Option D. But this is what I have in mind. I need you to add a loading animation with the text that ‘Loading the Batteries’. And the Landing page is gonna open up. in that I want you to include the video named `powergridhero.mp4`. On the left side of this section (the main section) I want you the include the text/tagline ‘Welcome to the era of efficient electricity’. and on the right/far right I want you to play that video. I need you to put the video in such a way that the text comes in the front and the video plays in the back in the far right position.”
>
> “Then we'll scroll use really cool but subtle scrolling animations. below that comes the information about the traditional powergrid part. I have included the `standardpowergrid.jpg` image file i need you to attach that in the right like blended in with the site and I want you include information about the limitations of the normal powergrid.”
>
> “Below that is where Amogha comes in is. while scrolling from the previous part the user has to understand that something better is gonna come here I need you to `lightning.mp4` video and I need you to pitch the point of Amogha ‘Efficiently Precise’.”
>
> “After scrolling down I need you to state the advantages of how the BESS system is addressing the limitations of traditional powergrid. use the images `Bess1` or `Bess2` for this.”
>
> “Below this I need you to tell the features of Amogha […] include the video `BESSOverlay.mp4` for this.”
>
> “Finally Give the call to action for users to visit our system. by placing a button in the center of this section give a good and compelling text for the button and put the video `citylights` for this. the button should redirect to the main system.”
>
> “As for the front end of the main system, I need you to change everything too […] use necessary images and videos from the assets folder wherever needed. Change the font completely, design it in such a way that the user should understand what is happening here and should not get confused about how to navigate through the main system. as for the developer information include a very very small easter egg kind of stuff in the bottom or in the top right corner of the main system. do not make it too flashy. Redesign the AI chat interface appropriately too.”

> “Confirm the proposed system instead of a green theme I guess the themes from the videos will be good enough.”

The user approved a typographic AMOGHA wordmark and `citylights.jpg`; use footage-derived visual character instead of a branded green theme. The exact local spellings are `powergridHero.mp4`, `lightning.mp4`, `BESSoverlay.mp4`, `standardpowergrid.jpg`, `Bess1.jpg`, `Bess2.jpg`, and `citylights.jpg`. Reference in place; never rename, move, or duplicate originals.

## Eight-topic design read

1. **Vibe:** Option D—editorial, cinematic, industrial, and technically grounded. Latest palette preference: let supplied footage lead, with an understated night-sky/steel/warm-light interface rather than a green identity. This stays distinct from generic neon-tech.
2. **Visitor journey:** “Loading the Batteries” → the right-weighted hero film under foreground copy → conventional-grid constraints beside `standardpowergrid.jpg` → AMOGHA reveal with `lightning.mp4` and “Efficiently Precise” → BESS benefits with `Bess1.jpg`/`Bess2.jpg` and an explainer interaction → verified features supported by `BESSoverlay.mp4` → centered Mission Control CTA over `citylights.jpg`.
3. **Energy curve:** Quiet invitation → tension at the energy/time mismatch → a sharp but restrained reveal → the widest explanatory/interactive moment → concise proof and confidence → resolved closing action. This progression is an authored interpretation of the requested media/sequence.
4. **Feel curve, one line per act (authored):**
   - Curiosity: headline holds in front while the grid footage occupies the far right.
   - Recognition: the conventional-grid image and plain-language constraints make the timing problem legible.
   - Anticipation: `lightning.mp4` marks a visible change of state into AMOGHA.
   - Agency: charge/hold/discharge controls shift the battery flow from daytime to evening.
   - Confidence: capabilities pair with the supplied battery-overlay film and real architecture facts.
   - Resolve: the stillness of city lights frames one centered Mission Control action.
5. **Peak (authored):** Act 4, the BESS flow interaction. A visitor should be able to say: “It’s the site where I can switch one battery from absorbing daytime power to supplying the evening peak, and actually see what changed.”
6. **Signature move (authored proposal):** A compact, accessible charge/hold/discharge rail updates one grid–battery–grid drawing, its flow direction and an explanatory caption. It is labeled “Illustrative cycle—not live telemetry.”
7. **Story grammar:** A new, explicitly constrained **Grid-to-dispatch field guide**. Six natural-flow sections make one causal argument, from the grid's timing challenge to the BESS response and a single console action. A compact wordmark-and-anchor header stays available; section layouts alternate between right-weighted moving image, editorial photo-and-copy, an interactive energy-flow drawing, compact model evidence, and a resolved city-night close. No pinned acts, section counters, scroll-jacking, continuous 3D flight, or scroll-scrubbed footage. Quiet image-held pauses are intentional breathing room; hidden or unreachable copy is not.
8. **Audience/action:** Both evaluators and energy/engineering professionals; **Explore Mission Control** at `/mission-control`. Keep the existing arena, forecast, benchmarks, and stress-lab routes discoverable.

## Grammar lock and fingerprint check

The field-guide grammar is not a renamed filmic one-shot. Its governing structure is an evidence-led product explanation in ordinary document flow. It rejects a pinned cinematic timeline, a continuous worldflight, a fake dashboard as the public homepage, and a repeated set of centered image-and-copy cards. The hero keeps the user's video behind the left-aligned headline, with a text-localized scrim. Media is never the only place where essential information lives. The navigation links to real existing routes, and the last section resolves over the supplied still instead of trailing into an unrelated footer.

The other established grammars lose for specific reasons: a filmic one-shot would impose a pinned and continuous sequence the user did not ask for; a typographic poster would waste the real footage; a catalog or gallery would fragment the causal explanation; a live surface would risk presenting illustrative media or synthetic data as live telemetry; a worldflight would contradict the requested distinct chapters; a split-stage layout would force every section into the same side-by-side composition; and a rhythmic cutlist would rush the technical explanation. The six-section field guide preserves the requested order while giving each chapter a different visual job.

The fingerprint registry was empty before this first AMOGHA build. Its custom grammar, right-weighted natural-flow video hero, six-section sequence, city-night image close, and interactive charge/hold/discharge diagram are recorded in `SCORE.md`; the shipped row will be appended to the registry after validation.

**Tell-someone sentence:** “It’s the site where I can switch one battery from absorbing daytime power to supplying the evening peak, then see what AMOGHA is actually optimizing.”

## Scope, facts, and guardrails

- Redesign both `/` and the operational frontend, but keep every route, API, playback control, topology canvas, arena workflow, forecast, benchmark, chaos control, ledger, XAI inspection, telemetry interaction, and chat behavior intact.
- Verified battery: 10 MWh / 2.5 MW LFP, 88% round-trip efficiency, 15-minute steps, 96 intervals/day, and 5–95% SoC limits.
- CAISO/NREL integration helpers exist, but the default local path creates/loads a synthetic CAISO-aligned 2023 dataset. Never imply current live prices or live CAISO telemetry. Reflect service/data/model status from the backend.
- Do not invent performance results, customer logos, quotations, deployments, impact statistics, accuracy claims, or partnerships.
- The marketing clips are illustrative, muted loops. They are not live feeds, do not carry autoplay audio, and do not hold essential text hostage to motion.
- Developer attribution belongs in a small, accessible console easter egg, not the landing hero.
- Existing media remains in `assets/`; import it from its exact on-disk path and case.
- Palette note: local video-decoding tools are unavailable in this environment, and a temporary device-local preview was not reachable from the connected browser. No MP4 swatch is claimed as pixel-measured. The selected supporting stills were visually inspected; the palette stays neutral so the real footage remains authoritative and can be adjusted from the viewable draft.
