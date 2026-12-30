// Speaks the lines in lines.json (ElevenLabs), puts each one at its second and lays the voice over the film's own sound.
//   node films/voice.mjs <app> <film.mp4> <out.mp4>      the key comes from ELEVENLABS_API_KEY. Lines that were spoken before are reused.
import fs from 'node:fs'; import path from 'node:path'; import crypto from 'node:crypto'; import { execFileSync } from 'node:child_process'; import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url)), [app, film, to] = process.argv.slice(2), VOICE = process.env.VOICE || 'JBFqnCBsd6RMkjVDRZzb', lines = JSON.parse(fs.readFileSync(path.join(here, 'lines.json')))[app], dir = path.join(here, 'spoken'); fs.mkdirSync(dir, { recursive: true });
const length = f => +execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', f]);
const clips = await Promise.all(lines.map(async ([at, text], i) => {
  const f = path.join(dir, `${app}-${crypto.createHash('sha1').update(VOICE + text).digest('hex').slice(0, 10)}.mp3`), raw = f + '.raw.mp3';
  if (!fs.existsSync(f)) {
    await new Promise(r => setTimeout(r, i * 350)); // a few at a time
    for (let n = 0; ; n++) { const r = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${VOICE}?output_format=mp3_44100_128`, { method: 'POST', headers: { 'xi-api-key': process.env.ELEVENLABS_API_KEY, 'content-type': 'application/json' }, body: JSON.stringify({ text, model_id: 'eleven_multilingual_v2', previous_text: lines.slice(0, i).map(l => l[1]).join(' ') || undefined, next_text: lines[i + 1]?.[1], voice_settings: { stability: .5, similarity_boost: .8, style: .2, use_speaker_boost: true } }) });
      if (r.ok) { fs.writeFileSync(raw, Buffer.from(await r.arrayBuffer())); break; } const why = (await r.text()).slice(0, 300); if (r.status !== 429 || n > 6) throw new Error(`${r.status} ${why}`); await new Promise(x => setTimeout(x, 1500)); }
    const cut = 'silenceremove=start_periods=1:start_threshold=-48dB'; execFileSync('ffmpeg', ['-y', '-v', 'error', '-i', raw, '-af', `${cut},areverse,${cut},areverse,afade=t=in:d=0.01`, '-b:a', '192k', f]); fs.rmSync(raw);
  } return { at, text, f, s: length(f) };
}));
clips.forEach((c, i) => console.log(c.at.toFixed(2), c.s.toFixed(2) + 's', i + 1 < clips.length && c.at + c.s > clips[i + 1].at - .08 ? 'RUNS INTO THE NEXT' : 'ok', c.text));
const vtt = s => `00:${String(Math.floor(s / 60)).padStart(2, '0')}:${(s % 60).toFixed(3).padStart(6, '0')}`; fs.writeFileSync(path.join(here, app + '.vtt'), 'WEBVTT\n\n' + clips.map(c => `${vtt(c.at)} --> ${vtt(c.at + Math.max(c.s, .9))}\n${c.text}\n`).join('\n'));
if (to) { const n = clips.length, L = length(film), g = clips.map((c, i) => `[${i + 1}:a]aresample=48000,aformat=channel_layouts=stereo,adelay=${Math.round(c.at * 1000)}:all=1[v${i}]`).join(';') + `;${clips.map((_, i) => `[v${i}]`).join('')}amix=inputs=${n}:normalize=0,apad,atrim=0:${L},highpass=f=70,acompressor=threshold=-20dB:ratio=3:attack=8:release=120,loudnorm=I=-15:TP=-2:LRA=7,aresample=48000,asplit[voice][key];[0:a]aresample=48000,volume=0.62[m];[m][key]sidechaincompress=threshold=0.03:ratio=6:attack=25:release=420[low];[low][voice]amix=inputs=2:normalize=0,alimiter=limit=0.89[a]`;
  execFileSync('ffmpeg', ['-y', '-v', 'error', '-i', film, ...clips.flatMap(c => ['-i', c.f]), '-filter_complex', g, '-map', '0:v', '-map', '[a]', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-t', String(L), '-movflags', '+faststart', to]); console.log('made', to); }
