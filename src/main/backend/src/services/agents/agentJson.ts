export class AgentProtocolError extends Error {constructor(message:string){super(message);this.name='AgentProtocolError';}}

/** Encode otherwise-invalid literal escapes without guessing missing JSON,
 * changing numbers, closing strings, or interpreting generated code. */
export function parseAgentJSON(response:string):unknown{
 const source=response.trim().replace(/^```(?:json)?\s*/i,'').replace(/\s*```$/,'');
 try{return JSON.parse(source);}catch{}
 let encoded='',inside=false;
 for(let i=0;i<source.length;i++){
  const char=source[i];
  if(char==='"'){inside=!inside;encoded+=char;continue;}
  if(inside&&char==='\\'){
   const next=source[i+1];
   if(next&&('"\\/bfnrt'.includes(next)||next==='u'&&/^[\da-f]{4}$/i.test(source.slice(i+2,i+6)))){encoded+=char+next;i++;continue;}
   encoded+='\\\\';continue;
  }
  if(inside&&char.charCodeAt(0)<32){encoded+='\\u'+char.charCodeAt(0).toString(16).padStart(4,'0');continue;}
  encoded+=char;
 }
 try{return JSON.parse(encoded);}catch{
  throw new AgentProtocolError('Antigravity trả JSON bị cắt hoặc sai cấu trúc; không suy đoán dữ kiện hay mã bị thiếu. Checkpoint trước lời gọi được giữ.');
 }
}
