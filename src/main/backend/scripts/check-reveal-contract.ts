import assert from 'node:assert/strict';
import {compileScene} from '../src/services/sceneCode';
const scene=(tag:string,attribute:string)=>'import {Reveal as '+tag+'} from "@studio/video";export default function Scene(){return <'+tag+' '+attribute+'>Đã duyệt</'+tag+'>}';
for(const value of ['from="bottom"','from={"bottom"}','frames={null}','distance={true}'])
 await assert.rejects(compileScene(scene('Enter',value)),/requires a number/);
await assert.rejects(compileScene('import * as Kit from "@studio/video";export default function Scene(){return <Kit.Reveal from={"bottom" as any}>Test</Kit.Reveal>}'),/requires a number/);
await compileScene(scene('Enter','from={12} frames={16} distance={30}'));
await compileScene('function Reveal(p){return p.children}export default function Scene(){return <Reveal from="bottom">Local</Reveal>}');
console.log('PASS studio Reveal numeric contract rejects string/boolean/null before rendering, aliases included; local component unaffected.');
