// Opaque sandboxes have no host Storage. Remotion preferences use page-local
// memory so rendering never needs access to Studio's browser storage.
if(typeof window!=='undefined')for(const name of ['localStorage','sessionStorage'] as const){
 try{void window[name];}catch{
  const values=new Map<string,string>();
  const memory:Storage={get length(){return values.size;},clear:()=>values.clear(),getItem:key=>values.get(String(key))??null,key:index=>[...values.keys()][index]??null,removeItem:key=>{values.delete(String(key));},setItem:(key,value)=>{values.set(String(key),String(value));}};
  Object.defineProperty(window,name,{value:memory,configurable:false});
 }
}
