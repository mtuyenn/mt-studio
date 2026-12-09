---
name: algorithm-video
description: Plan, animate and review an executed algorithm or LeetCode example for a short Vietnamese lesson.
---

# Algorithm videos

Bốn mục dùng trực tiếp trong sản xuất. `direction` dành cho đạo diễn và biên kịch. `scene` dành cho họa sĩ dựng cảnh. `facts` dành cho người đối chiếu nguồn. `review` dành cho người xem bản dựng.

## direction
Open the first three seconds with a recognizable decision: find a name in a sorted contact list, place a card into an ordered hand, or choose a route on a map. Show the choice before naming the algorithm. Keep formulas and long code listings out of the opening. Design the payoff around one moment the viewer can predict or explain. For example, after the midpoint comparison, let the viewer call which half of the contacts can be discarded, then reveal why. Avoid implying that a real product runs the illustrated implementation without a source.

When teaching heuristic search, establish what each displayed value measures before comparing numbers. Label g with its destination node, h as an estimate of remaining cost, and each edge weight as the cost of that one edge. Explain the source and assumptions of the heuristic in the example. Stage the transition from the estimated priority at one node to the accumulated cost at a newly reached node.
Build the narration around this video's own question. For a familiar application, begin with what the viewer uses, ask how the hidden mechanism works, and introduce the algorithm as a way to understand that problem. Choose the setup from the topic and the client's current wording. A prediction, counterexample, anecdote or demonstration can serve that setup when it helps explain the mechanism. Introduce the algorithm name at the point requested by the client, and explain its intuition in ordinary words before formal notation. Each scene must answer an earlier question or raise the next one. Put that link in visualBrief so the artist can stage the handoff.

Motivate the method through the problem the opening establishes, run it on a small example, explain the decisive stopping condition, and answer the opening question. A counterexample is useful when the current explanation needs one. Select the steps this topic needs. When an implementation detail is included, first show the bottleneck or mistake it solves. Keep the same objects and example across the lesson. Derive values from the execution evidence. Use reference narrative observations to understand how curiosity, explanation and visual evidence support each other. Create the premise, scene order, example and dialogue for the new subject. Respect the client's supplied opening and story direction.

Choose one mechanism or decision the viewer will understand. Use the exact input, returned result and ordered steps in brief.algorithmTrace. When a comparison matters to this explanation, establish both candidates before revealing the result. For a search lesson, illustrate the difference between encountering a candidate and satisfying the stopping condition. Assign each spoken phrase a specific before state, operation and after state. Alternate a local close-up with a stable overview when that helps explain a choice. Write the caption around the worked example. Preserve exact constraints, invariants and the language of the actual implementation.

For each scene, specify the one question answered by the picture. Choose the visual form by operation: a queue that reorders for priority, bars that exchange places for a swap, or an interval that contracts for binary search. Let the viewer see both choices before revealing the outcome.

## scene
Build arrays, nodes, edges, arrows, indices and code highlights as deterministic Remotion graphics driven by the trace. Use a quiet background and negative space around the active operation. Assign colors to meanings once across the lesson: for example gray for unvisited, amber for the current candidate, green for a confirmed result and red for a discarded option. Reinforce the state with an outline, pointer, icon or short label. Reserve “optimal” for the step that establishes optimality. Show one decision per visual beat. Place a quiet click on a visit or a pop on a confirmed result using the supported sound effects and the same action cue as the animation. Let several rapid operations share one accent so speech stays clear.

For a comparison, stage both methods on the same input with the same operation counted and a common playback rule. Keep both counters and the current items visible at phone size. If simultaneous views crowd the screen, align successive views by the same milestones. Show the difference in work before introducing its complexity notation.

For heuristic search, write g(node) next to accumulated costs and h(node) next to estimates. Keep an estimate in its own annotated callout and the actual edge cost on the corresponding edge. When moving to a new node, show the accumulated sum from the start. Use readable labels and visual staging to explain the change of quantity.
Use the executed steps as the source for indices, costs, pointers and highlighted code. From @studio/video, TraceArray and TraceGraph replay recorded commands, TraceCode highlights the active line, and traceStateAtFrame selects a state on its cue. Draw custom imagery where the default components obscure the decision. Keep the identity of an item as it moves from the input to a comparison or queue. Introduce the two operands before moving the winning item. Show integer values discretely and let the motion between them explain the operation. Reserve a readable hold after the outcome. Time actions with the supplied utterance boundaries; word-level alignment needs its own evidence.

Drive the position of an item from its stable identity. For a swap, carry the same value and label along the crossing path, then change the active code line at the recorded operation. At a narrow phone size, check a middle frame of the crossing as well as the endpoints.

## facts
Verify the input, preconditions, outcome and comparison counts for both sides of a race. A playback duration illustrates the chosen animation speed. Use a measured runtime claim only with an actual benchmark and its conditions. State whether a complexity bound is worst-case, expected or amortized as applicable.

For A*, use the input's actual node identifiers when distinguishing accumulated cost, remaining estimate, priority, edge weight and the new candidate cost at a neighbor. For example, g(A), h(A), f(A), the A-to-G edge weight and the candidate g(G) measure different quantities. Verify the equations against the trace. A transition from an estimate to an observed edge cost requires an explicit explanation and separate labels.
Compare the input, comparison order, returned result and cost against the execution source. Check complexity against the implementation shown, including its queue operations. Distinguish a worked example from a general proof and from acceptance by an online judge.

## review
At phone size, check the first three seconds for the concrete problem or prediction, then trace one item through a decision and into the result. Inspect arrow endpoints, direction, index, state colors and the cue where the counter changes against the recorded steps. Check a side-by-side race for matched inputs and units. Use mixed effect frame offsets to verify that a sound accent lands on the depicted event; audio placement alone cannot certify the listening experience. Identify the specific frame and correction when a viewer could infer the wrong step.

Inspect the frame where an estimate is followed by an edge weight or accumulated cost. Check whether a beginner can identify the node, the quantity being measured and why the value differs. Cite an ambiguous label or missing explanatory transition with its scene and frame.
Read the narration in sequence. Check whether the opening follows the client's requested premise, each scene develops its question, and the conclusion answers it. Judge the story structure against this video's purpose and current request. When a formula or term appears, identify the earlier question it answers and the visible example that gives its operands meaning. Flag a missing explanatory link against the exact scenes when the selected client requests an accessible causal story. A question-shaped opening alone does not establish that the rest of the lesson teaches. Check whether each scene leaves the viewer able to follow the next decision.

Scrub the encoded frames before the comparison, on selection and after the handoff. Can a viewer identify what changed, why that item won, and which state persists into the next scene? Report the scene and frame if an old pointer, value or highlighted line contradicts the trace. Check the final path in both directions when illustrating backtracking.

## Sources
Studio adaptation of [Canvas explainer skill](https://github.com/junjie721/canvas-explainer-videos/blob/e874a470b15726ee81e78d2859dbb1dd4208d0a3/making-canvas-explainer-videos/SKILL.md), [explainer-video](https://github.com/manoletre/explainer-video) and the [tracer API](https://github.com/algorithm-visualizer/tracers.js).
