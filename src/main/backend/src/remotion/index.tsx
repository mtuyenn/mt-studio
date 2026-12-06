import './isolation';
import React from 'react';
import {Composition,registerRoot} from 'remotion';
import {StudioComposition,type StudioProps} from './Composition';
import {duration} from '../../../../shared/types';
const empty:StudioProps={api:'http://127.0.0.1:4000',timeline:{format:'video',fps:30,width:1080,height:1920,channel:'TikTok',template:'auto',color:'#10141c',tracks:{visual:[],text:[],voice:[],music:[]}}};
registerRoot(()=> <Composition id="Studio" component={StudioComposition} defaultProps={empty} width={1080} height={1920} fps={30} durationInFrames={30} calculateMetadata={({props})=>({width:props.timeline.width,height:props.timeline.height,durationInFrames:duration(props.timeline),fps:props.timeline.fps})}/>);
