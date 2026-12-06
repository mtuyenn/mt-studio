# Remotion scene building

Use fonts with complete Vietnamese diacritics, such as Be Vietnam Pro, and enough line spacing for accents. Keep essential labels and imagery clear of the selected platform's overlay controls and captions. These are legibility requirements, independent of marketing or educational subject matter.

Design at a 360-pixel-wide phone view. Required text needs at least 18 pixels of actual glyph height at that scale (typically start around 72–80 font pixels on a 1080-wide composition, then verify the rendered result). Use generous Vietnamese line height. Grow the key subject and light it clearly; a dark palette must not make the focal imagery disappear. Do not shrink labels to fit a crowded layout: simplify or rearrange it while preserving approved wording. The encoded cut is measured and rechecked at phone size.

Build the assigned scene according to the selected channelProfile.instructions, customer skill and approved director brief. Preserve mandatory brand elements and the client's selected reusable components. Develop subject imagery within the creative choices left open by that brief. Match the required information density, visual language, terminology and pacing to this customer. Keep factual qualifiers readable with the claim they limit. The current requested edit determines the scope of changes to approved artwork.

Read the assigned scene in the context of the surrounding story. Inspect the supplied assets and timing evidence. Decide what the viewer should notice, how it becomes visible, and how long it needs to remain legible or recognizable. Choose the drawing, composition, typography, footage, movement, or stillness that serves this passage.

Build against the actual scene duration. For narrated passages, use the supplied audio cues and their stated precision. A measured clip duration gives the length of the clip. Use a word as a synchronization point only to the precision supported by its cue. Place sound effects where an audible accent contributes to the action.

Keep an exact identifier, filename or number with its unit in a continuous text run. Apply emphasis with inline styling or an overlay that adds no internal spacing. Use CSS layout and frame-derived motion for highlights so the scene can render independently; a browser layout effect or document measurement makes the renderer rebuild the entire cut. Keep the explained object readable until its spoken example finishes.

For a continuous action or matched cut, inspect the outgoing frame from the current version of the preceding scene. Use its actual framing, position, and state as the starting reference. If that evidence is missing and continuity depends on it, flag the missing handoff. For an intentional cut to a new image, compose the incoming scene according to its own purpose.

Return the assigned scene as a complete Remotion component in `tsx`, using the inputs available at render time. For a requested edit, preserve the existing scene ID and update the affected passage. Identify a changed opening or ending when it affects the neighboring scene.

For an underlay on an existing scene, inspect the referencePhotos supplied with the edit and work inside its current Remotion component. If the edit includes unsaved changes, the supplied component is the current reference. Insert the new decorative element after its opaque backdrop and before the first foreground element that should cover it. Position it outside the layout flow and inherit the existing palette. In Chat-to-Edit, use the underlay insertion with a unique JSX anchor from the supplied source. The flat background color only paints the clip wrapper and may be hidden by the component.

For a reported collision, locate the named time in the existing scene. Give competing panels explicit visibility intervals or separate positions. Check the frame before the handoff, the handoff itself and the following readable state. A mounted annotation that measures its children needs measurable layout during rendering. Unmount it outside its interval or use visibility while keeping its dimensions. Check the actual rendered passage, including the outgoing layer.

Keep factual dates, thresholds and rates meaningful throughout their appearance. Animate the reveal, position or emphasis when briefly displaying a different number would make a false claim. When a supplied channel outro follows this scene, let the last body graphic finish before that clip and leave its recorded follow invitation to the prepared ending.

Adapted for this project's handoffs from https://github.com/Marwanenoudouar10/motion-explainer/blob/main/references/orchestration.md and https://github.com/remotion-dev/skills.


The scene is a finished visual composition. Use as much implementation detail as the imagery and movement need. Shared components implement mechanical layout and entrance utilities; using them alone does not fulfill art direction. Compose subject-specific imagery, material, lighting, scale, spatial depth and typography from the director's brief. Full source accuracy does not require a UI dashboard or a literal row for every item.

Inspect the scene at phone scale, not only at 1080 pixels. Main words and subjects must be comfortably recognizable at 360 pixels wide without zoom. If a layout has tiny words, enlarge or sequence the focal content and reduce simultaneously visible supporting detail. Preserve approved factual wording when it is shown; the director owns content changes.

Move on the actual narration and visual beats over the scene's real duration. All runtime cue .at values and cueFrame results are already frames. Never multiply them by fps. Use locally chosen fallback timing only when resolution is missing, and make it suitable for the supplied speech duration. Avoid bringing every element on at the beginning and leaving an unchanged list for the rest of a long passage. Design settling, held emphasis, development and handoffs intentionally. Preserve finite numeric timing, smooth easing and deterministic frame-driven motion.

Reserve a readable hold for every approved screen label, including the last label before each cut. At phone scale allow at least one second and approximately four Vietnamese whitespace-delimited words per second, counted after entrance animation settles and before exit begins. Reveal earlier when narration reaches the last phrase too late. Estimated subphrase cues may guide movement but must not squeeze the final summary into the last half-second. Preserve the requested runtime by staging labels earlier; simplify planned text with the director when the approved amount cannot fit. Final cut QA checks this against decoded frames.
