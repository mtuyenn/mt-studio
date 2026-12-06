---
name: science-video
description: Stage and review a physical, scientific or AI mechanism, or a research finding, as a short Vietnamese explanation.
---

# Science videos

Bốn mục dùng trực tiếp trong sản xuất. `direction` dành cho đạo diễn và biên kịch. `scene` dành cho họa sĩ dựng cảnh. `facts` dành cho người đối chiếu nguồn. `review` dành cho người xem bản dựng.

## direction
Build a causal sequence around the viewer's question. Establish a concrete prediction, show the observation that needs explaining, introduce the mechanism with a visible example, then name its parts as they become necessary. Connect each scale change to the unanswered question it reveals. Return to the starting observation with an explanation the viewer can now give. Use ordered reference captions and images to identify these links and create original staging.

Start with the phenomenon or experimental question. Identify the object, the changing quantity and what would count as an observation. Separate the source's result from the illustrative model used to explain it. Plan a scale change only where the next causal link becomes visible. For a hidden mechanism, establish the whole object, expose one relevant layer and stay at that scale while it acts. For research, show the comparison and conditions before the interpretation. Write narration that explains what one can infer from the visual.

## scene
Build a consistent coordinate system for the parts and a consistent color meaning for each quantity. With Mechanism3D, supply width, height, viewHeight and colored parts (shape, size, at and rotation). Move the cover aside on one cue and let the viewer see the active surface on the next. Label outside the geometry. A fixed connection and an animated SignalPath can distinguish a passing signal from a moving object. For an abstract AI process, stage one concrete input changing representation. Show physical units and mark schematics when distances, colors or time are illustrative.

Use the recorded narration markers to time the reveal. First hold the assembled view, then open one layer, then run the mechanism in that same view. If timing is measured per utterance, use that interval and inspect the rendered cut with the audio. For a research result, stage the control and experimental observations at the same scale.

## facts
Verify quantities, units, experimental conditions and scope against the supplied source. Preserve distinctions among a measurement, a proposed explanation and a schematic simplification. Check whether a claimed effect is causal or an association.

## review
Find the cause on screen before its consequence. Check that a camera move or exploded view cannot be mistaken for physical motion. Compare the labelling and units before and after a change of scale. Cite the exact visual passage or source condition when requesting a fix.

## Sources
Studio adaptation of [popsci-3d-explainer by L-Trunks](https://github.com/L-Trunks/popsci-3d-explainer/blob/ebe86e5cb951a33b7e5a848213c7a9cf9a8cbfd8/skills/popsci-3d-explainer/SKILL.md) ([CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)) and [explainer-video](https://github.com/manoletre/explainer-video). The assembled view, layer reveal and spoken-beat staging are adapted here for vertical Remotion video.
