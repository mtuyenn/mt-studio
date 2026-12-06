import assert from 'node:assert/strict';
import dotenv from 'dotenv';
import {mkdtemp,rm} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {checkMediaPython,run} from '../src/config/media';

dotenv.config({override:true,quiet:true});
const configured=process.env.PYTHON;
const python=(await run(configured||'python',['-c','import sys; print(sys.executable)'],{windowsHide:true})).stdout.trim();
const dir=await mkdtemp(path.join(os.tmpdir(),'studio-media-python-'));
try{
 // A real isolated interpreter reproduces the production failure without mocks.
 await run(python,['-m','venv','--without-pip',dir],{windowsHide:true,timeout:30000});
 const isolated=path.join(dir,process.platform==='win32'?'Scripts/python.exe':'bin/python');
 process.env.PYTHON=isolated;
 for(let attempt=0;attempt<2;attempt++)await assert.rejects(checkMediaPython(),error=>
  error instanceof Error&&error.message.includes(isolated)&&error.message.includes('Pillow')&&error.message.includes('requirements.txt'));
 process.env.PYTHON=python;
 await checkMediaPython();
 await checkMediaPython();
 console.log('PASS real isolated Python without Pillow fails early with its executable and install command; configured media Python passes and failure does not poison retry.');
}finally{
 if(configured===undefined)delete process.env.PYTHON;else process.env.PYTHON=configured;
 assert.equal(path.dirname(dir),path.resolve(os.tmpdir()));
 await rm(dir,{recursive:true,force:true});
}
