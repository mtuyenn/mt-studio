---
name: customer-video-direction
description: Apply client and channel direction to video production. Use when handling customer feedback, configuring client profiles, or changing writing, production and QA roles for multiple customers.
---

# Client-specific video production

Read the [production policy](../../../src/main/backend/resources/skills/video-agents/customer-direction.md) when handling a brief or changing model instructions. Consult [documented product patterns](references/product-patterns.md) when changing this workflow. That reference separates vendor behavior from its implementation in this repository.

## Select the client and project

Use the selected client's stable `skillId`, channel identity and current brief. Read saved profiles with `GET /api/skills`. A client's profile can describe its audience, language, tone, detail, visual direction, reusable assets, required brand elements and flexible defaults. Keep the profile concise and relevant to production. Use existing `settings` fields for supported controls such as `voice`, `color`, `logo`, `dictionary`, `preferred` and `avoid`.

Create drafts for other clients through `POST /api/drafts` with `channelPreset=custom`, the actual channel name and selected `skillId`. `channelInstructions` supplies channel or project-specific guidance for that draft. Two clients sharing a display name still need distinct profile IDs. Use references and assets belonging to the selected client.

The [Chuyển Đổi Số Việt profile](../../../src/main/backend/resources/skills/customer-profiles/chuyen-doi-so-viet.md) applies to that channel. Load other client profiles only when selected. Write instructions in English while retaining the client's requested language for narration and visible text, exact brand names and pronunciation entries.

## Maintain feedback at its intended scope

Keep a scene correction on that scene. Persist a preference for future work when the client says it is a lasting requirement. Update the correct profile through `PUT /api/skills/<uuid>` with `name`, `instructions` and `settings`, preserving unrelated settings. Distinguish required brand elements from defaults that a project may override. Apply the current project brief within those requirements.

New drafts retain the selected profile snapshot. Profile updates guide future drafts. Preserve existing approved work when updating a client's preferences.

## Verify the handoff

Check that writing, production and QA receive the selected profile and current request. QA should identify the affected scene, component, evidence and requested correction. Recheck the changed material and actual timing or continuity dependencies. Reuse approved assets or templates when selected by this client, and develop new imagery within the areas left open by the brief.

Use fixtures to verify profile isolation, same-name clients, saved-profile updates and scoped edits. A fixture test establishes data flow and repair behavior; visual quality needs rendered evidence.
