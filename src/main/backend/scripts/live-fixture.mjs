import {studioFetch as fetch} from './studio-fetch.mjs';
// Only call this for a draft created by the current check, never a supplied ID.
export async function deleteTestDraft(api,id){
 const detail=await fetch(api+'/drafts/'+encodeURIComponent(id));
 if(detail.status===404)return;
 if(!detail.ok)throw Error('Cannot inspect test draft for cleanup: '+id);
 const draft=await detail.json();
 const response=await fetch(api+'/drafts/'+encodeURIComponent(id),{method:'DELETE',headers:{'Content-Type':'application/json'},body:JSON.stringify({expectedRevision:draft.output?.id??null})});
 if(!response.ok&&response.status!==404)throw Error('Test draft cleanup failed ('+id+'): '+await response.text());
}
