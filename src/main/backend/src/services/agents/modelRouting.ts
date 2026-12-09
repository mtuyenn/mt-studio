/** Writing, review and scene production have independent provider choices. */
export function directionAgentConfig(){
 const provider=process.env.STUDIO_DIRECTION_PROVIDER||'codex';
 if(provider!=='agy'&&provider!=='codex')throw Error('STUDIO_DIRECTION_PROVIDER phải là agy hoặc codex');
 if(provider==='agy')return {provider,model:process.env.AGY_MODEL||'gemini-4-neon-high'} as const;
 const effort=process.env.CODEX_DIRECTION_EFFORT||'high';
 if(!['low','medium','high','xhigh','max'].includes(effort))throw Error('CODEX_DIRECTION_EFFORT không hợp lệ');
 return {provider,model:process.env.CODEX_DIRECTION_MODEL||'gpt-6.1-sol',effort,executable:process.env.CODEX_PATH||'codex'} as const;
}

export function sceneAgentConfig(){
 const provider=process.env.STUDIO_SCENE_PROVIDER||'agy';
 if(provider!=='agy'&&provider!=='codex')throw Error('STUDIO_SCENE_PROVIDER phải là agy hoặc codex');
 if(provider==='agy')return {provider,model:process.env.AGY_MODEL||'gemini-4-neon-high'} as const;
 const effort=process.env.CODEX_SCENE_EFFORT||'xhigh';
 if(!['low','medium','high','xhigh','max'].includes(effort))throw Error('CODEX_SCENE_EFFORT không hợp lệ');
 return {provider,model:process.env.CODEX_SCENE_MODEL||'gpt-6-luna',effort,executable:process.env.CODEX_PATH||'codex'} as const;
}

export function agentModelLabel(config:ReturnType<typeof sceneAgentConfig>){
 return config.provider+' · '+config.model+(config.provider==='codex'?' · '+config.effort:'');
}
