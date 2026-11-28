'use client';

import {voices} from '../../../../shared/voices';

type Props = {
 selected?: string;
 onSelect?: (voice: string) => void;
};

export default function VoiceSamples({selected,onSelect}:Props){
 return <div className="voice-sample-grid">
  {voices.map(voice=><article className="voice-sample" key={voice.id}>
   <h3>{voice.name}</h3>
   <p>{voice.description}</p>
   <audio
    aria-label={'Nghe giọng '+voice.name}
    controls
    preload="none"
    src={'/media/voice/local-samples/'+voice.id+'.wav'}
    onPlay={event=>{
     const current=event.currentTarget;
     current.closest('.voice-sample-grid')?.querySelectorAll('audio').forEach(audio=>{
      if(audio!==current)audio.pause();
     });
    }}
   />
   {onSelect&&<button type="button" className="subtle" aria-pressed={selected===voice.id} onClick={()=>onSelect(voice.id)}>
    {selected===voice.id?'Đang chọn':'Chọn giọng này'}
   </button>}
  </article>)}
 </div>;
}
