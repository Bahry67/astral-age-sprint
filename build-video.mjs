// build-video.mjs — builds video.mp4 for "Astral Age Sprint: One Minute of Star Magic".
// Original build program: 8 AI-generated scene stills (see scenes.json) are animated
// with slow zooms/pans and crossfades; the soundtrack is an original synth pad made
// from ffmpeg sine waves. Run: node build-video.mjs
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = dirname(fileURLToPath(import.meta.url));
const manifest = JSON.parse(readFileSync(join(root, 'scenes.json'), 'utf8'));
const work = join(root, 'build');
mkdirSync(work, { recursive: true });

const FPS = 30;
const SHOT_SECONDS = 8.2; // 8 shots, 7 crossfades of 0.8s -> 60.0s total
const FADE = 0.8;
const FRAMES = Math.round(SHOT_SECONDS * FPS);

function run(args) {
  execFileSync('ffmpeg', args, { stdio: 'inherit' });
}

// One animated segment per scene: scale up, then a slow zoompan so the still
// becomes a playing shot. Zoom direction and pan axis alternate per shot.
const segments = manifest.shots.map((shot, i) => {
  const out = join(work, `segment-${i}.mp4`);
  if (existsSync(out)) return out; // reuse a finished segment on re-runs
  const zoomIn = i % 2 === 0;
  const zFrom = zoomIn ? 1.0 : 1.12;
  const zTo = zoomIn ? 1.12 : 1.0;
  const z = `${zFrom}+(${zTo}-${zFrom})*on/${FRAMES - 1}`;
  const x = i % 3 === 0 ? `iw/2-(iw/zoom/2)` : `iw/2-(iw/zoom/2)+(on/${FRAMES - 1}-0.5)*40`;
  const y = i % 3 === 1 ? `ih/2-(ih/zoom/2)+(on/${FRAMES - 1}-0.5)*60` : `ih/2-(ih/zoom/2)`;
  run([
    '-v', 'error', '-y', '-loop', '1', '-i', join(root, shot.file),
    '-vf', `scale=1620:2880,zoompan=z='${z}':x='${x}':y='${y}':d=${FRAMES}:s=1080x1920:fps=${FPS},format=yuv420p`,
    '-frames:v', String(FRAMES), '-c:v', 'libx264', '-preset', 'medium', '-crf', '20', out,
  ]);
  return out;
});

// Join segments with crossfades so the minute plays as one continuous pilot.
let filter = '';
let label = '0:v';
for (let i = 1; i < segments.length; i++) {
  const offset = (i * (SHOT_SECONDS - FADE)).toFixed(3);
  const next = i === segments.length - 1 ? 'vout' : `x${i}`;
  filter += `[${label}][${i}:v]xfade=transition=fade:duration=${FADE}:offset=${offset}[${next}];`;
  label = next;
}
filter = filter.replace(/;$/, '');

const joined = join(work, 'joined.mp4');
if (!existsSync(joined)) {
  run([
    '-v', 'error', '-y',
    ...segments.flatMap((s) => ['-i', s]),
    '-filter_complex', filter, '-map', '[vout]',
    '-c:v', 'libx264', '-preset', 'medium', '-crf', '20', '-r', String(FPS), joined,
  ]);
}

// Original synth pad: Am - F - C - G, 15 seconds each, sine partials with slow
// swells, a soft echo for space, gentle low-pass, fade in and out. No samples.
const chords = [
  [110.0, 164.81, 220.0, 261.63, 440.0],
  [87.31, 130.81, 174.61, 220.0, 349.23],
  [130.81, 196.0, 261.63, 329.63, 523.25],
  [98.0, 146.83, 196.0, 246.94, 392.0],
];
const chordSeconds = 15;
const audioInputs = [];
const audioFilters = [];
let inputIndex = 1; // input 0 is joined.mp4; sine inputs follow
chords.forEach((notes, c) => {
  notes.forEach((freq, n) => {
    const idx = inputIndex++;
    audioInputs.push('-f', 'lavfi', '-i', `sine=frequency=${freq}:duration=${chordSeconds}`);
    const swell = (7 + n * 1.7).toFixed(2);
    audioFilters.push(
      `[${idx}:a]volume='0.10*(0.55+0.45*sin(2*PI*t/${swell}))':eval=frame,adelay=${c * chordSeconds * 1000}|${c * chordSeconds * 1000}[a${idx}]`,
    );
  });
});
const mixLabels = audioFilters.map((_, i) => `[a${i + 1}]`).join('');
const audioFilter =
  audioFilters.join(';') +
  `;${mixLabels}amix=inputs=${audioFilters.length}:normalize=0,` +
  'aecho=0.8:0.7:180:0.25,lowpass=f=2400,afade=t=in:st=0:d=3,afade=t=out:st=56:d=4[aout]';

run([
  '-v', 'error', '-y', '-i', joined, ...audioInputs,
  '-filter_complex', audioFilter, '-map', '0:v', '-map', '[aout]',
  '-c:v', 'copy', '-c:a', 'aac', '-b:a', '128k', '-t', '60',
  '-movflags', '+faststart', join(root, 'video.mp4'),
]);

console.log('video.mp4 written');
