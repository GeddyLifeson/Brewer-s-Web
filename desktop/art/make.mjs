// Draws the installer's pictures and silent films into build/. Needs Playwright and ffmpeg: node art/make.mjs
import { createRequire } from 'node:module'
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
const { chromium } = createRequire(import.meta.url)('playwright')
const here = import.meta.dirname, out = path.join(here, '../build'), tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'films-'))
const ff = (...a) => execFileSync('ffmpeg', ['-loglevel', 'error', '-y', ...a])
fs.mkdirSync(out, { recursive: true })
const b = await chromium.launch(), p = await b.newPage()
await p.goto('file://' + path.join(here, 'films.html'))
await p.evaluate(() => window.ready)
const shot = async (name, t, to) => fs.writeFileSync(to, Buffer.from((await p.evaluate(([n, t]) => (draw(n, t), document.querySelector('canvas').toDataURL('image/png')), [name, t])).split(',')[1], 'base64'))
for (const [name, seconds] of [['pad', 6], ['flight', 6], ['orbit', 6], ['load', 6]]) {
  const n = seconds * 24, dir = path.join(tmp, name)
  fs.mkdirSync(dir)
  for (let k = 0; k < n; k++) await shot(name, k / n, path.join(dir, String(k).padStart(3, '0') + '.png'))
  const from = ['-framerate', '24', '-i', path.join(dir, '%03d.png')]
  // Windows' own film control plays silent 8-bit run-length films and nothing newer.
  if (name !== 'load') ff(...from, '-filter_complex', 'split[a][b];[a]palettegen=max_colors=250:reserve_transparent=0[p];[b][p]paletteuse=dither=none', '-pix_fmt', 'pal8', '-c:v', 'msrle', '-g', '1', path.join(out, name + '.avi'))
  if (process.argv[2]) ff('-stream_loop', '1', ...from, '-vf', 'scale=iw*2:-2:flags=lanczos', '-pix_fmt', 'yuv420p', path.join(process.argv[2], name + '.mp4'))
}
for (const [name, file] of [['pad', 'installerSidebar'], ['orbit', 'uninstallerSidebar'], ['head', 'installerHeader']]) {
  await shot(name, 0.1, path.join(tmp, file + '.png'))
  ff('-i', path.join(tmp, file + '.png'), '-pix_fmt', 'bgr24', path.join(out, file + '.bmp'))
}
await b.close()
fs.rmSync(tmp, { recursive: true })
// The fanfare and the lettering, in the forms Windows can use without help.
ff('-i', path.join(here, '../../app/src/sounds/start1.mp3'), '-ar', '32000', '-c:a', 'pcm_s16le', path.join(out, 'fanfare.wav'))
execFileSync('python3', ['-c', 'import sys;from fontTools.ttLib import TTFont;f=TTFont(sys.argv[1]);f.flavor=None;f.save(sys.argv[2])', path.join(here, '../../app/node_modules/@fontsource/righteous/files/righteous-latin-400-normal.woff2'), path.join(out, 'righteous.ttf')])
