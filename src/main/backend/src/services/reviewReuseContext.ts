import {fingerprint,codeIdentity,fileIdentity,mediaFile} from './artifacts';
import {agentSkill,videoSubject} from './agents/agentSkills';
import {model} from './agents/cli';
import {rendererKey} from './render';
import {visualReviewVersion,type Detail} from '../../../../shared/types';

// Local edit instructions are checked afresh on their explicit targets. All
// global customer/source/render/reviewer dependencies must still be identical.
export async function reviewReuseContext(d:Detail){
 return fingerprint({version:visualReviewVersion,model,renderer:await rendererKey(),reviewer:await agentSkill('review',videoSubject(d)),
  code:await codeIdentity(['src/services/reviewReuseContext.ts','src/services/editReviewBase.ts','src/services/roughCut.ts','src/services/cutRepairScope.ts','src/services/readingEvidence.ts','src/services/phoneQuality.ts','scripts/phone-evidence.py','scripts/ocr.ps1','src/services/frameSampling.ts','src/services/reviewFrames.ts','src/services/frameSelection.ts','src/services/motionEvidence.ts','scripts/motion-strips.py','src/services/reviewEvidence.ts','src/services/fidelity.ts','src/services/repairSources.ts','src/services/agents/QACriticAgent.ts','src/services/agents/cli.ts','src/services/agents/contextFiles.ts','src/services/sourceReviewCache.ts']),
  topic:d.topic,channel:d.channel,format:d.format,profile:d.channelProfile,skill:d.skill,brand:d.brand,plan:d.plan,designNote:d.state.designNote,
  sources:await Promise.all(d.sources.map(async s=>({...s,bytes:s.media?await fileIdentity(await mediaFile(s.media)):null})))
 });
}
