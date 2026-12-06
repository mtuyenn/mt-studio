/** The writer/reviewer stays on AGY; only explicit scene-code calls use Codex. */
export function sceneAgentConfig(){
 const provider=process.env.STUDIO_SCENE_PROVIDER||'agy';
 if(provider!=='agy'&&provider!=='codex')throw Error('STUDIO_SCENE_PROVIDER phải là agy hoặc codex');
 if(provider==='agy')return {provider,model:process.env.AGY_MODEL||'gemini-4-hydrogen-high'} as const;
 const effort=process.env.CODEX_SCENE_EFFORT||'xhigh';
 if(!['low','medium','high','xhigh','max'].includes(effort))throw Error('CODEX_SCENE_EFFORT không hợp lệ');
 return {provider,model:process.env.CODEX_SCENE_MODEL||'gpt-6-luna',effort,executable:process.env.CODEX_PATH||'codex'} as const;
}
