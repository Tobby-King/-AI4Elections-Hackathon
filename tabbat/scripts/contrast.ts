/**
 * Colour contrast of the theme tokens in src/app/globals.css (WCAG 2.1).
 *
 *   npx tsx scripts/contrast.ts          print a table for light and dark
 *
 * WCAG 2.1 AA asks for 4.5:1 for normal text and 3:1 for large text
 * (24px, or 18.66px bold) and for icons and borders that carry meaning.
 * See-through fills are laid over the page colour before measuring.
 */
import { readFileSync } from "node:fs";
import path from "node:path";

type RGB = [number, number, number];
type RGBA = [number, number, number, number];

export function parseColour(v: string): RGBA | null {
  const s = v.trim();
  let m = /^#([0-9a-f]{6})$/i.exec(s);
  if (m) return [0, 2, 4].map((i) => parseInt(m![1].slice(i, i + 2), 16)).concat(1) as RGBA;
  m = /^#([0-9a-f]{3})$/i.exec(s);
  if (m) return [...m[1]].map((c) => parseInt(c + c, 16)).concat(1) as RGBA;
  m = /^rgba?\(([^)]+)\)$/i.exec(s);
  if (m) {
    const p = m[1].split(",").map((x) => parseFloat(x));
    return [p[0], p[1], p[2], p[3] ?? 1];
  }
  return null;
}

/** Lays a see-through colour over a solid one. */
export const over = (top: RGBA, under: RGB): RGB => [0, 1, 2].map((i) => top[i] * top[3] + under[i] * (1 - top[3])) as RGB;

const lum = (c: RGB) => {
  const [r, g, b] = c.map((x) => { const s = x / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

/** WCAG contrast ratio, from 1 to 21. */
export function ratio(a: RGB, b: RGB): number {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
}

/** The custom properties set in one CSS block, read from the stylesheet. */
export function tokens(css: string, selector: RegExp): Record<string, string> {
  const at = css.search(selector);
  if (at < 0) throw new Error(`no block ${selector}`);
  const open = css.indexOf("{", at);
  const close = css.indexOf("}", open);
  const out: Record<string, string> = {};
  for (const m of css.slice(open + 1, close).matchAll(/--([a-z0-9-]+):\s*([^;]+);/g)) out[m[1]] = m[2].trim();
  return out;
}

export function themes(css = readFileSync(path.join(__dirname, "../src/app/globals.css"), "utf8")) {
  const light = tokens(css, /^:root \{/m);
  const dark = { ...light, ...tokens(css, /^:root\[data-theme="dark"\] \{/m) };
  return { light, dark };
}

/** Text colours and the surfaces they sit on. */
export const TEXT = ["label", "label-2", "label-3", "tint", "brand", "green", "green-text", "orange", "orange-text", "red", "red-text", "yellow", "indigo", "indigo-text", "teal", "gray"];
export const SURFACES = ["bg", "bg-2", "bg-3", "bg-elevated", "sidebar", "fill on bg", "fill on bg-2", "fill-2 on bg-2"];

export function surface(t: Record<string, string>, name: string): RGB {
  const [top, , base] = name.split(" ");
  const under = parseColour(t[base ?? top])!;
  const flat: RGB = [under[0], under[1], under[2]];
  return base ? over(parseColour(t[top])!, flat) : flat;
}

export function table(t: Record<string, string>) {
  const rows: { text: string; on: string; ratio: number }[] = [];
  for (const text of TEXT) {
    const c = parseColour(t[text]);
    if (!c) continue;
    for (const on of SURFACES) {
      const s = surface(t, on);
      rows.push({ text, on, ratio: ratio(over(c, s), s) });
    }
  }
  return rows;
}

if (process.argv[1] && /contrast\.ts$/.test(process.argv[1])) {
  const { light, dark } = themes();
  for (const [name, t] of Object.entries({ light, dark })) {
    console.log(`\n${name}: text on surface (ratio; * below 4.5, ** below 3)`);
    console.log(["".padEnd(12), ...SURFACES.map((s) => s.padStart(14))].join(""));
    for (const text of TEXT) {
      const rs = table(t).filter((r) => r.text === text);
      if (!rs.length) continue;
      console.log([text.padEnd(12), ...rs.map((r) => (r.ratio.toFixed(2) + (r.ratio < 3 ? "**" : r.ratio < 4.5 ? "* " : "  ")).padStart(14))].join(""));
    }
    const lime = parseColour(t["lime"])!, onLime = parseColour(t["on-lime"])!;
    console.log(`on-lime on lime: ${ratio([onLime[0], onLime[1], onLime[2]], [lime[0], lime[1], lime[2]]).toFixed(2)}`);
  }
}
