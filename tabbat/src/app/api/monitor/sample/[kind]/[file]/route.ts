import { rateLimit, safeError } from "@/lib/http";

export const dynamic = "force-dynamic";

/**
 * Generated pictures for the labelled sample data:
 * post images drawn as obviously synthetic cards. No real person or document.
 */
const PALETTES = [["#2563eb", "#7c3aed"], ["#0891b2", "#2563eb"], ["#db2777", "#f97316"], ["#16a34a", "#0891b2"], ["#9333ea", "#db2777"], ["#ea580c", "#eab308"], ["#0f766e", "#65a30d"]];
const POSTS: Record<string, [string, string, string]> = {
  wristband: ["SAMPLE POST", "Wristband needed to vote?", "SAMPLE · invented claim"],
  notice: ["NOTICE", "Polling Unit 012 relocated", "SAMPLE · edited notice"],
  blog: ["COMMUNITY BLOG", "Report: wristband needed", "SAMPLE · blog preview"],
};

function hash(s: string) {
  let h = 2166136261;
  for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return Math.abs(h);
}

export async function GET(req: Request, ctx: { params: Promise<{ kind: string; file: string }> }) {
  try {
    rateLimit(req, 120, "sample-image");
  } catch (e) {
    return new Response(safeError(e).message, { status: 429 });
  }
  const { kind, file } = await ctx.params;
  const seed = file.replace(/\.svg$/, "").replace(/[^a-z0-9_-]/gi, "").slice(0, 40);
  // Only the known names. Made on request and never stored, so made-up names cannot fill the disk.
  if (kind !== "post" || !Object.hasOwn(POSTS, seed) || file !== `${seed}.svg`) return new Response("not found", { status: 404 });
  const [a, b] = PALETTES[hash(seed) % PALETTES.length];
  const [top, head, foot] = POSTS[seed];
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 480 270"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs><rect width="480" height="270" fill="url(#g)"/><rect x="24" y="24" width="432" height="222" rx="14" fill="#ffffff" fill-opacity=".93"/><text x="48" y="70" font-family="-apple-system,Segoe UI,sans-serif" font-size="15" font-weight="700" letter-spacing="2" fill="${a}">${top}</text><text x="48" y="118" font-family="-apple-system,Segoe UI,sans-serif" font-size="26" font-weight="700" fill="#111827">${head}</text><rect x="48" y="140" width="300" height="9" rx="4" fill="#e5e7eb"/><rect x="48" y="160" width="260" height="9" rx="4" fill="#e5e7eb"/><rect x="48" y="180" width="320" height="9" rx="4" fill="#e5e7eb"/><text x="48" y="226" font-family="-apple-system,Segoe UI,sans-serif" font-size="13" font-weight="600" fill="#b91c1c">${foot}</text></svg>`;
  return new Response(svg, { headers: { "content-type": "image/svg+xml", "cache-control": "public, max-age=86400", "content-security-policy": "default-src 'none'; style-src 'unsafe-inline'" } });
}
