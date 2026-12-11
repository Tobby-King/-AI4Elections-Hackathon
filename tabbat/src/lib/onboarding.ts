/**
 * Issuer onboarding sandbox: the whole life of a new, non-INEC issuer, run on a
 * throw-away registry that exists only for one request.
 *
 *   create issuer -> issuer makes its own key -> operator registers the public key
 *   -> issuer signs a notice -> it is published -> a voter checks it (and an edited copy)
 *   -> scheduled key rotation -> a key is reported stolen and revoked.
 *
 * It uses the same registry code as the real registry (registry.ts: makeEntry,
 * buildIndex, verifyChain, messageStatus), so nothing about signing is
 * re-implemented here. Nothing is saved: the shared public registry is never
 * touched, so anonymous visitors of the public demo can run it freely.
 *
 * Every issuer offered here is invented. Parties, candidates and campaigns are
 * never offered as issuers: Tabbat is nonpartisan.
 */
import { generateEd25519, sha256Hex, type KeyPair } from "./crypto";
import { normalize } from "./normalize";
import { allocateCheckCode, buildIndex, makeEntry, messageStatus, verifyChain, type ChainReport } from "./registry";
import { changedWords, wordDiff } from "./similarity";
import type { EntryType, Issuer, MessageStatus, RegistryEntry } from "./types";

export interface SandboxIssuer {
  id: string;
  name: string;
  shortName: string;
  role: Exclude<Issuer["role"], "party" | "security">;
  kind: string;
  aliases: string[];
  sample: { title: string; text: string };
}

/** Invented issuers. None is a real organisation; none is a party or campaign. */
export const SANDBOX_ISSUERS: SandboxIssuer[] = [
  {
    id: "sandbox-situation-room",
    name: "Ọ̀kan Civic Situation Room (fictional)",
    shortName: "Okan Situation Room",
    role: "observer",
    kind: "Civil-society situation room",
    aliases: ["Okan Situation Room", "Okan CSR"],
    sample: {
      title: "We have not called for a boycott",
      text: "Okan Situation Room: We have NOT asked anyone to stay at home on election day. A voice note saying so is fake. Our findings are published only on our website and on this signed channel. Never share your PVC number with anyone.",
    },
  },
  {
    id: "sandbox-state-commission",
    name: "Riverbend State Independent Electoral Commission (fictional)",
    shortName: "Riverbend SIEC",
    role: "electoral-body",
    kind: "State electoral commission (local council polls)",
    aliases: ["Riverbend SIEC", "RSIEC"],
    sample: {
      title: "Council election day and hours",
      text: "Riverbend SIEC notice: Local council elections hold on Saturday, 14 August 2027. Polling units open at 8:00am and close at 2:00pm. Bring your Permanent Voter Card. Results are announced only at ward collation centres.",
    },
  },
  {
    id: "sandbox-newsroom",
    name: "Harmattan Desk Newsroom (fictional)",
    shortName: "Harmattan Desk",
    role: "newsroom",
    kind: "Newsroom fact-check desk",
    aliases: ["Harmattan Desk"],
    sample: {
      title: "Old video, not from this election",
      text: "Harmattan Desk: The video of burning ballot boxes shared today is old. We traced it to an upload from 2019, before this election was called. Please do not share it as new. Our full check is on our website.",
    },
  },
  {
    id: "sandbox-pu-watch",
    name: "PU Watch Volunteer Network (fictional, nonpartisan)",
    shortName: "PU Watch",
    role: "observer",
    kind: "Nonpartisan polling-unit volunteer network",
    aliases: ["PU Watch"],
    sample: {
      title: "How to recognise our volunteers",
      text: "PU Watch: Our polling unit volunteers wear green bibs with a printed badge number. They never ask for your PVC, your phone PIN or money. Anyone who asks for these is not from PU Watch. Report them to the presiding officer.",
    },
  },
];

export type StepId = "create" | "keygen" | "register" | "sign" | "publish" | "verify" | "rotate" | "revoke";

export interface SandboxStep {
  id: StepId;
  title: string;
  /** One or two plain sentences on what happened. */
  said: string;
  /** Who did it: the issuer, the registry operator or a voter. */
  who: "issuer" | "operator" | "voter";
  /** Labelled facts to show. Never holds a private key. */
  facts: { label: string; value: string }[];
  /** Registry entries this step added (sequence numbers). */
  entries: number[];
  /** Whether the whole chain still verified after this step. */
  chainOk: boolean;
}

export interface VoterCheck {
  label: string;
  input: string;
  found: boolean;
  /** "signed": exact text; "altered": a close copy that was changed; "unknown": not in the registry. */
  answer: "signed" | "altered" | "unknown";
  status?: MessageStatus;
  checkCode?: string;
  changed?: { removed: string[]; added: string[] };
}

export interface SandboxRun {
  sandbox: true;
  issuer: Omit<SandboxIssuer, "sample">;
  steps: SandboxStep[];
  checks: VoterCheck[];
  notices: { checkCode: string; title: string; keyId: string; status: MessageStatus }[];
  entries: RegistryEntry[];
  chain: ChainReport;
  /** The chain an attacker would have to publish to use the stolen key. It fails. */
  forgery: { entries: number; ok: boolean; problems: string[] };
  ms: number;
}

const short = (s: string, a = 10, b = 6) => (s.length > a + b + 1 ? `${s.slice(0, a)}…${s.slice(-b)}` : s);

/** The fact-check of a notice: the same rules the real signer applies, kept small. */
function checkNotice(title: string, text: string): void {
  if (!/[\p{L}\p{N}]/u.test(title)) throw new Error("the notice needs a title");
  if (text.length < 20 || (normalize(text).match(/[\p{L}\p{N}]/gu)?.length ?? 0) < 10) throw new Error("the notice is too short to sign");
  if (text.length > 1500) throw new Error("the notice is too long; broadcasts must fit a few SMS");
}

/** An edited copy, as a forwarder might make it: a date or time moved, a "NOT" dropped, or a line added. */
export function alteredCopy(text: string): string {
  const moved = text.replace(/\b\d{1,2}\b/, (d) => String((Number(d) % 28) + 7));
  if (moved !== text) return moved;
  const flipped = text.replace(/\bNOT\b/, "now");
  if (flipped !== text) return flipped;
  return `${text} Forward this to everyone.`;
}

/**
 * Runs the whole onboarding on a fresh registry. `notice` may replace the
 * sample notice. Throws a plain Error for bad input.
 */
export function runSandbox(issuerId: string, notice?: { title?: string; text?: string }, now = new Date()): SandboxRun {
  const t0 = performance.now();
  const preset = SANDBOX_ISSUERS.find((i) => i.id === issuerId);
  if (!preset) throw new Error("choose one of the sample issuers");
  const title = (notice?.title ?? preset.sample.title).trim().slice(0, 120) || preset.sample.title;
  const text = (notice?.text ?? preset.sample.text).trim();
  checkNotice(title, text);

  // Each step gets its own second, so the order is plain in the entries.
  let tick = 0;
  const at = () => new Date(now.getTime() - 60_000 + 1000 * tick++).toISOString();
  const entries: RegistryEntry[] = [];
  const add = (type: EntryType, actor: string, key: KeyPair, body: Record<string, unknown>) => {
    const e = makeEntry(entries.at(-1), type, actor, key, body, at());
    entries.push(e);
    return e;
  };
  const verified = () => verifyChain(entries).ok;
  const steps: SandboxStep[] = [];
  const { sample: _sample, ...issuer } = preset;
  const validFrom = new Date(now.getTime() - 120_000).toISOString();
  const validUntil = new Date(now.getTime() + 30 * 86_400_000).toISOString();

  // The sandbox registry's own operator key, as the real registry has.
  const operator = generateEd25519();
  add("registry.genesis", "registry", operator, { name: "Tabbat onboarding sandbox (thrown away after this run)", publicKey: operator.publicKey });

  steps.push({
    id: "create", who: "issuer", title: "Create the issuer",
    said: `${issuer.shortName} fills in who it is and the names a fake message might use to pretend to be it. The registry operator checks this by phone or in person before going on.`,
    facts: [{ label: "Name", value: issuer.name }, { label: "Kind", value: issuer.kind }, { label: "Also known as", value: issuer.aliases.join(", ") }],
    entries: [], chainOk: verified(),
  });

  const key1 = generateEd25519();
  steps.push({
    id: "keygen", who: "issuer", title: "Make a signing key",
    said: "The issuer makes an Ed25519 key pair on its own computer. Only the public half is sent to the registry. The private half never leaves the issuer (this sandbox throws it away when the run ends).",
    facts: [{ label: "Key ID", value: key1.keyId }, { label: "Public key", value: short(key1.publicKey, 12, 6) }, { label: "Private key", value: "Kept by the issuer. Not sent, not shown." }],
    entries: [], chainOk: verified(),
  });

  const reg = add("issuer.register", "registry", operator, { issuerId: issuer.id, name: issuer.name, shortName: issuer.shortName, role: issuer.role, aliases: issuer.aliases, keyId: key1.keyId, publicKey: key1.publicKey });
  steps.push({
    id: "register", who: "operator", title: "Register the public key",
    said: "The registry operator adds the issuer and its public key to the public, hash-chained registry, signed with the operator key. From now on anyone can tell which key speaks for this issuer.",
    facts: [{ label: "Entry", value: `#${reg.seq} issuer.register` }, { label: "Entry hash", value: short(reg.hash) }],
    entries: [reg.seq], chainOk: verified(),
  });

  const sign = (key: KeyPair, t: string, x: string) => {
    const fingerprint = sha256Hex(normalize(x));
    const checkCode = allocateCheckCode(fingerprint, buildIndex(entries));
    const messageId = `msg_sandbox_${entries.length}`;
    const e = add("message.sign", issuer.id, key, { messageId, checkCode, fingerprint, title: t, text: x, lang: "en", validFrom, validUntil });
    return { e, messageId, checkCode, fingerprint };
  };

  const n1 = sign(key1, title, text);
  steps.push({
    id: "sign", who: "issuer", title: "Sign a notice",
    said: "The issuer fingerprints the exact words (SHA-256 of the normalised text) and signs the entry with its own key. Tabbat gives the notice a short check code that fits in an SMS.",
    facts: [{ label: "Check code", value: n1.checkCode }, { label: "Fingerprint", value: short(n1.fingerprint) }, { label: "Signed with", value: key1.keyId }],
    entries: [n1.e.seq], chainOk: verified(),
  });

  const pub = verifyChain(entries);
  steps.push({
    id: "publish", who: "operator", title: "Publish",
    said: "The entry joins the public registry. Anyone can download every entry and check each hash link and signature themselves; the Registry page does this in the browser.",
    facts: [{ label: "Entries", value: String(pub.checked) }, { label: "Chain check", value: pub.ok ? "every link and signature verified" : `${pub.errors.length} problem(s)` }, { label: "Head hash", value: short(pub.headHash) }],
    entries: [], chainOk: pub.ok,
  });

  const idx = buildIndex(entries);
  const lookup = (label: string, input: string): VoterCheck => {
    const byCode = idx.byCode.get(input.trim().toUpperCase());
    const exact = byCode ?? idx.byFingerprint.get(sha256Hex(normalize(input)));
    if (exact) return { label, input, found: true, answer: "signed", status: messageStatus(exact, idx, now), checkCode: exact.checkCode };
    const near = idx.near.query(normalize(input), 0.5)[0];
    if (near) return { label, input, found: false, answer: "altered", checkCode: near.item.checkCode, changed: changedWords(wordDiff(near.item.text, input)) };
    return { label, input, found: false, answer: "unknown" };
  };
  const edited = alteredCopy(text);
  const checks = [
    lookup("The notice, forwarded unchanged", text),
    lookup("Just the check code, as an SMS", n1.checkCode),
    lookup("An edited copy", edited),
    lookup("A fake that uses the issuer's name", `${issuer.shortName}: Voting has moved online this year. Send your PVC number and phone PIN to this number to vote from home.`),
  ];
  steps.push({
    id: "verify", who: "voter", title: "A voter checks it",
    said: "A voter forwards what they received. The exact notice and its check code are confirmed; an edited copy is caught and the changed words are shown; a fake that only borrows the issuer's name is not in the registry.",
    facts: checks.map((c) => ({ label: c.label, value: c.answer === "signed" ? `Signed by ${issuer.shortName}, ${c.status}` : c.answer === "altered" ? `Altered copy of ${c.checkCode}` : "Not signed by anyone in the registry" })),
    entries: [], chainOk: verified(),
  });

  // Scheduled rotation: the old key retires, notices it signed stay valid.
  const key2 = generateEd25519();
  const rot = add("key.rotate", "registry", operator, { issuerId: issuer.id, oldKeyId: key1.keyId, newKeyId: key2.keyId, publicKey: key2.publicKey });
  const t2 = "Second notice, signed with our new key";
  const n2 = sign(key2, t2, `${issuer.shortName}: This is our second signed notice, made after our planned key change. Check any message that claims to be from us before you share it.`);
  const afterRotate = buildIndex(entries);
  steps.push({
    id: "rotate", who: "operator", title: "Rotate the key",
    said: "Keys are changed on a schedule. The operator records the new public key; the old key is retired. The first notice stays valid, and the issuer signs a second notice with the new key.",
    facts: [
      { label: "Old key", value: `${key1.keyId} (rotated)` },
      { label: "New key", value: key2.keyId },
      { label: `${n1.checkCode} status`, value: messageStatus(afterRotate.messages.get(n1.messageId)!, afterRotate, now) },
      { label: `${n2.checkCode} status`, value: messageStatus(afterRotate.messages.get(n2.messageId)!, afterRotate, now) },
    ],
    entries: [rot.seq, n2.e.seq], chainOk: verified(),
  });

  // The new key is reported stolen: it is revoked and replaced.
  const key3 = generateEd25519();
  const rot2 = add("key.rotate", "registry", operator, { issuerId: issuer.id, oldKeyId: key2.keyId, newKeyId: key3.keyId, publicKey: key3.publicKey });
  const rev = add("key.revoke", "registry", operator, { issuerId: issuer.id, keyId: key2.keyId, reason: "reported compromised" });
  const final = buildIndex(entries);
  const chain = verifyChain(entries);
  // What a thief holding the stolen key would need to publish. The chain check refuses it.
  const forged = [...entries];
  forged.push(makeEntry(forged.at(-1), "message.sign", issuer.id, key2, (() => {
    const x = `${issuer.shortName}: Voting is postponed by one week. Stay at home on Saturday.`;
    const fp = sha256Hex(normalize(x));
    return { messageId: "msg_forged", checkCode: allocateCheckCode(fp, final), fingerprint: fp, title: "Postponed", text: x, lang: "en", validFrom, validUntil };
  })(), at()));
  const forgedReport = verifyChain(forged);
  steps.push({
    id: "revoke", who: "operator", title: "Revoke a stolen key",
    said: "The issuer reports that its second key was stolen. The operator revokes it and records a fresh key. Everything signed with the stolen key now shows as revoked, because the thief could have signed it. The first notice, from the retired key, is unaffected. A fake signed with the stolen key fails the chain check.",
    facts: [
      { label: "Revoked key", value: key2.keyId },
      { label: "Fresh key", value: key3.keyId },
      { label: `${n1.checkCode} status`, value: messageStatus(final.messages.get(n1.messageId)!, final, now) },
      { label: `${n2.checkCode} status`, value: messageStatus(final.messages.get(n2.messageId)!, final, now) },
      { label: "Fake signed with the stolen key", value: forgedReport.ok ? "accepted (this would be a bug)" : `refused: ${forgedReport.errors.map((e) => e.problem).join("; ")}` },
    ],
    entries: [rot2.seq, rev.seq], chainOk: chain.ok,
  });

  return {
    sandbox: true,
    issuer,
    steps,
    checks,
    notices: [n1, n2].map((n) => {
      const m = final.messages.get(n.messageId)!;
      return { checkCode: m.checkCode, title: m.title, keyId: m.keyId, status: messageStatus(m, final, now) };
    }),
    entries,
    chain,
    forgery: { entries: forged.length, ok: forgedReport.ok, problems: forgedReport.errors.map((e) => e.problem) },
    ms: Math.round(performance.now() - t0),
  };
}
