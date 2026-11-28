import {mkdir, mkdtemp, rename, rm, writeFile} from 'node:fs/promises';
import path from 'node:path';
import {storage} from '../src/config/db';
import {checkFFmpeg, ffmpeg, run} from '../src/config/media';
import {music} from '../src/services/voice';

const dest = path.join(storage, 'templates');
await mkdir(dest, {recursive: true});
await mkdir(path.join(storage, 'music'), {recursive: true});
await checkFFmpeg();
await music();
const work = await mkdtemp(path.join(dest, 'sample-'));
try {
  const lines = {
    showcase: 'Vị cà phê buổi sớm. Cùng khám phá từng hạt cà phê.',
    story: 'Một góc bình yên. Dừng chân và lắng nghe câu chuyện nơi đây.',
    kinetic: 'Chạm vào nhịp mới. Để từng con chữ kể câu chuyện của bạn.',
  };
  for (const [template, line] of Object.entries(lines)) {
    const input = path.join(work, template + '.txt');
    const raw = path.join(work, template + '-raw.wav');
    const output = path.join(work, template + '.wav');
    await writeFile(input, line);
    await run('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File',
      'scripts/speak.ps1', input, raw, 'windows-vi-VN'], {windowsHide: true});
    await run(ffmpeg, ['-v', 'error', '-i', raw, '-af', 'apad', '-t', '6',
      '-ar', '44100', '-ac', '1', '-c:a', 'pcm_s16le', output], {windowsHide: true});
    await rename(output, path.join(dest, template + '-voice.wav'));
  }
} finally {
  await rm(work, {recursive: true, force: true});
}
