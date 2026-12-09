"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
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
async function verifyAll(entries: RegistryEntry[], onProgress: (c: Check) => boolean, pace = 0) {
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
    if (!onProgress({ seq: e.seq, ok: problems.length === 0, problems, sig })) return;
    if (pace > 0) await new Promise((r) => setTimeout(r, pace));
    else if (i % 4 === 0) await new Promise((r) => setTimeout(r, 30));
  }
}

const TYPE_PILL: Record<string, string> = { "registry.genesis": "pill-indigo", "issuer.register": "pill-blue", "message.sign": "pill-green", "message.revoke": "pill-red", "key.rotate": "pill-orange", "key.revoke": "pill-red" };
const TYPE_ICON: Record<string, IconName> = { "registry.genesis": "cube", "issuer.register": "person", "message.sign": "seal", "message.revoke": "xmark", "key.rotate": "refresh", "key.revoke": "key" };

const FIRST = 5;
const TYPE_NAME: Record<string, string> = { "registry.genesis": "Registry start", "issuer.register": "Issuer added", "message.sign": "Signed message", "message.revoke": "Revoked", "key.rotate": "Key changed", "key.revoke": "Key revoked" };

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
  // Each check has a number. Switching tampering on or off ends the check that is running.
  const runId = useRef(0);
  const [done, setDone] = useState(false);
  const [showAll, setShowAll] = useState(false);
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
    const id = ++runId.current;
    setRunning(true);
    setDone(false);
    setChecks(new Map());
    const reduce = typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const pace = reduce ? 0 : Math.max(40, Math.min(140, Math.round(2200 / Math.max(1, entries.length))));
    await verifyAll(entries, (c) => {
      if (id !== runId.current) return false;
      setChecks((m) => new Map(m).set(c.seq, c));
      return true;
    }, pace);
    if (id !== runId.current) return;
    setRunning(false);
    setDone(true);
  }
  function switchTamper(on: boolean) {
    runId.current++;
    setTamper(on);
    setRunning(false);
    setChecks(new Map());
    setDone(false);
  }

  const bad = [...checks.values()].filter((c) => !c.ok);
  const noSig = [...checks.values()].some((c) => c.sig === null);
  const issuerName = (id: string) => data?.issuers.find((i) => i.id === id)?.shortName ?? id;
  const total = entries.length;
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

  /** Opens an entry, showing the full list first when it is folded away. */
  function jumpTo(seq: number) {
    setShowAll(true);
    setTimeout(() => {
      const el = document.getElementById(`reg-entry-${seq}`);
      const d = el?.querySelector("details");
      if (d) d.open = true;
      el?.scrollIntoView({ behavior: window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "center" });
    }, 60);
  }

  const status = running
    ? "Checking"
    : done
      ? bad.length ? "Broken" : "Intact"
      : tamper ? "Edited. Now verify" : "Not checked";

  // Newest first. Folded, the list still keeps any entry that was edited or failed its check.
  const newest = entries.slice().reverse();
  const visible = showAll ? newest : newest.filter((e, i) => i < FIRST || (tamper && e.seq === tamperedSeq) || checks.get(e.seq)?.ok === false);

  return (
    <div className="reg">
      <section className={`reg-console${running ? " is-running" : ""}${done ? (bad.length ? " is-bad" : " is-ok") : ""}`} aria-label="Verify the registry">
        <div className="tile reg-verify">
          <div>
            <h1 className="display reg-title">Every <span className="grad-text">signed</span> message</h1>
            <p className="callout secondary">Check on your device that nothing was changed.</p>
          </div>
          <div className="reg-actions">
            <button className="btn btn-filled btn-lg reg-run" onClick={run} disabled={running || !data}>
              {running ? <span className="spinner" /> : <Icon name="shield" size={20} />}
              {running ? "Verifying…" : done ? "Verify again" : "Verify"}
            </button>
            <button className="btn btn-gray reg-dl" onClick={download} disabled={!data}><Icon name="doc" size={18} />Download</button>
          </div>
          <div className="reg-progress">
            <div className="reg-progress-head">
              <span className={`reg-status reg-status-${running ? "run" : done ? (bad.length ? "bad" : "ok") : "idle"}`}>
                <i aria-hidden />{status}
              </span>
              <span className="spacer" />
              <span className="footnote tertiary tabular">{checks.size} / {total || "…"}</span>
            </div>
            <div className="reg-strip" role="img" aria-label={`${checks.size} of ${total} entries checked${bad.length ? `, ${bad.length} failed` : ""}`}>
              {data
                ? entries.map((e) => {
                    const s = blockState(e.seq);
                    // Mouse shortcut only; the entry list below does the same by keyboard.
                    return <span key={e.seq} className="reg-cell" data-state={s} title={`#${e.seq} ${e.type}`} onClick={() => jumpTo(e.seq)} />;
                  })
                : Array.from({ length: 12 }, (_, i) => <span key={i} className="reg-cell skeleton" />)}
            </div>
          </div>
        </div>

        <div className="reg-side">
          <div className="tile tile-lime reg-head" aria-live="polite">
            <span className="tile-label">Entries</span>
            {head ? (
              <>
                <div className="tile-num reg-head-seq">{total}</div>
                <div className="reg-head-foot">
                  <span className="reg-head-hash mono" title={head.hash}>{short(head.hash, 6, 4)}</span>
                  <span className="footnote">{fmtDate(head.ts)}</span>
                  <span className="spacer" />
                  <button className="btn btn-sm reg-copy" onClick={() => copy(head.hash)} aria-label={copied ? "Copied" : "Copy newest hash"} title="Copy newest hash">
                    <Icon name={copied ? "check" : "copy"} size={15} />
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
          <div className={`tile reg-tamper${tamper ? " on" : ""}`}>
            <div className="reg-tamper-top">
              <div className="reg-tamper-title">Simulate tampering</div>
              <Switch checked={tamper} onChange={switchTamper} label="Simulate tampering" />
            </div>
            <p className="footnote secondary">Only your copy changes.</p>
            {tamper && tamperedSeq !== null && (
              <div className="reg-tamper-diff">
                <span className="mono tertiary">#{tamperedSeq}</span>
                <del>{TAMPER_FROM}</del>
                <Icon name="chevron" size={14} />
                <ins>{TAMPER_TO}</ins>
              </div>
            )}
          </div>
        </div>

        {done && (
          <div className={`reg-result ${bad.length ? "bad" : "ok"}`} role="status">
            <div className="reg-result-icon">
              <span className="reg-burst" aria-hidden />
              <Icon name={bad.length ? "warning" : "seal"} size={26} stroke={2} />
            </div>
            <div className="reg-result-body">
              <div className="reg-result-title">{bad.length ? "Chain broken" : "Chain intact"}</div>
              <p className="subhead" style={{ margin: "6px 0 0" }}>
                {bad.length
                  ? `${tamper ? "Simulated. " : ""}Entry #${bad[0].seq}: ${bad[0].problems.join(", ")}.${bad.length > 1 ? ` ${bad.length} entries failed.` : ""}`
                  : `All ${checks.size} entries match.`}
                {noSig && " This browser cannot check signatures. Only hashes and links were checked."}
              </p>
            </div>
            {bad.length > 0 && (
              <button className="btn btn-destructive btn-sm" onClick={() => jumpTo(bad[0].seq)}>Show #{bad[0].seq}<Icon name="chevron" size={14} /></button>
            )}
          </div>
        )}
      </section>

      <div className="reg-stats stagger">
        <Stat icon="person" label="Issuers" value={data?.issuers.length} />
        <Stat icon="seal" label="Messages" value={data ? signedCount : undefined} />
        <Stat icon="xmark" label="Revoked" value={data ? revokeCount : undefined} />
      </div>

      <h2 className="reg-h2 reg-list-title">Newest</h2>

      {loadError && (
        <div className="tile reg-error">
          <Icon name="warning" size={28} />
          <div className="headline">Registry not loaded</div>
          <p className="footnote secondary" style={{ margin: 0 }}>Check your connection and reload.</p>
        </div>
      )}

      <ol className="reg-chain">
        {!data && !loadError && Array.from({ length: 4 }, (_, i) => (
          <li key={i} className="reg-block" data-state="idle" data-link="idle">
            <div className="tile reg-card"><div className="skeleton" style={{ width: "60%", height: 18, margin: 20 }} /></div>
          </li>
        ))}
        {visible.map((e, idx) => {
          const c = checks.get(e.seq);
          const b = e.body as Record<string, string>;
          const s = blockState(e.seq);
          const link = e.seq > 0 ? linkState(e.seq) : "none";
          const isTampered = tamper && e.seq === tamperedSeq;
          return (
            <li key={e.seq} id={`reg-entry-${e.seq}`} className={`reg-block${isTampered ? " tampered" : ""}`} data-state={s} data-link={link} style={{ animationDelay: `${Math.min(idx, 8) * 45}ms` }}>
              <details className="tile reg-card">
                <summary className="reg-row">
                  <span className="reg-seq">#{e.seq}</span>
                  <span className="reg-node" role="img" aria-label={`${TYPE_NAME[e.type] ?? e.type}${c ? (c.ok ? ", verified" : ", failed") : ""}`} title={TYPE_NAME[e.type] ?? e.type}>
                    {c ? <Icon name={c.ok ? "check" : "xmark"} size={16} stroke={2.6} /> : <Icon name={TYPE_ICON[e.type] ?? "cube"} size={15} />}
                  </span>
                  <span className="reg-summary">
                    {e.type === "message.sign" ? b.title : e.type === "issuer.register" ? b.name : e.type === "message.revoke" ? `Revoked: ${b.reason}` : e.type === "key.rotate" ? "Key changed" : e.type === "key.revoke" ? "Key revoked" : String(b.name ?? "")}
                  </span>
                  <span className="reg-meta">
                    <span className="reg-actor">{e.actor === "registry" ? "Registry" : issuerName(e.actor)}</span>
                    {b.checkCode && <span className="mono">{b.checkCode}</span>}
                    <span className="reg-date">{fmtDate(e.ts)}</span>
                  </span>
                  <Icon name="chevron" size={16} className="reg-chev" />
                  {(isTampered || (c && !c.ok)) && (
                    <span className="reg-flags">
                      {isTampered && <span className="pill pill-red">Edited locally</span>}
                      {c && !c.ok && <span className="reg-problems"><Icon name="warning" size={14} />{c.problems.join(" · ")}</span>}
                    </span>
                  )}
                </summary>
                <div className="reg-body">
                  <span className={`pill ${TYPE_PILL[e.type] ?? ""}`}>{e.type}</span>
                  {e.type === "message.revoke" && <p className="reg-text">{b.reason}</p>}
                  {e.type === "issuer.register" && <p className="reg-text">{b.name} registered with key {b.keyId}</p>}
                  {e.type === "key.rotate" && <p className="reg-text">Key {b.oldKeyId} → {b.newKeyId}</p>}
                  {e.type === "key.revoke" && <p className="reg-text">Key {b.keyId} revoked</p>}
                  {e.type === "message.sign" && <p className="reg-text">{isTampered ? highlight(String(b.text), TAMPER_TO) : b.text}</p>}
                  <div className="reg-hashes">
                    <div className="reg-hash"><span>hash</span><code>{e.hash}</code></div>
                    <div className="reg-hash"><span>prev</span><code>{e.prevHash}</code></div>
                  </div>
                </div>
              </details>
              {link === "bad" && <span className="reg-link" title="Broken link to the entry before" role="img" aria-label="Broken link to the entry before"><Icon name="xmark" size={13} stroke={2.2} /></span>}
            </li>
          );
        })}
      </ol>
      {total > FIRST && (
        <button className="btn btn-gray reg-more" onClick={() => setShowAll((v) => !v)} aria-expanded={showAll}>{showAll ? "Show fewer" : `Show all ${total}`}</button>
      )}
      {data && (
        <details className="tile reg-how">
          <summary>How it works<Icon name="chevron" size={16} className="reg-chev" /></summary>
          <p className="subhead secondary">Each entry holds the hash of the one before it, back to the first entry, so any edit to history is detectable. Verify recomputes every SHA-256 hash, link, message fingerprint and Ed25519 signature on this device. Nothing is sent to a server. The tampering test changes the election date in one entry, only in your browser.</p>
        </details>
      )}
    </div>
  );
}

function Stat({ icon, label, value }: { icon: IconName; label: string; value: number | undefined }) {
  return (
    <div className="tile reg-stat spotlight" onPointerMove={spotlight}>
      <div className="reg-stat-top"><span className="tile-label">{label}</span><Icon name={icon} size={18} /></div>
      <div className="reg-stat-value tabular">{value === undefined ? <span className="skeleton" style={{ display: "inline-block", width: 48, height: 30 }} /> : <CountUp value={value} />}</div>
    </div>
  );
}
