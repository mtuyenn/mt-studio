export function sceneFrames(speech:number,seconds?:number){
 return Math.max(speech||1,Math.ceil((seconds??(speech?speech/30+.25:3))*30));
}
export const outroFrames=(clip:number,speech:number)=>Math.max(clip,speech+8);

