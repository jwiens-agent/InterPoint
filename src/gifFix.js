// Chrome freezes an animated GIF that is painted as an SVG <pattern> fill when the slide runs in a
// sandboxed (opaque-origin) iframe; Firefox animates it. The library paints every stretched picture
// as `<pattern><image/></pattern>` + `<path fill="url(#pattern)">`. A plain <image> clipped to the
// same path animates in both browsers, so GIF pictures are rewritten to that form.
//
// The rewrite is deliberately conservative: anything that does not match the exact shape the library
// emits (single GIF image the size of its tile, path with only known attributes, every use of the
// pattern rewritable) is left untouched.

const PATTERN =
  /<pattern id="([^"]+)" patternUnits="userSpaceOnUse" x="([-\d.]+)" y="([-\d.]+)" width="([\d.]+)" height="([\d.]+)"><image href="(data:image\/gif;base64,[A-Za-z0-9+/=]+)" ([^>]*?)\/><\/pattern>/g;

const KEEP = new Set(['d', 'fill', 'stroke', 'stroke-width', 'stroke-linejoin', 'stroke-linecap', 'stroke-miterlimit', 'stroke-dasharray', 'transform', 'fill-rule']);

/** Attribute list of a tag body, or null if it holds anything other than name="value" pairs. */
function parseAttrs(s) {
  if (s.replace(/[a-zA-Z-]+="[^"]*"/g, '').trim() !== '') return null;
  return [...s.matchAll(/([a-zA-Z-]+)="([^"]*)"/g)].map((m) => [m[1], m[2]]);
}

/** Returns html with GIF pattern fills replaced by clipped <image> elements (or html itself if nothing applies). */
export function unfreezeGifs(html) {
  if (!html.includes('data:image/gif')) return html;
  let out = html;
  const patterns = [...html.matchAll(PATTERN)];
  for (const [whole, id, px, py, pw, ph, href, imgAttrs] of patterns) {
    const wm = /\bwidth="([\d.]+)"/.exec(imgAttrs);
    const hm = /\bheight="([\d.]+)"/.exec(imgAttrs);
    if (!wm || !hm || wm[1] !== pw || hm[1] !== ph || /\btransform=/.test(imgAttrs)) continue;
    const useRe = new RegExp(`<path ([^>]*?)\\/>`, 'g');
    const ref = `fill="url(#${id})"`;
    let n = 0;
    let ok = true;
    const rewritten = out.replace(useRe, (tag, attrStr) => {
      if (!attrStr.includes(ref)) return tag;
      const attrs = parseAttrs(attrStr);
      if (!attrs || attrs.some(([k]) => !KEEP.has(k))) {
        ok = false;
        return tag;
      }
      const get = (k) => attrs.find(([a]) => a === k)?.[1];
      const d = get('d');
      if (!d) {
        ok = false;
        return tag;
      }
      n++;
      const cid = `${id}-c${n}`;
      const t = get('transform');
      const rule = get('fill-rule') ? ` clip-rule="${get('fill-rule')}"` : '';
      const shift = Number(px) || Number(py) ? ` transform="translate(${px},${py})"` : '';
      const rest = attrs.map(([k, v]) => `${k}="${k === 'fill' ? 'none' : v}"`).join(' ');
      return (
        `<g${t ? ` transform="${t}"` : ''}><clipPath id="${cid}"><path d="${d}"${rule}/></clipPath>` +
        `<image href="${href}" ${imgAttrs.trim()}${shift} clip-path="url(#${cid})"/></g><path ${rest}/>`
      );
    });
    if (!ok || n === 0 || rewritten.includes(`url(#${id})`)) continue; // some use could not be rewritten: keep the pattern
    out = rewritten.replace(whole, '');
  }
  return out;
}
