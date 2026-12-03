"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Icon, type IconName } from "@/components/Icon";
import { CountUp, Switch, api, fmtDate, spotlight, useCopy } from "@/components/ui";
import { normalize } from "@/lib/normalize";
import type { Issuer, RegistryEntry } from "@/lib/types";

const GENESIS = "0".repeat(64);
const TAMPER_FROM = "20 February 2027";
const TAMPER_TO = "27 February 2027";

// Same canonical form the server signs (src/lib/crypto.ts canonicalJson).
function canonical(v: unknown): string {
  if (v === null || typeof v !== "object") return JSON.stringify(v);
  if (Array.isArray(v)) return `[${v.map(canonical).join(",")}]`;
  const o = v as Record<string, unknown>;
  return `{${Object.keys(o).filter((k) => o[k] !== undefined).sort().map((k) => `${JSON.stringify(k)}:${canonical(o[k])}`).join(",")}}`;
}
async function sha256(s: string) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
function b64url(s: string): Uint8Array {
  const b = atob(s.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((s.length + 3) % 4));
  return Uint8Array.from(b, (c) => c.charCodeAt(0));
}
async function edVerify(pub: string, data: string, sig: string): Promise<boolean | null> {
  try {
    const key = await crypto.subtle.importKey("raw", b64url(pub) as BufferSource, { name: "Ed25519" }, false, ["verify"]);
    return await crypto.subtle.verify({ name: "Ed25519" }, key, b64url(sig) as BufferSource, new TextEncoder().encode(data));
  } catch {
    return null; // browser without Ed25519 in WebCrypto
  }
}

type Check = { seq: number; ok: boolean; problems: string[]; sig: boolean | null };

/** Verifies every entry in order. `pace` (ms) only slows the reporting so the check can be watched. */
async function verifyAll(entries: RegistryEntry[], onProgress: (c: Check) => void, pace = 0) {
  const keys = new Map<string, { pub: string; owner: string; revoked: boolean }>();
  let prev = GENESIS;
  for (const [i, e] of entries.entries()) {
    const problems: string[] = [];
    const bytes = canonical({ seq: e.seq, ts: e.ts, type: e.type, actor: e.actor, keyId: e.keyId, body: e.body, prevHash: e.prevHash });
    const b = e.body as Record<string, string>;
    if (e.seq !== i) problems.push("sequence gap");
    if (e.prevHash !== prev) problems.push("link to previous entry broken");
    if ((await sha256(`${bytes}.${e.sig}`)) !== e.hash) problems.push("hash does not match contents");
    if (e.type === "registry.genesis") keys.set(e.keyId, { pub: b.publicKey, owner: "registry", revoked: false });
    const k = keys.get(e.keyId);
    let sig: boolean | null = null;
    if (!k) problems.push("unknown signing key");
    else {
      sig = await edVerify(k.pub, bytes, e.sig);
      if (sig === false) problems.push("signature invalid");
      if (k.owner !== e.actor) problems.push("key not owned by actor");
    }
    if (e.type === "issuer.register") keys.set(b.keyId, { pub: b.publicKey, owner: b.issuerId, revoked: false });
    if (e.type === "key.rotate") keys.set(b.newKeyId, { pub: b.publicKey, owner: b.issuerId, revoked: false });
    if (e.type === "key.revoke") { const kk = keys.get(b.keyId); if (kk) kk.revoked = true; }
    if (e.type === "message.sign" && (await sha256(normalize(b.text))) !== b.fingerprint) problems.push("fingerprint does not match text");
    prev = e.hash;
    onProgress({ seq: e.seq, ok: problems.length === 0, problems, sig });
    if (pace > 0) await new Promise((r) => setTimeout(r, pace));
    else if (i % 4 === 0) await new Promise((r) => setTimeout(r, 30));
  }
}

const TYPE_PILL: Record<string, string> = { "registry.genesis": "pill-indigo", "issuer.register": "pill-blue", "message.sign": "pill-green", "message.revoke": "pill-red", "key.rotate": "pill-orange", "key.revoke": "pill-red" };
const TYPE_ICON: Record<string, IconName> = { "registry.genesis": "cube", "issuer.register": "person", "message.sign": "seal", "message.revoke": "xmark", "key.rotate": "refresh", "key.revoke": "key" };

type State = "idle" | "checking" | "ok" | "bad";

function short(h: string | undefined, a = 10, b = 6) {
  if (!h) return "";
  return h.length > a + b + 1 ? `${h.slice(0, a)}…${h.slice(-b)}` : h;
}

/** Wraps the locally edited words so the tamper is visible. */
function highlight(text: string, needle: string): ReactNode {
  const i = text.indexOf(needle);
  if (i < 0) return text;
  return <>{text.slice(0, i)}<mark className="reg-mark">{needle}</mark>{text.slice(i + needle.length)}</>;
}

export function RegistryClient() {
  const [data, setData] = useState<{ entries: RegistryEntry[]; issuers: Issuer[] } | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [checks, setChecks] = useState<Map<number, Check>>(new Map());
  const [running, setRunning] = useState(false);
  const [tamper, setTamper] = useState(false);
  const [done, setDone] = useState(false);
  const { copied, copy } = useCopy();

  useEffect(() => {
    api<{ entries: RegistryEntry[]; issuers: Issuer[] }>("/api/registry").then(setData).catch(() => setLoadError(true));
  }, []);

  const tamperedSeq = useMemo(() => {
    const t = data?.entries.find((e) => e.type === "message.sign" && String((e.body as Record<string, string>).text).includes(TAMPER_FROM));
    return t?.seq ?? null;
  }, [data]);

  const entries = useMemo(() => {
    if (!data) return [];
    if (!tamper) return data.entries;
    const copy: RegistryEntry[] = structuredClone(data.entries);
    const target = copy.find((e) => e.type === "message.sign" && String((e.body as Record<string, string>).text).includes(TAMPER_FROM));
    if (target) (target.body as Record<string, string>).text = String((target.body as Record<string, string>).text).replace(TAMPER_FROM, TAMPER_TO);
    return copy;
  }, [data, tamper]);

  async function run() {
    setRunning(true);
    setDone(false);
    setChecks(new Map());
    const reduce = typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const pace = reduce ? 0 : Math.max(40, Math.min(140, Math.round(2200 / Math.max(1, entries.length))));
    await verifyAll(entries, (c) => setChecks((m) => new Map(m).set(c.seq, c)), pace);
    setRunning(false);
    setDone(true);
  }
  useEffect(() => { setChecks(new Map()); setDone(false); }, [tamper]);

  const bad = [...checks.values()].filter((c) => !c.ok);
  const noSig = [...checks.values()].some((c) => c.sig === null);
  const issuerName = (id: string) => data?.issuers.find((i) => i.id === id)?.shortName ?? id;
  const total = entries.length;
  const pct = total ? Math.round((checks.size / total) * 100) : 0;
  const head = data?.entries.at(-1);
  const signedCount = data?.entries.filter((e) => e.type === "message.sign").length ?? 0;
  const revokeCount = data?.entries.filter((e) => e.type === "message.revoke" || e.type === "key.revoke").length ?? 0;

  function blockState(seq: number): State {
    const c = checks.get(seq);
    if (c) return c.ok ? "ok" : "bad";
    return running && seq === checks.size ? "checking" : "idle";
  }
  /** State of the hash link from entry `seq` back to `seq - 1`. */
  function linkState(seq: number): State {
    const lower = checks.get(seq - 1);
    const upper = checks.get(seq);
    if (lower && !lower.ok) return "bad";
    if (upper?.problems.includes("link to previous entry broken")) return "bad";
    if (upper) return "ok";
    if (lower && running) return "checking";
    return "idle";
  }

  function download() {
    const blob = new Blob([JSON.stringify(data?.entries ?? [], null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "tabbat-registry.json";
    a.click();
    URL.revokeObjectURL(a.href);
  }

  function jumpTo(seq: number) {
    document.getElementById(`reg-entry-${seq}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
  }

  const status = running
    ? `Checking entry ${Math.min(checks.size + 1, total)} of ${total}`
    : done
      ? bad.length ? "Tampering detected" : "Chain intact"
      : tamper ? "Tamper armed: run the check" : "Ready to verify";

  return (
    <div className="reg">
      <header className="page-header reg-hero">
        <div className="reg-hero-copy">
          <div className="eyebrow">Public record · Append-only</div>
          <h1 className="large-title reg-title">A history no one can <span className="grad-text">quietly rewrite</span>.</h1>
          <p className="callout secondary">Every signed message, revocation and key change, in an append-only chain. Each entry holds the hash of the one before, so any edit to history is detectable. Check it yourself, right here in your browser.</p>
        </div>
        <div className="card card-grad reg-head" aria-live="polite">
          <div className="hstack" style={{ gap: 8 }}>
            <span className="pill pill-green pill-live">Live head</span>
            <span className="spacer" />
            {head && <span className="footnote tertiary mono">#{head.seq}</span>}
          </div>
          {head ? (
            <>
              <div className="reg-head-hash mono" title={head.hash}>{short(head.hash, 12, 8)}</div>
              <div className="hstack" style={{ gap: 8 }}>
                <span className="footnote tertiary">Updated {fmtDate(head.ts)}</span>
                <span className="spacer" />
                <button className="btn btn-gray btn-sm reg-copy" onClick={() => copy(head.hash)} aria-label="Copy head hash">
                  <Icon name={copied ? "check" : "copy"} size={15} />{copied ? "Copied" : "Copy"}
                </button>
              </div>
            </>
          ) : (
            <>
              <div className="skeleton" style={{ height: 26, width: "86%" }} />
              <div className="skeleton" style={{ height: 14, width: "40%" }} />
            </>
          )}
        </div>
      </header>

      <div className="reg-stats stagger">
        <Stat icon="chain" label="Entries" value={data?.entries.length} />
        <Stat icon="person" label="Registered issuers" value={data?.issuers.length} />
        <Stat icon="seal" label="Signed messages" value={data ? signedCount : undefined} />
        <Stat icon="xmark" label="Revocations" value={data ? revokeCount : undefined} />
      </div>

      {/* ---------------------------------------------------------- Verify console */}
      <section className={`card reg-console${running ? " is-running" : ""}${done ? (bad.length ? " is-bad" : " is-ok") : ""}`} aria-label="Verify the chain">
        <div className="reg-console-top">
          <div style={{ minWidth: 0 }}>
            <div className="eyebrow">In-browser verification</div>
            <h2 className="title-2" style={{ marginTop: 6 }}>Don&apos;t trust us. <span className="grad-text">Check the maths.</span></h2>
            <p className="footnote secondary" style={{ margin: "6px 0 0", maxWidth: "58ch" }}>
              Recomputes every SHA-256 hash, link and Ed25519 signature on this device. Nothing is sent to a server.
            </p>
          </div>
          <div className="reg-actions">
            <button className="btn btn-filled btn-lg reg-run" onClick={run} disabled={running || !data}>
              {running ? <span className="spinner" style={{ borderColor: "rgba(255,255,255,0.35)", borderTopColor: "#fff" }} /> : <Icon name="shield" size={20} />}
              {running ? "Verifying…" : done ? "Verify Again" : "Verify Chain in Browser"}
            </button>
            <button className="btn btn-gray reg-dl" onClick={download} disabled={!data}><Icon name="doc" size={18} />Download JSON</button>
          </div>
        </div>

        <div className="reg-progress">
          <div className="reg-progress-head">
            <span className={`reg-status reg-status-${running ? "run" : done ? (bad.length ? "bad" : "ok") : "idle"}`}>
              <i aria-hidden />{status}
            </span>
            <span className="spacer" />
            <span className="footnote tertiary tabular">{checks.size} / {total || "…"} · {pct}%</span>
          </div>
          <div className="reg-strip" role="img" aria-label={`${checks.size} of ${total} entries checked${bad.length ? `, ${bad.length} failed` : ""}`}>
            {data
              ? entries.map((e) => {
                  const s = blockState(e.seq);
                  return <button key={e.seq} type="button" tabIndex={-1} className="reg-cell" data-state={s} title={`#${e.seq} ${e.type}`} onClick={() => jumpTo(e.seq)} aria-hidden />;
                })
              : Array.from({ length: 12 }, (_, i) => <span key={i} className="reg-cell skeleton" />)}
          </div>
        </div>

        <div className={`reg-tamper${tamper ? " on" : ""}`}>
          <div className="reg-tamper-icon"><Icon name="warning" size={18} /></div>
          <div style={{ minWidth: 0, flex: 1 }}>
            <div className="headline">Simulate tampering</div>
            <p className="footnote secondary" style={{ margin: "2px 0 0" }}>
              {tamper
                ? "Changes the election date in one stored entry, locally in your browser only, the way an attacker editing the database would."
                : "See what happens when someone edits a stored entry. Only your local copy changes."}
            </p>
            {tamper && tamperedSeq !== null && (
              <div className="reg-tamper-diff">
                <span className="mono tertiary">#{tamperedSeq}</span>
                <del>{TAMPER_FROM}</del>
                <Icon name="chevron" size={14} />
                <ins>{TAMPER_TO}</ins>
              </div>
            )}
          </div>
          <Switch checked={tamper} onChange={setTamper} label="Simulate tampering" />
        </div>

        {done && (
          <div className={`reg-result ${bad.length ? "bad" : "ok"}`} role="status">
            <div className="reg-result-icon">
              <span className="reg-burst" aria-hidden />
              <Icon name={bad.length ? "warning" : "seal"} size={26} stroke={2} />
            </div>
            <div className="reg-result-body">
              <div className="title-3">{bad.length ? "Chain broken" : "Chain intact"}</div>
              <p className="subhead secondary" style={{ margin: "4px 0 0" }}>
                {bad.length
                  ? `Tampering detected at entry #${bad[0].seq}: ${bad[0].problems.join(", ")}.`
                  : `All ${checks.size} entries verified: hashes, links, fingerprints${noSig ? "" : " and Ed25519 signatures"} match.`}
                {noSig && " This browser cannot check Ed25519 signatures; hashes and links were checked."}
              </p>
            </div>
            {bad.length > 0 && (
              <button className="btn btn-destructive btn-sm" onClick={() => jumpTo(bad[0].seq)}>Show entry #{bad[0].seq}<Icon name="chevron" size={14} /></button>
            )}
          </div>
        )}
      </section>

      {/* ---------------------------------------------------------- Chain */}
      <div className="reg-chain-head">
        <div>
          <div className="eyebrow">The chain</div>
          <h2 className="title-2" style={{ marginTop: 6 }}>Newest first, linked to genesis</h2>
        </div>
        <div className="reg-legend footnote tertiary">
          <span><i className="ok" />Verified</span>
          <span><i className="bad" />Broken</span>
          <span><i />Not yet checked</span>
        </div>
      </div>

      {loadError && (
        <div className="card reg-error">
          <Icon name="warning" size={28} />
          <div className="headline">Couldn&apos;t load the registry</div>
          <p className="footnote secondary" style={{ margin: 0 }}>Check your connection and reload the page.</p>
        </div>
      )}

      <ol className="reg-chain">
        {!data && !loadError && Array.from({ length: 4 }, (_, i) => (
          <li key={i} className="reg-block" data-state="idle" data-link="idle">
            <div className="reg-rail"><span className="reg-node skeleton" /></div>
            <div className="card reg-card">
              <div className="skeleton" style={{ width: "40%", height: 16 }} />
              <div className="skeleton" style={{ width: "75%", height: 14, marginTop: 12 }} />
              <div className="skeleton" style={{ width: "90%", height: 12, marginTop: 14 }} />
            </div>
          </li>
        ))}
        {entries.slice().reverse().map((e, idx) => {
          const c = checks.get(e.seq);
          const b = e.body as Record<string, string>;
          const s = blockState(e.seq);
          const link = e.seq > 0 ? linkState(e.seq) : "none";
          const isTampered = tamper && e.seq === tamperedSeq;
          return (
            <li key={e.seq} id={`reg-entry-${e.seq}`} className={`reg-block${isTampered ? " tampered" : ""}`} data-state={s} data-link={link} style={{ animationDelay: `${Math.min(idx, 8) * 45}ms` }}>
              <div className="reg-rail">
                <span className="reg-node" aria-label={c ? (c.ok ? "verified" : "failed") : undefined}>
                  {c ? <Icon name={c.ok ? "check" : "xmark"} size={16} stroke={2.6} /> : <Icon name={TYPE_ICON[e.type] ?? "cube"} size={15} />}
                </span>
                {link === "bad" && <span className="reg-break" title="Broken link"><Icon name="chain" size={12} /></span>}
              </div>
              <div className="card reg-card spotlight" onPointerMove={spotlight}>
                <div className="reg-card-head">
                  <span className="reg-seq mono">#{e.seq}</span>
                  <span className={`pill ${TYPE_PILL[e.type] ?? ""}`}>{e.type}</span>
                  <span className="subhead reg-actor"><strong>{e.actor === "registry" ? "Registry operator" : issuerName(e.actor)}</strong></span>
                  <span className="footnote tertiary">{fmtDate(e.ts)}</span>
                  {b.checkCode && <span className="pill mono reg-code">{b.checkCode}</span>}
                  {isTampered && <span className="pill pill-red">Edited locally</span>}
                </div>
                <div className="reg-summary">
                  {e.type === "message.sign" ? b.title : e.type === "issuer.register" ? `${b.name} registered with key ${b.keyId}` : e.type === "message.revoke" ? `Revoked: ${b.reason}` : e.type === "key.rotate" ? `Key ${b.oldKeyId} → ${b.newKeyId}` : e.type === "key.revoke" ? `Key ${b.keyId} revoked` : String(b.name ?? "")}
                </div>
                {e.type === "message.sign" && <div className="footnote secondary reg-text">{isTampered ? highlight(String(b.text), TAMPER_TO) : b.text}</div>}
                {c && !c.ok && (
                  <div className="reg-problems">
                    <Icon name="warning" size={14} />
                    {c.problems.join(" · ")}
                  </div>
                )}
                <div className="reg-hashes">
                  <div className="reg-hash"><span>hash</span><code title={e.hash}>{e.hash}</code></div>
                  <div className="reg-hash"><span>prev</span><code title={e.prevHash}>{e.prevHash}</code></div>
                </div>
              </div>
            </li>
          );
        })}
      </ol>
      {data && (
        <div className="reg-genesis footnote tertiary">
          <Icon name="cube" size={14} />Genesis · prev {short(GENESIS, 8, 4)}
        </div>
      )}
    </div>
  );
}

function Stat({ icon, label, value }: { icon: IconName; label: string; value: number | undefined }) {
  return (
    <div className="card reg-stat spotlight card-hover" onPointerMove={spotlight}>
      <div className="reg-stat-icon"><Icon name={icon} size={18} /></div>
      <div className="reg-stat-value tabular">{value === undefined ? <span className="skeleton" style={{ display: "inline-block", width: 48, height: 30 }} /> : <CountUp value={value} />}</div>
      <div className="reg-stat-label">{label}</div>
    </div>
  );
}
