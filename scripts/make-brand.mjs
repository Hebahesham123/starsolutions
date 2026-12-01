/**
 * Brand files from the logo the site header draws (src/components/ui/
 * logo-shape.ts + the "Star Solution" wordmark in Plus Jakarta Sans Bold).
 *
 *   node scripts/make-brand.mjs
 *
 * Writes public/brand/:
 *   starsolution-logo-light.svg / -dark.svg   full logo, for light / dark backgrounds
 *   starsolution-mark.svg                      the "S" icon
 *   …-512.png / …-1024.png                     transparent PNGs, that many px wide
 *
 * The wordmark is converted to outlines (scripts/assets/PlusJakartaSans-Bold.ttf,
 * SIL Open Font License), so the SVGs look right in any app without the font.
 */
import { writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import sharp from 'sharp';
import opentype from 'opentype.js';

const require = createRequire(import.meta.url);
const jiti = require('jiti')(fileURLToPath(import.meta.url), { interopDefault: true });
const L = jiti('../src/components/ui/logo-shape.ts');
const out = (f) => fileURLToPath(new URL(`../public/brand/${f}`, import.meta.url));
mkdirSync(fileURLToPath(new URL('../public/brand/', import.meta.url)), { recursive: true });

const font = opentype.loadSync(fileURLToPath(new URL('./assets/PlusJakartaSans-Bold.ttf', import.meta.url)));
const C = L.LOGO_COLORS;

/** The constellation, as the header draws it, in a 100×100 box at (x, y) scaled by s. */
function mark(x = 0, y = 0, s = 1, id = 'm') {
  const nodes = L.LOGO_NODES.map((n) => `<circle cx="${n.cx}" cy="${n.cy}" r="${n.r}" fill="url(#${id}-line)"/>`).join('');
  const field = L.LOGO_STARFIELD.map((n) => `<circle cx="${n.cx}" cy="${n.cy}" r="${n.r}" fill="url(#${id}-line)" opacity="0.38"/>`).join('');
  const c = L.LOGO_STAR_CENTER;
  return `<g transform="translate(${x} ${y}) scale(${s})">
<defs>
<linearGradient id="${id}-line" gradientUnits="userSpaceOnUse" x1="74" y1="8" x2="25" y2="88"><stop offset="0" stop-color="${C.accent}"/><stop offset="0.55" stop-color="#2F6BEE"/><stop offset="1" stop-color="${C.primary}"/></linearGradient>
<radialGradient id="${id}-glow"><stop offset="0" stop-color="${C.glow}" stop-opacity="0.42"/><stop offset="0.55" stop-color="${C.glow}" stop-opacity="0.10"/><stop offset="1" stop-color="${C.glow}" stop-opacity="0"/></radialGradient>
<linearGradient id="${id}-star" x1="0" y1="0" x2="0.6" y2="1"><stop offset="0" stop-color="#FFFFFF"/><stop offset="0.5" stop-color="${C.glow}"/><stop offset="1" stop-color="${C.primary}"/></linearGradient>
</defs>
${field}<path d="${L.LOGO_PATH}" stroke="url(#${id}-line)" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" opacity="0.85" fill="none"/>${nodes}
<circle cx="${c.cx}" cy="${c.cy}" r="${c.r * 1.7}" fill="url(#${id}-glow)"/><path d="${L.LOGO_STAR_PATH}" fill="url(#${id}-star)"/>
</g>`;
}

/** Text as an outline path, with the header's -0.02em tracking and the font's kerning. */
function textPath(text, x, baseline, size) {
  const glyphs = font.stringToGlyphs(text);
  const scale = size / font.unitsPerEm;
  const tracking = -0.02 * size;
  let pen = x;
  const parts = [];
  glyphs.forEach((g, i) => {
    parts.push(g.getPath(pen, baseline, size).toPathData(2));
    const kern = i < glyphs.length - 1 ? font.getKerningValue(g, glyphs[i + 1]) * scale : 0;
    pen += g.advanceWidth * scale + kern + tracking;
  });
  return { d: parts.join(''), end: pen - tracking };
}

/**
 * The lockup at the header's proportions: mark 1em, gap 0.3em, wordmark
 * 0.62em, words centred on the mark. `ground` is the background it is for.
 */
function lockup(ground) {
  const S = 100; // mark size
  const size = 0.62 * S;
  const x0 = S + 0.3 * S;
  // Centre the cap height on the mark.
  const cap = (font.tables.os2.sCapHeight || font.ascender * 0.7) * (size / font.unitsPerEm);
  const baseline = S / 2 + cap / 2;
  const star = textPath('Star', x0, baseline, size);
  const space = font.charToGlyph(' ').advanceWidth * (size / font.unitsPerEm) - 0.02 * size;
  const sol = textPath('Solution', star.end + space, baseline, size);
  const width = Math.ceil(sol.end + 2);
  const word = ground === 'dark' ? C.light : C.dark;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${S}" width="${width * 4}" height="${S * 4}">
<title>Star Solution</title>
<defs><linearGradient id="w-sol" gradientUnits="userSpaceOnUse" x1="${star.end}" y1="0" x2="${sol.end}" y2="0"><stop offset="0" stop-color="#2563EB"/><stop offset="1" stop-color="#7C3AED"/></linearGradient></defs>
${mark(0, 0, 1, `lk-${ground}`)}
<path d="${star.d}" fill="${word}"/>
<path d="${sol.d}" fill="url(#w-sol)"/>
</svg>
`;
}

const markSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="400" height="400">
<title>Star Solution</title>
${mark(0, 0, 1, 'mk')}
</svg>
`;

const files = {
  'starsolution-logo-light.svg': lockup('light'),
  'starsolution-logo-dark.svg': lockup('dark'),
  'starsolution-mark.svg': markSvg,
};
for (const [name, svg] of Object.entries(files)) writeFileSync(out(name), svg);

/** Transparent PNG, `width` px wide, rendered from the SVG. */
async function png(svg, width, name) {
  await sharp(Buffer.from(svg), { density: 600 })
    .resize({ width })
    .png({ compressionLevel: 9 })
    .toFile(out(name));
}
for (const w of [512, 1024]) {
  await png(files['starsolution-logo-light.svg'], w, `starsolution-logo-light-${w}.png`);
  await png(files['starsolution-logo-dark.svg'], w, `starsolution-logo-dark-${w}.png`);
  await png(markSvg, w, `starsolution-mark-${w}.png`);
}
console.log('brand files written to public/brand/');
