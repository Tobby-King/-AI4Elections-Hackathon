"use client";

import { useEffect, useRef, useState } from "react";
import { Icon, TabbatMark, type IconName } from "@/components/Icon";
import { Segmented, api, spotlight, scrollStyle } from "@/components/ui";
import { LANG_NAMES, LANGS, type Lang } from "@/lib/types";

type Mode = "sms" | "ussd";
const SHORTCODE = "*347*82#";

/** Reads the verdict emoji Tabbat puts at the start of a reply, for colour only. */
function tone(text: string): "ok" | "bad" | "warn" | "info" | "wait" | "none" {
  const t = text.trimStart();
  if (t.startsWith("✅")) return "ok";
  if (t.startsWith("❌") || t.startsWith("⛔") || t.startsWith("Error")) return "bad";
  if (t.startsWith("⚠")) return "warn";
  if (t.startsWith("🔎")) return "info";
  if (t.startsWith("⏳")) return "wait";
  return "none";
}

function useLagosClock() {
  const [now, setNow] = useState("");
  useEffect(() => {
    const f = () => setNow(new Date().toLocaleTimeString("en-NG", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "Africa/Lagos" }));
    f();
    const t = setInterval(f, 15000);
    return () => clearInterval(t);
  }, []);
  return now;
}

const KEYS: [string, string][] = [["1", ""], ["2", "ABC"], ["3", "DEF"], ["4", "GHI"], ["5", "JKL"], ["6", "MNO"], ["7", "PQRS"], ["8", "TUV"], ["9", "WXYZ"], ["*", ""], ["0", "+"], ["#", ""]];

export function PhoneClient({ codes }: { codes: { code: string; title: string }[] }) {
  const [mode, setMode] = useState<Mode>("sms");
  const [lang, setLang] = useState<Lang>("ha");
  const [sms, setSms] = useState<{ me: boolean; text: string }[]>([]);
  const [input, setInput] = useState("");
  const [ussdPath, setUssdPath] = useState<string[] | null>(null);
  const [ussdScreen, setUssdScreen] = useState("");
  const [busy, setBusy] = useState(false);
  const [allCodes, setAllCodes] = useState(false);
  const [flash, setFlash] = useState<string | null>(null);
  const screenRef = useRef<HTMLDivElement>(null);
  const flashT = useRef<ReturnType<typeof setTimeout>>(undefined);
  const clock = useLagosClock();
  // Set at once, so a second click cannot send again. A new session number drops late replies.
  const sending = useRef(false);
  const session = useRef(0);

  useEffect(() => {
    screenRef.current?.scrollTo({ top: screenRef.current.scrollHeight, behavior: scrollStyle() });
  }, [sms, ussdScreen, busy]);

  function press(k: string) {
    setFlash(k);
    clearTimeout(flashT.current);
    flashT.current = setTimeout(() => setFlash(null), 180);
  }

  async function sendSms(text: string) {
    const t = text.trim();
    if (!t || sending.current) return;
    sending.current = true;
    setSms((x) => [...x, { me: true, text: t }]);
    setInput("");
    setBusy(true);
    try {
      const r = await api<{ reply: string }>("/api/sms", { json: { text: t, lang } });
      setSms((x) => [...x, { me: false, text: r.reply }]);
    } catch (e) {
      setSms((x) => [...x, { me: false, text: `Error: ${(e as Error).message}` }]);
      setInput((now) => (now.trim() ? now : t));
    } finally {
      sending.current = false;
      setBusy(false);
    }
  }

  async function ussd(path: string[]) {
    const id = ++session.current;
    setBusy(true);
    try {
      const res = await fetch("/api/ussd", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ text: path.join("*") }) });
      const body = await res.text();
      if (id !== session.current) return;
      setUssdScreen(body.slice(4));
      setUssdPath(body.startsWith("END") ? null : path);
    } catch {
      if (id !== session.current) return;
      setUssdScreen("No connection. Please try again.");
      setUssdPath(null);
    } finally {
      if (id === session.current) {
        setBusy(false);
        setInput("");
      }
    }
  }

  function startUssd(l: Lang = lang) {
    const langIdx = String(LANGS.indexOf(l) + 1);
    // Choosing a language first mirrors how a returning user would navigate.
    ussd(l === "en" ? [] : ["3", langIdx]);
  }

  function key(k: string) {
    press(k);
    setInput((x) => x + k);
  }

  function submit() {
    press("call");
    if (mode === "sms") return sendSms(input);
    if (busy) return;
    if (ussdPath === null) {
      if (input.replace(/\s/g, "") === SHORTCODE || input === "") startUssd();
      else {
        setUssdScreen(`This number is not set up here.\nDial ${SHORTCODE}`);
        setInput("");
      }
      return;
    }
    ussd([...ussdPath, input.trim()]);
  }

  /** Ends the USSD session. A reply still on its way is ignored. */
  function hangUp() {
    session.current++;
    if (mode === "ussd") setBusy(false);
    setUssdPath(null);
    setUssdScreen("");
    setInput("");
  }

  function changeLang(l: Lang) {
    setLang(l);
    if (mode !== "ussd") return;
    // A session in one language starts again from the menu in the new one.
    const open = ussdPath !== null || busy;
    hangUp();
    if (open) startUssd(l);
  }

  function endCall() {
    press("end");
    if (mode === "ussd") return hangUp();
    setUssdPath(null);
    setUssdScreen("");
    setInput("");
  }

  const ussdLines = ussdScreen.split("\n");
  const ussdTitle = ussdLines[0] ?? "";
  const ussdRest = ussdLines.slice(1);

  const shownCodes = allCodes ? codes : codes.slice(0, 5);
  const steps: { icon: IconName; title: string; body: string }[] = [
    { icon: "bubble", title: "SMS", body: "Send the code or the full message to the short number. Replies fit in three SMS. Send STATUS and a ticket for updates." },
    { icon: "phone", title: `USSD ${SHORTCODE}`, body: "Menus in five languages. Option 1 checks a code, 2 checks a ticket, 3 changes language." },
    { icon: "lock", title: "Privacy", body: "Tabbat does not save the number you text from. The prototype runs on the Africa’s Talking sandbox format." },
  ];

  return (
    <>
      <div className="bento ph-bento">
        <section aria-label="Phone simulator" className="tile ph-stage dot-grid">
          <div className="ph-controls">
            <Segmented label="Channel" value={mode} onChange={(m) => { if (m !== mode) hangUp(); setMode(m); }} options={[{ value: "sms", label: "SMS" }, { value: "ussd", label: "USSD" }]} />
            <Segmented label="Language" value={lang} onChange={changeLang} options={LANGS.map((l) => ({ value: l, label: LANG_NAMES[l] }))} />
          </div>

          <div className="ph-device" data-mode={mode}>
            <div className="ph-top" aria-hidden>
              <span className="ph-speaker" />
              <span className="ph-cam" />
            </div>

            <div className="ph-bezel">
              <div className="ph-screen" ref={screenRef} role="region" aria-live="polite" aria-label="Phone screen">
                <div className="ph-status" aria-hidden>
                  <span className="ph-bars"><i /><i /><i /><i /></span>
                  <span>MTN-sim</span>
                  <span className="ph-status-mid">{mode === "sms" ? "Messages" : "USSD"}</span>
                  <span className="tabular">{clock}</span>
                  <span className="ph-batt"><i /></span>
                </div>

                {mode === "sms" ? (
                  <div className="ph-thread">
                    <div className="ph-contact">
                      <span className="ph-contact-av"><TabbatMark size={14} color="#0b0f00" accent="#0b0f00" /></span>
                      <span><b>Tabbat</b><small>32082 · {LANG_NAMES[lang]}</small></span>
                    </div>
                    {sms.length === 0 ? (
                      <div className="ph-hint">
                        <span className="sr-only">To: 32082 (Tabbat). </span>
                        Send a code, like <b className="mono">{codes[0]?.code ?? "TB-XXXX"}</b>
                      </div>
                    ) : (
                      sms.map((m, i) => (
                        <div key={i} className={`ph-msg ${m.me ? "me" : "them"}`} data-tone={m.me ? undefined : tone(m.text)}>
                          {!m.me && <span className="sr-only">Tabbat: </span>}
                          {m.text}
                        </div>
                      ))
                    )}
                    {busy && <div className="ph-msg them ph-typing" role="img" aria-label="Tabbat is replying"><i /><i /><i /></div>}
                  </div>
                ) : (
                  <div className="ph-ussd">
                    {busy ? (
                      <div className="ph-ussd-run"><span className="ph-spin" />Running…</div>
                    ) : ussdScreen ? (
                      <div className="ph-ussd-box" key={ussdScreen}>
                        <div className="ph-ussd-title">{ussdTitle}</div>
                        {ussdRest.map((line, i) => {
                          const m = /^(\d+)\.\s*(.*)$/.exec(line.trim());
                          if (m && ussdPath !== null) {
                            return (
                              <button key={i} type="button" className="ph-ussd-opt" onClick={() => { press(m[1]); ussd([...ussdPath, m[1]]); }}>
                                <span>{m[1]}</span>{m[2]}
                              </button>
                            );
                          }
                          return line.trim() ? <div key={i} className="ph-ussd-line">{line}</div> : null;
                        })}
                        {ussdPath === null && <div className="ph-ussd-end">Session ended</div>}
                      </div>
                    ) : (
                      <div className="ph-dial">
                        <Icon name="phone" size={22} />
                        <span>Press the green key</span>
                      </div>
                    )}
                  </div>
                )}
              </div>

              <div className="ph-compose">
                <label htmlFor="phone-input" className="sr-only">{mode === "sms" ? "SMS text" : "USSD input"}</label>
                <input
                  id="phone-input"
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={(e) => { if (e.key === "Enter") submit(); }}
                  placeholder={mode === "sms" ? "Type SMS…" : ussdPath === null ? SHORTCODE : "Reply…"}
                  autoComplete="off"
                />
                <span className="ph-count tabular" aria-hidden>{mode === "sms" ? `${input.length}/160` : ussdPath ? "REPLY" : "DIAL"}</span>
              </div>
            </div>

            <div className="ph-brand" aria-hidden>TABBAT</div>

            <div className="ph-soft">
              <button className={`ph-key ph-call${flash === "call" ? " is-flash" : ""}`} onClick={submit} aria-label={mode === "sms" ? "Send" : "Call or send"}><Icon name={mode === "sms" ? "arrowUp" : "phone"} size={19} stroke={2.2} /></button>
              <button className={`ph-key ph-del${flash === "del" ? " is-flash" : ""}`} onClick={() => { press("del"); setInput((x) => x.slice(0, -1)); }} aria-label="Delete">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M9 5h10.5A1.5 1.5 0 0121 6.5v11a1.5 1.5 0 01-1.5 1.5H9l-6-7z M12.5 9.5l5 5 M17.5 9.5l-5 5" /></svg>
              </button>
              <button className={`ph-key ph-end${flash === "end" ? " is-flash" : ""}`} onClick={endCall} aria-label="End"><Icon name="xmark" size={19} stroke={2.2} /></button>
            </div>

            <div className="ph-keys">
              {KEYS.map(([k, s]) => (
                <button key={k} className={`ph-key${flash === k ? " is-flash" : ""}`} onClick={() => key(k)}>
                  <span className="ph-digit">{k}</span>
                  {s && <small aria-hidden>{s}</small>}
                </button>
              ))}
            </div>
          </div>
        </section>

        <aside className="ph-side">
          <header className="tile ph-hero dot-grid">
            <span className="pill pill-green ph-pill">Sandbox · Simulated</span>
            <h1 className="display ph-h1">Check from <span className="grad-text">any phone</span></h1>
          </header>

          <div className="tile tile-lime ph-dialtile">
            <div className="tile-label">Dial</div>
            <div className="tile-num ph-dialnum">{SHORTCODE}</div>
          </div>

          <div className="tile ph-codetile">
            <div className="tile-label">{mode === "sms" ? "Send a code" : "Type a code"}</div>
            <div className="ph-codes stagger">
              {shownCodes.map((c) => (
                <button key={c.code} className="ph-code spotlight" onPointerMove={spotlight} onClick={() => (mode === "sms" ? sendSms(c.code) : setInput(c.code.replace("-", "")))}>
                  <span className="ph-code-tag mono">{c.code}</span>
                  <span className="ph-code-title">{c.title}</span>
                  <span className="ph-code-go" aria-hidden><Icon name={mode === "sms" ? "arrowUp" : "chevron"} size={15} stroke={2.2} /></span>
                </button>
              ))}
              <button className="ph-code spotlight is-unknown" onPointerMove={spotlight} onClick={() => (mode === "sms" ? sendSms("TB-ZZZZ") : setInput("TBZZZZ"))}>
                <span className="ph-code-tag mono">TB-ZZZZ</span>
                <span className="ph-code-title">Unknown code</span>
                <span className="ph-code-go" aria-hidden><Icon name={mode === "sms" ? "arrowUp" : "chevron"} size={15} stroke={2.2} /></span>
              </button>
            </div>
            {codes.length > 5 && <button type="button" className="ph-more" aria-expanded={allCodes} onClick={() => setAllCodes((x) => !x)}>{allCodes ? "Less" : "Show all"}</button>}
          </div>

          <details className="tile ph-how">
            <summary>How it works <Icon name="chevron" size={15} /></summary>
            <dl className="ph-steps">
              {steps.map((s) => (
                <div key={s.title}>
                  <dt><Icon name={s.icon} size={17} stroke={2} />{s.title}</dt>
                  <dd>{s.body}</dd>
                </div>
              ))}
            </dl>
            <p className="section-foot">Every signed broadcast ends with a check code. A forged code never matches the registry.</p>
          </details>
        </aside>
      </div>
    </>
  );
}
