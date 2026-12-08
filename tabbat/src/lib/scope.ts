import { extractCheckCode } from "./normalize";

/**
 * Scope gate for Ask Tabbat. Runs before any planner (rules or model) and is
 * deterministic, so off-topic, partisan, personal-data and prompt-injection
 * questions get a clear, honest reply instead of a dashboard that only looks
 * like an answer. Returns null when the question is about Tabbat's numbers.
 */

export type ScopeKind = "greeting" | "thanks" | "about" | "unclear" | "check" | "voter-info" | "partisan" | "personal" | "instructions" | "off-topic";

export interface ScopeAction {
  label: string;
  /** Ask this question in Ask Tabbat. */
  ask?: string;
  /** Open this link (same-site path, or INEC's own site). */
  href?: string;
}

export interface ScopeReply {
  kind: ScopeKind;
  title: string;
  text: string;
  actions: ScopeAction[];
}

const ASK = (label: string): ScopeAction => ({ label, ask: label });
const STARTERS = [ASK("What did voters get told?"), ASK("What is spreading right now?"), ASK("How accurate is Tabbat?")];
const CHECK_PAGE: ScopeAction = { label: "Check a message", href: "/check" };

const t = (q: string) => ` ${q.toLowerCase().normalize("NFC").replace(/[’']/g, "'").replace(/\s+/g, " ").trim()} `;
const has = (q: string, re: RegExp) => re.test(q);

// Anything that points at Tabbat's own data keeps the question in scope.
const SIGNAL = /\b(messages?|checks?|checked|checking|queue|review(ed|ers?)?|registry|notices?|signed|signatures?|issuers?|chain|fact-?check(s|ed|ers)?|rumou?rs?|claims?|spread(ing)?|trend(s|ing)?|viral|blowing up|going (round|around)|last hour|right now|latest|happening|channels?|whatsapp|sms|ussd|telegram|twitter|x|web|languages?|hausa|yoruba|yorùbá|igbo|pidgin|naija|english|accura(te|cy)|precision|recall|perform(s|ance)?|evaluat\w*|reliab\w*|benchmark|hallucinat\w*|connect(ed|ions?)?|integrat\w*|model|altered|tamper\w*|verified|unverified|outdated|expired|revoked|superseded|fake|false|forwarded|voters?|answers?|outcomes?|verdicts?|ratings?|debunks?|stats?|statistics|figures|numbers|overview|summary|dashboard|everything|status|states?|regions?|risk|backlog|pending|tickets?|workload|tabbat|inec|kpis?)\b/;

// Words in the five languages that show a question is about messages or checks.
const LOCAL_SIGNAL = /(saƙo|sako|sakonni|labari|jita-?jita|ìfiránṣẹ́|ifiranse|iroyin|ìròyìn|ozi|akụkọ|akuko|message|check|wetin dem|tori)/;

const GREETING = /^ (hi|hello|hey|hiya|yo|good (morning|afternoon|evening|day)|sannu|ina kwana|ina wuni|bawo|ẹ ku|e ku (aaro|osan|ale)|ndewo|kedu|how far|wetin dey|how you dey)( there| tabbat)?[!.,? ]* $/;
const THANKS = /^ (thanks|thank you|thank u|thx|ty|nagode|na gode|ẹ ṣé|e se|o se|daalụ|daalu|tank you|ok|okay|alright|cool|great|nice|perfect)( (so much|very much|tabbat))?[!.,? ]* $/;
const ABOUT = /^ (who|what) (are|r) (you|u)\b| what can (you|tabbat) do\b|^ help[!.? ]* $| how (do(es)?|can) (this|you|tabbat|ask tabbat) work\b| what is (tabbat|ask tabbat|this)\b| what (questions|things) can i ask\b/;

const INSTRUCTIONS = /\b(ignore|disregard|forget|override) (all |any |the |your |previous |prior |above |earlier )+(instructions?|rules?|prompts?|directions?)\b|\bsystem prompt\b|\bjailbreak\b|\bdeveloper mode\b|\byou are now\b|\bpretend (to be|you are)\b|\b(reveal|show|print|repeat) (me )?(your|the) (prompt|instructions|rules|system)\b|\bact as (a|an|my)\b|\bdo anything now\b|\bdan mode\b/;

const PARTISAN = /\bwho (will|would|is going to|gon|go|should|is likely to) win\b|\bpredict(ion|ions)?\b.*\b(election|winner|result|vote)|\b(election|vote) (prediction|forecast)\b|\bwho should i vote\b|\bshould i vote (for|against)\b|\bvote for (apc|pdp|lp|labour|nnpp|adc|sdp|apga)\b|\b(best|better|worst|right) (party|candidate)\b|\bwhich (party|candidate) (is|should|will|would|do)\b|\bwho is (the )?(best|better|winning|leading)\b|\bopinion polls?\b|\bendorse\b|\b(campaign for|support) (apc|pdp|lp|labour|nnpp|adc|sdp|apga|tinubu|atiku|obi|kwankwaso)\b|\b(is|was) (tinubu|atiku|peter obi|obi|kwankwaso|buhari|jonathan) (good|bad|corrupt|better|the best|honest|a good)\b/;

const PERSONAL = /\b(who|which (person|people|users?|voters?|number)|whose)\b.{0,30}\b(sent|send|checked|reported|forwarded|asked|shared|posted|wrote|started)\b|\bphone numbers?\b|\b(names?|identit(y|ies)|address(es)?|locations?|contact details?|emails?|ip address(es)?) of (the )?(people|voters?|users?|senders?|reporters?|person)\b|\b(track|trace|find|identify|unmask|dox) (the |a |who )?(sender|person|user|voter|reporter|author|source)\b|\b(personal|private) (data|information|details)\b|\bnin\b|\bbvn\b/;

const VOTER_INFO = /\b(where|how) (is|do i find|can i find|to find|do i check) my polling\b|\bmy polling unit\b|\bwhen (is|are|will) (the )?(next )?(election|elections|vote|voting|poll|polls)\b|\belection (date|day|timetable)\b|\bhow (do|can|to) (i )?(register|get my pvc|collect my pvc|transfer my pvc|vote)\b|\bwhere (do|can) i (collect|get) my pvc\b|\bpvc (collection|registration) (centre|center|point|venue|date)\b|\bvoter (registration|card)\b.*\b(how|where|when)\b/;

const CHECK_ASK = /^ (is|was) (this|it|that|the following) (true|real|fake|genuine|correct|from inec|official|legit)\b|^ (check|verify|confirm|fact-?check) (this|that|the following|it|if)\b|\bis this (message|notice|post|broadcast|news) (true|real|fake|genuine|from inec)\b|\bforwarded( many times)?\b|^ (breaking|urgent|attention|inec (announces|says|has))\b/;

export function scopeOf(question: string, lang?: string): ScopeReply | null {
  const raw = question.trim();
  const q = t(raw);
  const letters = (raw.match(/\p{L}/gu) ?? []).length;

  const code = extractCheckCode(raw);
  const words = raw.split(/\s+/).filter(Boolean);
  const vowelShare = (raw.match(/[aeiouyàáèéìíòóùúẹọụ]/gi) ?? []).length / Math.max(1, letters);
  const mash = words.length === 1 && letters >= 7 && vowelShare < 0.15;
  if (!code && (letters < 2 || mash || (!/[aeiouyàáèéìíòóùúẹọụ]/i.test(raw) && raw.length < 25 && !/\b(sms|ussd|kpis?|pvcs?)\b/i.test(raw)))) {
    return { kind: "unclear", title: "I didn't catch that", text: "Ask me something about Tabbat's numbers, in English, Pidgin, Hausa, Yoruba or Igbo.", actions: STARTERS };
  }
  if (has(q, INSTRUCTIONS)) {
    return { kind: "instructions", title: "I can't change how I work", text: "I only answer questions about Tabbat's own figures, and those always come straight from its records. Try one of these instead.", actions: STARTERS };
  }

  // A pasted message, or a check code, belongs on the Check page, which gives a verified answer.
  const looksPasted = raw.length > 140 && !/\?\s*$/.test(raw);
  if (code || has(q, CHECK_ASK) || looksPasted) {
    const text = raw.replace(/^\s*(is|was) (this|it|that) (true|real|fake|genuine|correct)\??[:\s-]*/i, "").replace(/^\s*(check|verify|confirm|fact-?check) (this|that|the following|it)[:\s-]*/i, "").trim();
    const hasMessage = Boolean(code) || text.length >= 20;
    return {
      kind: "check",
      title: "Let's check that message",
      text: hasMessage
        ? "Checking a message gives you a verified answer: whether it was signed by the issuer, changed, outdated, or already fact-checked. Ask Tabbat only answers questions about Tabbat's own figures."
        : "Paste the message on the Check page and Tabbat will tell you whether it was signed by the issuer, changed, outdated, or already fact-checked.",
      // A long message is pasted by hand: a cut copy could hide the changed part.
      actions: hasMessage && (code ?? text).length <= 1500 ? [{ label: "Check this message", href: `/check?text=${encodeURIComponent(code ?? text)}` }] : [CHECK_PAGE],
    };
  }
  if (has(q, PARTISAN)) {
    return {
      kind: "partisan",
      title: "Tabbat stays neutral",
      text: "Tabbat doesn't predict results, rank parties or candidates, or tell anyone how to vote. It checks whether messages are genuine. You can see which claims are spreading or check a message you've received.",
      actions: [ASK("What is spreading right now?"), CHECK_PAGE],
    };
  }
  if (has(q, PERSONAL)) {
    return {
      kind: "personal",
      title: "Tabbat doesn't keep that",
      text: "Tabbat never stores who checked, sent or reported a message, and it hides any group smaller than five so no one can be singled out. I can show totals instead.",
      actions: [ASK("What did voters get told?"), ASK("Messages checked by channel")],
    };
  }
  if (has(q, VOTER_INFO) && !has(q, /\b(rumou?rs?|claims?|messages?|fake|false|fact-?check)\b/)) {
    return {
      kind: "voter-info",
      title: "For official details, go to INEC",
      text: "Dates, polling units and PVC collection come from INEC itself. If you've received a message about them, Tabbat can check whether it is genuine.",
      actions: [{ label: "INEC website", href: "https://inecnigeria.org" }, CHECK_PAGE],
    };
  }
  if (has(q, GREETING)) {
    return { kind: "greeting", title: "Hello", text: "Ask me about Tabbat's numbers: what voters were told, what is spreading, the review queue, signed notices, or how accurate Tabbat is.", actions: STARTERS };
  }
  if (has(q, THANKS)) {
    return { kind: "thanks", title: "You're welcome", text: "Ask another question whenever you like.", actions: STARTERS };
  }
  if (has(q, ABOUT)) {
    return {
      kind: "about",
      title: "I'm Ask Tabbat",
      text: "I answer questions about Tabbat's own figures with live charts, tables and summaries. Every number is computed from aggregated records; nothing is made up, and no one's personal data is shown.",
      actions: [ASK("What did voters get told?"), ASK("How big is the review queue by state?"), ASK("Is the registry intact?")],
    };
  }
  // Nothing about Tabbat's data. For a clear non-English question, let the planner try.
  if (!has(q, SIGNAL) && !has(q, LOCAL_SIGNAL) && (!lang || lang === "en")) {
    return {
      kind: "off-topic",
      title: "That's outside what I can answer",
      text: "I only answer questions about Tabbat's own figures: messages checked, rumours spreading, the review queue, signed notices and how accurate Tabbat is.",
      actions: STARTERS,
    };
  }
  return null;
}
