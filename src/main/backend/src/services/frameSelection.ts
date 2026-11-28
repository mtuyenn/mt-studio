/** Keep FFmpeg's expression tree shallow for large, exact frame selections. */
export function frameSelection(frames:number[]){
 const ordered=[...new Set(frames)].sort((a,b)=>a-b);
 if(!ordered.length||ordered.some(f=>!Number.isSafeInteger(f)||f<0))throw Error('Danh sách khung hình cần số nguyên không âm');
 const join=(from:number,to:number):string=>{
  if(to-from===1)return 'eq(n\\,'+ordered[from]+')';
  const middle=from+Math.floor((to-from)/2);return '('+join(from,middle)+'+'+join(middle,to)+')';
 };return join(0,ordered.length);
}
