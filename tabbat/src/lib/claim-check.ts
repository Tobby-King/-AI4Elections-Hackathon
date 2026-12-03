/**
 * Are two texts making the same claim? Similar words are not enough: "voting
 * moved to next week" and "voting was not moved" share almost every word.
 *
 * A public answer needs the same subject, action, place and time, said as a
 * statement. Denials, questions and "maybe" never count. When anything is
 * unclear the answer is no, and the message goes to a person.
 *
 * The word lists cover English, Pidgin, Hausa, Yorùbá and Igbo, with and
 * without accents. They have not been checked by native speakers.
 * Used only for fact-check matching, never for signatures.
 */
import { stripArtefacts } from "./normalize";
import { NIGERIAN_STATES } from "./triage";
import type { FactCheck } from "./types";

const SMS: Record<string, string> = {
  d: "the", u: "you", ur: "your", r: "are", nd: "and", av: "have", hv: "have", wil: "will", nt: "not", cn: "can", wit: "with", dis: "this", dat: "that",
  b4: "before", nxt: "next", nx: "next", wk: "week", wik: "week", wks: "weeks", nid: "need", jst: "just", jus: "just", txt: "text", frm: "from", numba: "number",
  ppl: "people", pipu: "people", evry1: "everyone", "2moro": "tomorrow", tmrw: "tomorrow", polin: "polling", polling: "polling", rizolt: "result", rite: "write",
  elecshun: "election", electn: "election", pstpnd: "postponed", posponed: "postponed", presido: "president", fone: "phone", wetout: "without", alredy: "already",
  collet: "collect", expird: "expired", expaya: "expired", isnt: "is not", wont: "will not", dont: "do not", doesnt: "does not", didnt: "did not", cant: "can not", cannot: "can not", arent: "are not",
  hasnt: "has not", havent: "have not", wasnt: "was not", werent: "were not", mbership: "membership", mmbership: "membership", pus: "polling units", pu: "polling unit",
  "12noon": "12 noon", "12pm": "12 noon", midday: "12 noon", "12:00": "12 noon", "1": "one", "7": "seven", pvcs: "pvc",
};

/** Plain words we are willing to repair when one letter is wrong, missing, doubled or swapped. */
const REPAIR = new Set(
  "election presidential president postponed shifted moved cancelled voting voters polling units close closing accepted expired machine results result already decided written party membership card without number register online application message allowed required national identity announced zaben shugaban jamiyya rumfunan karfe tsohon katin lambar idibo siwaju kaadi egbe agogo mejila ntuli ebugharila elekere abuo ochie nomba".split(" "),
);

/** Lower case, no accents, Hausa hooked letters as plain letters. For matching only. */
export function foldForMatching(s: string): string {
  return s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[ɓɗƙƴ]/g, (c) => ({ ɓ: "b", ɗ: "d", ƙ: "k", ƴ: "y" })[c]!);
}

/** One edit apart (change, add, drop or swap neighbours), same first letter. */
function oneEdit(a: string, b: string): boolean {
  if (a[0] !== b[0] || Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  const x = a.slice(i), y = b.slice(i);
  return x.slice(1) === y || x === y.slice(1) || x.slice(1) === y.slice(1) || (x[0] === y[1] && x[1] === y[0] && x.slice(2) === y.slice(2));
}

const ALL = String.raw;
// "|" never appears in prepared text except as a sentence break, so \w+ gaps stay inside one sentence.
const R = (s: string) => new RegExp(ALL`\b(?:${s.replace(/\s*\n\s*/g, "|").replace(/^\||\|$/g, "")})\b`, "g");

type Facts = Set<string>;

/** Things a claim can be about. Every archived thing must appear in the message. */
const THINGS: Record<string, RegExp> = {
  VOTE: R(ALL`elections?|polls?|voting|votes?|voted|voters?|ballots?|accredited|accreditation|thumbprint|polling (?:units?|stations?)|zabe\w*|kuria\w*|ibo|idibo|dibo|ntuli aka|vootu|votu`),
  PVC: R(ALL`pvc|voters? cards?|voter s card|permanent voters? cards?|katin (?:zabe\w*|kuria)|katunan zabe|kaadi idibo|kaadi ntuli aka|kaadi gi`),
  NIN: R(ALL`nin|national identi\w+ numbers?|lambar (?:shaidar )?dan kasa|shaidar dan kasa|nomba idanimo\w*|nomba njirimara`),
  BVN: R(ALL`bvn|bank verification number`),
  BVAS: R(ALL`bvas|accreditation (?:machine|device)s?|card readers?|machine wey dey check|naurar? (?:bvas|tantance)|ero ayewo|igwe e ji enyocha`),
  PARTYCARD: R(ALL`party (?:membership )?cards?|(?:party )?membership cards?|card wey show your party|belonging to (?:a|any) (?:political )?party|katin (?:zama )?(?:dan )?jamiyya|kaadi (?:omo )?egbe|kaadi (?:pati|otu)|kaadi gosiri`),
  FREEBUS: R(ALL`(?:free|complimentary) (?:\w+ ){0,2}(?:bus|buses|motor|transport|ride|shuttle)|motor go carry\W(?:\w+ ){0,4}without money|(?:mota|motoci|bas)(?: na)? kyauta|(?:oko|boosi|bosi|moto) ofe|(?:ugbo ala|bos|bosi) n ?efu`),
  NOON: R(ALL`noon|12 (?:noon|oclock|osan|na rana)|twelve(?: oclock)?|by 12|for 12|afternoon twelve|(?:karfe )?(?:goma )?sha biyu|aago 12|agogo mejila|elekere iri na abuo`),
  NEXTWEEK: R(ALL`next week|following week|(?:by|for|of) (?:(?:one|a) )?(?:full |whole )?(?:one )?week|one (?:full )?week (?:later|more)|seven days|week later|week wey dey come|(?:mako|sati) (?:mai zuwa|mai kamawa|na gaba|na sama|gobe|daya)|(?:makon|satin) (?:gobe|sama|gaba)|ose (?:to|ti) (?:n ?bo|kan|kan tele)|ose kan|izu (?:na ?abianu|na ?abia|ozo)|otu izu`),
  OLD: R(ALL`old|expired|expire|expaya|expird|lapsed|years ago|issued (?:before|years)|registered before|collect(?:ed)? in (?:20)?\d\d|don tey|tsoho\w*|tsofaffi\w*|aka dade|atijo|to ti pe|ti expire|ochie|oge ya gafere`),
};

/** What is said to happen. Archived actions must appear; other actions make it a different claim. */
const ACTIONS: Record<string, RegExp> = {
  MOVED: R(ALL`postpon\w*|shift(?:ed|s|ing)?|moved?|moving|reschedul\w*|deferred|(?:push|adjust)(?:ed)?|not hold (?:this )?saturday|dage|(?:an|ta|sun|za a) daga|daga ranar|matsar\w*|canza rana|sun (?:\w+ ){0,4}(?:siwaju|si)|postpone|e?bughari\w*|yighari\w*`),
  CANCELLED: R(ALL`cancel\w*|called off|suspend\w*|annul\w*|scrapp?ed|an soke|soke|fagile\w*|kagbur\w*`),
  UNCHANGED: R(ALL`still (?:holding|holds?|on|stands?|dey)|no (?:change|postponement)|as (?:planned|scheduled)|going ahead|go ahead|never change|unchanged|yana nan|ka di n|ka ga adi`),
  OPEN: R(ALL`opens?|opened|opening|bude\w*|si ibudo|emeghe\w*`),
  CLOSE: R(ALL`clos(?:e|es|ed|ing)|shut(?:s|ting)?|(?:voting|polls?) (?:\w+ ){0,2}(?:ends?|stops?|finish)|(?:end|stop) (?:\w+ ){0,4}(?:voting|attend\w*)|pack(?:ing)? up|rufe\w*|kulle\w*|ti (?:\w+ )?ibudo|ti ibi idibo|pale mo|emechi\w*`),
  INVALID: R(ALL`expir(?:e|ed|es)|expaya|expird|lapsed|invalid|(?:not|no|nobody|never) (?:\w+ ){0,3}(?:accept\w*|collect|take am|work|valid|power)|reject\w*|useless|equals no vote|no vote|ordinary rubber|don die|ba za (?:a|su) (?:karba|amince|karbe)|ba zai yi aiki|daina aiki|ba su da amfani|takarda kawai|yi expire|ko ni gba|o ni gba|ni accept|ko wulo|bebe?a lasan|anwuola|agaghi (?:anabata|anara|accept)|gaghi anabata|expire ?\w*la`),
  NOTUSED: R(ALL`(?:not|no|never) (?:\w+ ){0,3}(?:use|used|using|work|function|dey|bring)|no bvas|abandoned|ba za (?:a|ta|su) (?:yi (?:amfani|aiki)|kawo)|cire bvas|ko ni (?:lo|use|si)|won o ni (?:lo|use)|o ni lo|a ?gaghi (?:eji|use|aru)`),
  DECIDED: R(ALL`already (?:\w+ ){0,2}(?:decided|written|writ\w*|prepared|ready|chosen|known|fixed)|(?:results?|winner|figures|name) (?:\w+ ){0,3}(?:decided|written|writ\w*|ready|prepared|chosen|finish|fixed|already)|(?:decided|written|writ\w*|write|chosen|pick\w*) (?:\w+ ){0,3}(?:results?|winner|go win)|winner was chosen|(?:an )?(?:riga|gama|rubuta|shirya) (?:\w+ ){0,4}(?:sakamako\w*|nasara|rubuta)|sakamako\w* (?:\w+ ){0,2}(?:rubuta|shirya)|(?:mo|ko|decide) (?:\w+ )?(?:esi|result|eni ti yoo)|kpebi\w* onye|maralari onye|deela rizoot\w*|result (?:\w+ ){0,2}ela`),
  REQUIRE: R(ALL`must|require[sd]?|requirement|compulsory|mandatory|needed to vote|only (?:\w+ ){0,5}(?:vote|voting|voters|get)|get only|be only|without|if (?:you|your|government) (?:\w+ ){0,3}(?:no|never|not)|(?:nin|card) or nothing|not enough|no reach|not be allowed|not allow|ask for|ask 4|no (?:party card|nin|card) no (?:vote|voting)|no voting for|can ?not (?:produce|vote)|check whether you carry|will be turned away|sai (?:da|kana|ka|mai|an)|dole|kadai|ba katin jamiyya ba zabe|babu nin babu zabe|bai isa|bai nuna|ba za a bari|ba zai samu|gbodo|ti (?:e|o) (?:ko|o) ba|bi ko ba|eni ti ko ba|ko le dibo|nikan|ko si kaadi egbe ko si ibo|only awon|kwesiri|ga egosi|naani|nani|ezughi|agaghi (?:ekwe|etinye)|adighi vootu adighi|adighi o|na i nweghi|nweghi ike`),
  REMOTE: R(ALL`vot(?:e|ing) (?:online|by (?:sms|text|phone)|via|through|from (?:your|home|house)|with (?:sms|your phone|app))|vote`),
  GIVE: R(ALL`send|submit|drop|put|give|need|requires?|fill|register|provide|get|bayar|ba da|turo|cika|fi (?:\w+ ){0,5}(?:sile|ranse)|mu bvn|zite|wetanu|enye`),
};

const REMOTE_MEANS = R(ALL`sms|text (?:message|msg|ur|your|candidate)|text|online|app|mobile application|website|phone|platform|sakon waya|manhaja\w*|yanar gizo|intanet|wayar hannu|wayarku|tes|atejise|aapu|foonu|intaneeti|ngwa intaneti|ekwenti`);
const CAST = R(ALL`vote|votes|cast|choose|select|kada kuria\w*|zabe|zabi|dibo|tuo v\w+|iji vote|ga vote`);
const NOT_VOTING = R(ALL`then share|report\w*|complain\w*|check|find|follow|watch|read`);
const REMOTE_LINK = R(ALL`by|via|through|with|from|using|on|can|lets|fit|now|just|send|download|phone|tura|ta|fi|pelu|lori|iji|were|jiri`);

/** Other events and topics. One of these in the message but not the archive means a different claim. */
const OTHER: Record<string, RegExp> = {
  GOVERNOR: R(ALL`governors?|governorship|gubernatorial|gwamna\w*|gwamnoni|gomina|govano`),
  ASSEMBLY: R(ALL`senat\w*|house of \w+|assembly|majalis\w*|councillors?|chairmanship|primar(?:y|ies)|by ?election|rerun|run ?off`),
  EVENT: R(ALL`training|debate|collation|rally|campaigns?|exams?|meeting|holiday|strike|matches|ballot papers|voters? register|curfew|announcements?|petitions?|hearing|tribunal|materials|inauguration|staff|teams?|classes|schools?|collection|collect (?:your|my|ur) (?:pvc|card)|registration|revalidation`),
  OTHERPLACE: R(ALL`offices?|banks?(?! verification)|shops?|markets?|roads?|borders?|petrol|ofis|kasuwa|ile itaja|ahia`),
  OTHERPEOPLE: R(ALL`(?:party )?agents?|delegates?|observers?|journalists?|candidates must|security|soldiers`),
  OTHERBODY: R(ALL`committee|residents?|estate|damaged|torn|union|church|mosque|students?|school|university|association|club|congress|convention|company|court|singer|favou?rite|awards?|reality|housemates?|nysc|atm|sim|account|bank account|dead|mock|test (?:run|exercise)|simulation|pilot|ruling|congresses|kananan hukumomi|karamar hukuma|kungiya|ijoba ibile|okaara obodo`),
  LOOKUP: R(ALL`check (?:your|ur|the) (?:name|result)\w*|find your (?:polling|unit)|locate|track|cubicle|snap|photos?|picture|screenshot|transmit\w*|upload\w*`),
  OTHERTIME: R(ALL`next (?:month|year)|(?:two|three|four|\d+) (?:weeks|months)|(?:to|till|until|zuwa|go|si|ruo) (?:\w+ )?(?:sunday|monday|tuesday|wednesday|thursday|friday|\d{1,2}(?:st|nd|rd|th)|(?:\d{1,2} )?(?:january|february|fabrairu|maris)|jan\w*|feb\w*|march|april|may|june|july)|(?:mako|sati|ose|izu) (?:biyu|meji|abuo)|weeks meji`),
  PAST: R(ALL`last (?:election|year|time)|previous election|in (?:19|20)\d\d`),
};

const DENIAL = R(ALL`not true|untrue|false|fake|unfounded|baseless|wrong|arrest\w*|an kama|some claim|claims? that|stop (?:telling|saying|spreading|sharing)|oo?to ko|incorrect|believe|yarda|daina yada|karyata|musanta\w*|gbagbo|anughi|kwenyela|nobody (?:told|said|announced)|never (?:heard|said|announced)|refut\w*|dismiss\w*|lies?|no truth|rumou?rs?|hoax|debunk\w*|misinformation|disinformation|mislead\w*|scam\w*|fraud\w*|beware|deceive|ignore|disregard|den(?:y|ies|ied)|clarif\w*|no mind|not be true|na lie|ba gaskiya|karya|jita ?jita|kada ku yarda|iro|eke|ki ?i se ooto|ko je ooto|bughi eziokwu|abughi eziokwu|ugha|asi`);
const QUESTION = R(ALL`is (?:it|this|that) (?:\w+ )?true|true or false|e true|na true|true say|can (?:someone|anyone) confirm|please confirm|abeg confirm|confirm if|shin|gaskiya ne|se (?:ooto|otito|loooto)|boya|o bu eziokwu|i want to know|wan know|heard something`);
/** Starts like a question, even without a question mark. */
const ASKING = /^(?:(?:please|pls|abeg|biko|hello|hi) ,? ?)*(?:has|have|had|did|is|are|was|were|will|do|does|can|could|when|why|where|who|what|which|how|se|shin|yaushe|ina|ko|kedu|olee|ebee|nibo|kilode|wetin)\b(?! (?:not|you go|una go)\b)/;
const UNSURE = R(ALL`would be (?:nice|good|better)|wish|imagine|some people think|i think|asked whether|asked if|wondering|what if|joke|joking|prank|april fool|movie|story`);
const HEDGE = R(ALL`may|might|maybe|perhaps|could|should|suppose to|consider\w*|propos\w*|request\w*|wants?|hope|wish|plan\w*|if|asked to|calls? (?:for|to)|whether|ought|demand\w*|refuse\w*|wan|want|beg|begged|roki|riorio|e good|dream\w*|thought|used to|once|hana|nema|nemi|fe ki|fe ka|choro ka|chore|mai yiwuwa|watakila|le je|nwere ike ibu`);
const NOT_REQUIRED = R(ALL`can still vote|(?:not|no|never) (?:\w+ ){0,2}(?:need\w*|require\w*|compulsory|mandatory|asked|ask)|no voter|nobody (?:\w+ ){0,2}(?:ask|need)|only (?:your )?pvc|optional|ba a bukatar|ba dole|ko nilo|ko pon dandan|odighi onye|odighi mkpa`);
const STILL_VALID = R(ALL`(?:not|never) (?:rejected|invalid|useless|lapsed)|still (?:\w+ )?(?:valid|works?|good)|(?:not|no|never) (?:\w+ )?expire[ds]?|can still be used|don t expire|zai iya yin zabe da|ba ya (?:lalacewa|karewa)|anaghi anwu|ka ga aru`);
const NO_REMOTE = R(ALL`(?:no|not|nobody|never|no one|nor) (?:\w+ ){0,4}(?:sms|online|app|e voting|fit vote)|can not vote|do not (?:use|bring)|polling unit nikan|ibudo idibo nikan|ba a zabe|a dighi`);
const NEG = new Set("not no never nobody none nothing cannot without ba babu ko kii kaa ma aghi agaghi gaghi adighi odighi".split(" "));
const CALL = R(ALL`make (?:una|you|everybody)|share|forward|stay (?:at )?home|tell (?:your|everyone|una)|rt`);

const STATES = NIGERIAN_STATES.map((s) => s.toLowerCase());
const PLACE = R(ALL`${STATES.join("|")}|lga(?: \d+)?|(?:this|our|my|some) (?:area|state|lga|ward|community|town|region)|for this side|ward \w+|(?:polling )?unit \d+|diaspora|abroad|africa|europe|america|usa|uk|britain|india|china|france|germany|canada|brazil|estonia|switzerland|russia|ukraine|israel|egypt|ghana|kenya|uganda|tanzania|rwanda|zambia|zimbabwe|malawi|south africa|cameroon|chad|benin republic|togo|mali|liberia|sierra leone|gambia|senegal|ethiopia|niger republic|jiharmu|unguwarmu|ipinle wa|adugbo wa|steeti anyi|obodo anyi`);
const NOT_PLACES = /^(?:nigeria|naijiria|inec|saturday|satide|satodee?|asabar|january|february|fabrairu|march|election|pvc|the|a|my|your|all)$/;
const STOP = new Set("the a an of to in on for and or is are be was were will by with at from this that it as all you your we our they their has have do does i don una dem go make abeg o say e am we us says said inec urgent breaking news forward share everyone please pls new now just been people saturday".split(" "));

export function prepare(raw: string): string {
  let s = foldForMatching(stripArtefacts(raw)).replace(/\bn['’`ʼ]/g, "n ").replace(/['’`ʼ]/g, "");
  s = s.replace(/(\d{1,2})(?:[:.]00)?\s*(am|pm)\b/g, (_m, h, ap) => (h === "12" && ap === "pm" ? "12 noon" : `${h} ${ap}`));
  s = s.replace(/=/g, " equals ").replace(/[.!?;\n]+/g, " | ").replace(/[,:]+(?!\d)/g, " , ").replace(/[^\p{L}\p{N}|, ]+/gu, " ");
  s = s.split(/\s+/).map((w) => {
    if (SMS[w]) return SMS[w];
    if (w.length < 5 || REPAIR.has(w) || KNOWN.has(w) || KNOWN_WORD.test(w)) return w;
    for (const r of REPAIR) if (oneEdit(w, r)) return r;
    return w;
  }).join(" ");
  return s.trim();
}
/** A word the lists already understand is never "repaired" into another one. */
const KNOWN_WORD = new RegExp(`^(?:${[...Object.values(THINGS), ...Object.values(ACTIONS), ...Object.values(OTHER), DENIAL].map((re) => re.source).join("|")})$`);
/** Real words one letter away from a repair word that mean something else, or are already fine. */
const KNOWN = new Set("kadai expire expires accepts notes noted loved posted moves mover movie closed closer closest party parts cards votes noting doting potting sorting routing registered registers register election elections resulted results messages rejected numbers numbered unit polled rolling pulling cancelled".split(" "));

const has = (re: RegExp, s: string) => s.search(re) >= 0;

/** Does a "not"-type word come just before this match in the same sentence? */
function negated(s: string, at: number): boolean {
  const before = s.slice(0, at).split(/[|,]|\b(?:and|but|because|so|domin|saboda|sugbon|mana|amma|nitori)\b/).pop()!.trim().split(/\s+/);
  const word = s.slice(at).match(/^\w+/)?.[0] ?? "";
  if (/(?:ghi|ghị)$/.test(word)) return true;
  if (before.slice(-3).some((w) => NEG.has(w))) return true;
  return /\b(?:has|have|had|will|did|does|is|was|be|are) (?:not|never)(?: \w+){0,5}$/.test(before.join(" "));
}

function found(re: RegExp, s: string): { yes: boolean; no: boolean } {
  let yes = false, no = false;
  for (const m of s.matchAll(re)) if (negated(s, m.index)) no = true; else yes = true;
  return { yes, no };
}

/** Actions whose own pattern already includes a "not" word; a second "not" is not looked for. */
const OWN_NEGATIVE = new Set(["INVALID", "NOTUSED", "REQUIRE", "UNCHANGED"]);

export interface Reading {
  facts: Facts;
  denied: Facts;
  places: Facts;
  other: Facts;
  text: string;
}

function factsIn(s: string): { facts: Facts; denied: Facts } {
  const facts: Facts = new Set(), denied: Facts = new Set();
  for (const [k, re] of Object.entries(THINGS)) if (has(re, s)) facts.add(k);
  if (has(THINGS.FREEBUS, s) && !found(THINGS.FREEBUS, s).yes) denied.add("FREEBUS");
  for (const [k, re] of Object.entries(ACTIONS)) {
    if (k === "REMOTE") continue;
    if (OWN_NEGATIVE.has(k)) { if (has(re, s)) facts.add(k); continue; }
    const f = found(re, s);
    if (f.yes) facts.add(k);
    if (f.no) denied.add(k);
  }
  if (has(NOT_REQUIRED, s) && !/no need (?:to|2)? ?(?:queue|go|enter|come)|no need 2 go/.test(s)) denied.add("REQUIRE");
  if (has(STILL_VALID, s)) denied.add("INVALID");
  for (const part of s.split("|")) {
    if (!has(REMOTE_MEANS, part) || !has(CAST, part) || !has(REMOTE_LINK, part) || has(NOT_VOTING, part)) continue;
    facts.add("REMOTE");
    if (has(NO_REMOTE, s)) denied.add("REMOTE");
  }
  return { facts, denied };
}

function placesIn(raw: string, s: string): Facts {
  const out: Facts = new Set([...s.matchAll(PLACE)].map((m) => m[0]));
  for (const m of raw.matchAll(/\b(?:in|at|around|across|within|for|ni) ([A-ZẸỌṢỊỤ]\p{Ll}[\p{L}\p{M}]+)/gu)) {
    const w = foldForMatching(m[1]);
    if (!NOT_PLACES.test(w) && !Object.values(THINGS).some((re) => has(re, w))) out.add(w);
  }
  return out;
}

export function read(raw: string): Reading {
  const text = prepare(raw);
  const other: Facts = new Set(Object.entries(OTHER).filter(([, re]) => has(re, text)).map(([k]) => k));
  return { ...factsIn(text), places: placesIn(raw.normalize("NFC"), text), other, text };
}

/** Why a message cannot be treated as a plain statement, or null if it can. */
function notAStatement(r: Reading): string | null {
  if (has(DENIAL, r.text)) return "denies or disputes a claim";
  if (has(QUESTION, r.text) || ASKING.test(r.text)) return "asks about a claim";
  if (has(UNSURE, r.text)) return "does not state it as a fact";
  return null;
}

const words = (s: string) => [...new Set(s.split(/[\s|,]+/).filter((w) => w.length > 1 && !STOP.has(w)))];

interface Archived {
  readings: Reading[];
  core: Facts;
  allFacts: Facts;
  allOther: Facts;
  places: Facts;
  understood: boolean;
  vocabulary: Set<string>;
}

/** Words that carry no extra meaning when deciding whether the lists cover an archived claim. */
const FILLER = /\b(?:inec|voters?|election|day|service|number|next|year|2027|presidential|president|sending|voting|show|polling|units?|your|will|not|no|at|enough|machines?|used|set|through|and|or|be|the|a|an|of|to|in|on|for|with|by|is|are|has|have|been|can|you|this|that|accepted|any|old|membership|only|shugaban|kasa)\b/g;

/** What an archived claim needs. Built once per fact-check. */
export function studyFactCheck(fc: FactCheck): Archived {
  const texts = [fc.claim, ...fc.variants.map((v) => v.text)];
  const readings = texts.map(read);
  const [head] = readings;
  const useful = readings.filter((r) => r.facts.size >= 2);
  const core: Facts = new Set([...head.facts].filter((f) => useful.filter((r) => r.facts.has(f)).length >= useful.length * 0.7));
  // "Old PVC not accepted" and "free bus, send BVN" already say this is about voting.
  if ((core.has("PVC") && core.has("INVALID")) || core.has("FREEBUS")) core.delete("VOTE");
  let rest = head.text;
  for (const re of [...Object.values(THINGS), ...Object.values(ACTIONS), REMOTE_MEANS]) rest = rest.replace(re, " ");
  rest = rest.replace(FILLER, " ").replace(/[\s|,]+/g, " ").trim();
  const action = [...core].some((f) => f in ACTIONS);
  return {
    readings, core,
    allFacts: new Set(readings.flatMap((r) => [...r.facts])),
    allOther: new Set(readings.flatMap((r) => [...r.other])),
    places: head.places,
    vocabulary: new Set(readings.flatMap((r) => r.text.split(/[\s|,]+/))),
    understood: action && core.size >= 2 && rest === "",
  };
}

export interface ClaimCheck {
  same: boolean;
  /** Short reason for the trace and for reviewers. */
  reason: string;
}

/**
 * Small everyday words that cannot change who, what, where or when. Words that
 * report, wish, plan, allow or refuse ("argued", "want", "demand", "used to",
 * "dream") are left out on purpose.
 */
const PLAIN = new Set((`
the a an of to in on for and or is are be was were will with at from this that these it its as all any every you your ur we our they their them us i me my he she his her him who which have has had do does been being by not no so very just now new also than then there here up out off into about before after during only even both each more most own same too because since once
inec commission electoral independent national nigeria nigerian nigerians official officials officers officer presiding people person persons citizens anyone everyone everybody nobody somebody family friends guys please pls urgent breaking important update latest news notice information attention good alert
election elections day date year time times morning afternoon saturday weekend week today early late hour presidential president poll polls voters voter voting vote 2027 2023 number numbers no card cards unit units station stations centre center machine machines device devices accreditation
share forward forwarded send tell spread pass read received asap fast group groups stay home house indoors travel come go going out calm waste stress transport fare ready know inform warn others message rule rules automatically online app phone link form register queue line hold valid renew change candidate choice favourite
one two ten full free need needs must can get got give take collect show bring submit drop put use used work works accept accepted allow allowed
dem don dey go una wey abeg make na am e o oo oh sha abi sef fit no get say for don't wetin if you late miss sharp body hand again finish reach carry comot siddon land like jare biko still already first
da ta na ne ce ya su za a an ku ka ki mu shi ita wa ga don domin saboda idan amma kuma ko kawai yanzu duk kowa wannan wanda zuwa daga cikin ranar rana kasa shugaban hukumar hukuma jamaa yan uwa don allah tura turawa yada fita zauna gida kada kar masu mai sai ba babu tun maza wuri lambar wuraren wurin rumfar rumfunan
awon won e a o ti ni ki ko lo wa fun si pelu ati tabi tori nitori ma maa je pe yin wa ile ojo aare ajo eleto bayii yii naa kia kiakia gbogbo ara eniyan eeyan enikeni le to tete jade jow ejo oso ibi ibudo nomba orile ede omo
ndi nke na a ka ga o i ya ha unu gi m anyi onye obula bu mana ma maka n ihi ihe biko mara gwa kesaa zigara ozi ugbu ubochi oge ulo aka isi ala onyeisiala naani ebe niile mmadu mmadu puta noro anola nodu
later ago when turn long lets sent seat details name enter inside book slots limited seats download room tomorrow alone but paper everywhere coming money keep down according note registered anybody main last tel
yi mutum zai wata bai jamiai karba fa kai sauri sun din dinka dinku katin katunan karfe akwai sabon sabuwa nuna ji tuni bar kujeru zama
di fi yoo eyin kaadi ori lori osan ninu oselu mo osise yen lati gbe se lodun sile ranse eni kan
oru nwere ike atu tuo itu iji ji abia abu ahu buzi gaa aga ebu bula otu ndoro ochichi ohuru kwe mgbe ehihie ozugbo enweghi adighi agaghi gaghi aru
`).trim().split(/\s+/));

/** One unknown word let 10 of 20 new trick messages through, none let 2 (docs/matching-errors.md). */
const MAX_UNKNOWN = 0;
const HEDGE_WORD = new RegExp(`^(?:${HEDGE.source})$`);

/** Words in the text that the lists do not understand. */
export function unknownWords(s: string, archiveWords: Set<string>): string[] {
  let rest = s;
  for (const re of [...Object.values(THINGS), ...Object.values(ACTIONS), REMOTE_MEANS, CAST, NOT_REQUIRED]) rest = rest.replace(re, " ");
  return rest.split(/[\s|,]+/).filter((w) => w.length > 1 && !/^\d+$/.test(w) && !PLAIN.has(w) && !archiveWords.has(w) && !(w.length >= 5 && !HEDGE_WORD.test(w) && [...PLAIN].some((p) => p.length >= 5 && oneEdit(w, p))));
}

/** Everything we need to know about one message. Built once, then compared with each archived claim. */
export function readMessage(raw: string) {
  const m = read(raw);
  const bad = notAStatement(m);
  // Questions do not count, except "una hear ...?" that goes on to give an order.
  const gossip = has(CALL, m.text);
  const spoken = stripArtefacts(raw)
    .split(/(?<=[.!?;\n])\s*/)
    .filter((x) => /[\p{L}\p{N}]/u.test(x))
    .filter((x) => !/\?/.test(x) || (gossip && /\b(?:una|you|don) (?:don )?hear/i.test(x)))
    .map(prepare);
  const windows = spoken.flatMap((s, i) => [s, spoken.slice(i, i + 2).join(" | "), spoken.slice(i, i + 3).join(" | ")]).map((text) => ({ text, facts: factsIn(text).facts }));
  return { m, windows, words: words(m.text), bad: bad ?? (spoken.length ? null : "asks a question") };
}

/** Are the action and the time tied together, rather than two facts in one message? */
function tied(core: Facts, s: string): boolean {
  if (core.has("MOVED") && core.has("NEXTWEEK")) {
    const ok = [...s.matchAll(ACTIONS.MOVED)].some((m) => {
      const after = s.slice(m.index + m[0].length);
      const t = [...after.matchAll(THINGS.NEXTWEEK)][0];
      if (!t) return false;
      const gap = after.slice(0, t.index);
      return gap.split(/\s+/).length <= 16 && !/\bfrom (?:\w+ )?$/.test(gap);
    }) || /\b(?:sai (?:mako|sati)|not hold)/.test(s);
    // "Election petition hearing has been moved": what moved is the last noun, not the election.
    const passive = s.match(/\b(?:election|poll|voting)s? ((?:\w+ ){0,4}?)(?:has|have|is|was) (?:\w+ )?(?:been )?(?:moved|shifted|postponed|rescheduled)\b/);
    if (!ok || (passive && passive[1].trim() && !/^(?:in nigeria|for president|this saturday|on saturday|date|day|2027| )+$/.test(passive[1].trim()))) return false;
  }
  if (core.has("CLOSE") && core.has("NOON") && /\bclos\w* (?:at|by|for|till) (?!12|noon|twelve|exactly|sharp)/.test(s)) return false;
  return true;
}

/** Strict comparison of one message with one archived claim. `score` is the text similarity. */
export function checkClaim(msg: ReturnType<typeof readMessage>, a: Archived, score: number, nearCopy = 0.5): ClaimCheck {
  const no = (reason: string): ClaimCheck => ({ same: false, reason });
  if (msg.bad) return no(msg.bad);
  const { m } = msg;

  for (const p of m.places) if (!a.places.has(p) && !a.readings.some((r) => r.text.includes(p))) return no("names a different place");
  for (const p of a.places) if (!m.text.includes(p) && !a.readings.some((r) => r.places.size === 0)) return no("does not name the same place");
  for (const o of m.other) if (!a.allOther.has(o) && (o !== "PAST" || a.core.has("MOVED"))) return no("about a different subject or time");
  for (const o of a.allOther) if (!m.other.has(o) && a.readings.every((r) => r.other.has(o))) return no("subject or time is missing");
  for (const y of m.text.match(/\b(?:19|20)\d\d\b/g) ?? []) if (!a.core.has("OLD") && !a.readings.some((r) => r.text.includes(y))) return no("names a different year");
  for (const d of m.denied) if (a.core.has(d) && !a.readings.some((r) => r.denied.has(d))) return no("says the opposite");
  for (const d of ["MOVED", "CANCELLED", "UNCHANGED", "OPEN", "CLOSE", "DECIDED"]) {
    if (m.facts.has(d) && !a.allFacts.has(d)) return no("says something else happened");
    if (a.core.has(d)) for (const x of m.text.matchAll(ACTIONS[d])) {
      const near = m.text.slice(0, x.index).split("|").pop()!.trim().split(/\s+/).slice(-5).join(" ");
      if (has(HEDGE, near)) return no("says it may happen, not that it did");
    }
  }

  if (a.understood && !tied(a.core, m.text)) return no("action and time belong to different things");

  // Route 1: the word lists fully understand the archived claim, and every part of it is in the message.
  if (a.understood && msg.windows.some((w) => [...a.core].every((c) => w.facts.has(c)) && unknownWords(w.text, a.vocabulary).length <= MAX_UNKNOWN)) return { same: true, reason: `same ${[...a.core].join(", ").toLowerCase()}` };
  // Route 2: an almost identical copy of an archived text, with nothing important missing or added.
  if (score >= nearCopy) {
    const mw = msg.words;
    const known = new Set(a.readings.flatMap((r) => words(r.text)));
    const extra = mw.filter((w) => !known.has(w));
    const numbers = (s: string) => new Set(s.match(/\b\d+\b/g) ?? []);
    for (const r of a.readings) {
      const rw = words(r.text);
      if (rw.length < 4) continue;
      const missing = rw.filter((w) => !mw.includes(w));
      const newNumber = [...numbers(m.text)].some((x) => !a.readings.some((q) => numbers(q.text).has(x)));
      const negatives = (s: string) => s.split(/\s+/).filter((w) => NEG.has(w) || /ghi$/.test(w)).length;
      if (!missing.length && extra.length <= 2 && !newNumber && negatives(m.text) === negatives(r.text)) return { same: true, reason: "near copy of an archived text" };
    }
  }
  return no(a.understood ? "does not state every part of the archived claim" : "not a close enough copy of the archived claim");
}
