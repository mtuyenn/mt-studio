import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';

const skillFiles = {
  source: 'source-reading.md',
  direction: 'video-direction.md',
  scene: 'remotion-scene-building.md',
  review: 'video-review.md',
} as const;

export async function agentSkill(role: keyof typeof skillFiles) {
  const file = new URL('../../../resources/skills/video-agents/' + skillFiles[role], import.meta.url);
  return readFile(file, 'utf8');
}

// Editing a skill must invalidate results produced with the previous instructions.
export async function agentSkillsKey() {
  const contents = await Promise.all(Object.values(skillFiles).map(file =>
    readFile(new URL('../../../resources/skills/video-agents/' + file, import.meta.url), 'utf8')));
  return createHash('sha256').update(JSON.stringify(contents)).digest('hex');
}
