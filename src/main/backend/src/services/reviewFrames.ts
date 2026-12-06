/** Only parse explicitly cited decoded frame numbers, never scene IDs or seconds. */
export function citedReviewFrames(reason:string){
 const frames:number[]=[];
 for(const match of reason.matchAll(/(?:\bframes?\b|khung(?:\s+hình)?(?:\s+(?:mẫu|tham chiếu))?)\s*[:#]?\s*(\d+)((?:\s*(?:[,،]|và|and)\s*\d+)*)(?:\s*(?:[-–—]|đến)\s*(\d+))?/giu)){
  const first=Number(match[1]),last=match[3]===undefined?undefined:Number(match[3]);
  frames.push(first,...[...match[2].matchAll(/\d+/g)].map(m=>Number(m[0])));
  if(last!==undefined)frames.push(Math.round((first+last)/2),last);
 }
 return [...new Set(frames.filter(f=>Number.isSafeInteger(f)&&f>=0&&f<=18000))];
}
