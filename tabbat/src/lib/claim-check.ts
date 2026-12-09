/**
 * Are two texts making the same claim? Sharing words is not enough: "you can
 * vote without NIN" and "you cannot vote without NIN" share nearly all of them.
 *
 * Each kind of claim is a short list of whole sentences it can be said in, in
 * English, Pidgin, Hausa, Yoruba and Igbo, with and without accents. The order
 * of the words fixes who does what, and whether it is allowed, required or
 * forbidden. Every part of a message must be one of those sentences, or a known
 * harmless extra ("share", "stay home"). One part we do not understand means no
 * match, and the message goes to a person.
 *
 * The sentences have not been checked by native speakers. Used only for
 * fact-check matching, never for signatures.
 */
import { stripArtefacts } from "./normalize";
import type { FactCheck } from "./types";

const SMS: Record<string, string> = {
  d: "the", u: "you", ur: "your", r: "are", wit: "with", dis: "this", dat: "that", b4: "before", nxt: "next", wk: "week", pls: "please", plz: "please",
  txt: "text", msg: "message", frm: "from", ppl: "people", fone: "phone", nt: "not", cn: "can", hv: "have", wil: "will", dnt: "do not", tel: "tell",
  isnt: "is not", wont: "will not", dont: "do not", doesnt: "does not", didnt: "did not", cant: "can not", cannot: "can not", arent: "are not",
  pus: "polling units", pu: "polling unit", "12noon": "12 noon", midday: "12 noon", pvcs: "pvc", yr: "year", oclk: "oclock", becos: "because", bcos: "because", cos: "because",
  // Common chat and Pidgin spellings. Each stands for one ordinary word and never flips a meaning.
  wik: "week", wks: "weeks", elecshun: "election", electn: "election", elxn: "election", eleckshon: "election", pipu: "people", pipo: "people", nid: "need", b: "be",
  nd: "and", evry1: "everyone", every1: "everyone", evribody: "everybody", evrybody: "everybody", numba: "number", enuf: "enough", agn: "again", alredy: "already",
  writn: "written", snd: "send", jst: "just", jus: "just", mk: "make", nw: "now", urs: "yours", wetout: "without", widout: "without", polin: "polling",
  rizolt: "result", rizot: "result", collet: "collect", expaya: "expired", expird: "expired", acceptd: "accepted", pstpnd: "postponed", posponed: "postponed", postpond: "postponed", mmbership: "membership",
  tym: "time", av: "have", hav: "have", thru: "through", vot: "vote", votin: "voting", goin: "going", wiv: "with", "2moro": "tomorrow", "2morrow": "tomorrow", "2day": "today", "2nite": "tonight",
  fri: "free", tes: "text", nonba: "nomba", rite: "write", theyre: "they are", smh: "",
};

/** Long ordinary words we repair when one letter is wrong, missing, doubled or swapped. Never a word that can flip a meaning. */
const REPAIR = new Set(
  "election presidential president postponed shifted voting voters polling stations accepted expired machine machines results decided membership number register required national identity verification everyone everybody afternoon saturday zaben shugaban jamiyya rumfunan wuraren tsohon tsofaffin sakamako sakamakon manhaja lambar idibo siwaju agogo mejila abajade ayelujara ntuli ebugharila elekere ehihie nsonaazu rizootu ekwenti intaneti njirimara".split(" "),
);
/** Real words one letter away from a repair word. */
const REAL = new Set("requires karbe kadai zabe shugabanci rejected excepted noting rotting pulling polled shifter registers registered numbers electing parts parties machines elections result voters voter vote votes moved".split(" "));

/** Every plain word written in the sentence lists. These are real words, so they are never "repaired". */
let KNOWN: Set<string> | undefined;
const known = () => (KNOWN ??= new Set([...Object.values(B), HARMLESS.source, LEAD.source, TAIL.source, ...Object.values(KINDS).flatMap((k) => [...k.say, ...(k.also ? [k.also] : [])].map((x) => x.source))].join(" ").match(/[a-z]{5,}/g) ?? []));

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

/** Plain words; "|" ends a sentence, "," stays a comma, "?" stays a question. */
export function prepare(raw: string): string {
  let s = foldForMatching(stripArtefacts(raw)).replace(/\bn['’`ʼ]/g, "n ").replace(/['’`ʼ]/g, "");
  s = s.replace(/\b12(?:[:.]00)? ?(?:pm|p\.m)\b/g, "12 noon").replace(/(\d)[:.](\d)/g, "$1 $2");
  s = s.replace(/=/g, " equals ").replace(/\?/g, " ? | ").replace(/[.!;\n]/g, " | ").replace(/[,:]/g, " , ").replace(/[^\p{L}\p{N}|,? ]/gu, " ");
  return s.split(/\s+/).map((w) => {
    if (Object.hasOwn(SMS, w)) return SMS[w];
    if (w.length < 5 || REPAIR.has(w) || REAL.has(w) || known().has(w)) return w;
    for (const r of REPAIR) if (oneEdit(w, r)) return r;
    return w;
  }).join(" ").replace(CHAT_DIGIT, (d) => (d === "2" ? "to" : "for")).replace(/(^|[|,] )dey (?=(?:will|have|are) )/g, "$1they ").replace(IGBO_DONE, (_m, v: string) => IGBO_EN[v]).replace(/ {2,}/g, " ").trim();
}

/** Igbo around an English verb, "e-postpone-ọla": "has been postponed". Only these verbs, and only the "has been" ending (ola, ela, eela, iela). */
const IGBO_EN: Record<string, string> = { postpone: "postponed", shift: "shifted", move: "moved", expire: "expired", decide: "decided", cancel: "cancelled", close: "closed" };
const IGBO_DONE = /\b[ea] (postpone|shift|move|expire|decide|cancel|close) (?:ola|ela|eela|iela)\b/g;

/** "2" and "4" between two words, as in "go 2 d polling unit", mean "to" and "for". Never before a unit of time or a count of places, and never after a place name such as "ward". */
const CHAT_DIGIT = /(?<=[a-z] )(?<!\b(?:ward|unit|units|lga|zone|area|state|phase|number|no|code|stage|gate|block|line|room|page|round|part|chapter) )[24](?= [a-z])(?! (?:weeks?|days?|hours?|months?|years?|times?|pm|am|noon|oclock|people|persons?|units?|wards?|states?|lgas?|areas?|zones?|candidates?|parties|of)\b)/g;

// ---------------------------------------------------------------------------
// Building blocks. "{NAME}" inside a sentence means one of these.

const B: Record<string, string> = {
  // English and Pidgin
  ELECTION: "(?:the |this |our |una |dis )?(?:2027 )?(?:(?:presidential|president|presido) )?(?:elections?|polls?|voting|vote|election day|election date|poll date|voting day)|(?:the )?(?:election|vote|poll) for (?:the )?president|(?:the )?day wey (?:people|we|una|you) (?:suppose|go|for) vote(?: for president)?",
  MOVED: "postponed|postpone|shifted|shift|moved|move|rescheduled|reschedule|pushed|push|pushed back|push back|put off|delayed|delay|adjourned|carried|carry|shifted forward|moved forward|adjusted|adjust",
  SEP: "[,|]",
  TO: "to|till|until|by|go|for|reach|ruo|gaa",
  NEXTWEEK: "(?:the )?(?:(?:next|following|coming) week(?: saturday)?|next saturday|saturday after this one|a week (?:from now|later|time)|one week (?:from now|later)|week wey dey come|(?:one|1|a) (?:full |whole )?week|(?:seven|7) days(?: later)?|a week later)",
  THEY: "(?:inec|(?:the )?(?:electoral )?commission|the electoral body|dem|they)(?: people)?",
  YOU: "you|una|we|voters|all voters|citizens|nigerians|people|everybody|everyone|anybody|anyone",
  CAN: "(?:can|fit|could now|are able to|go fit|will be able to|are allowed to)(?: now)?|now fit|don fit",
  CANNOT: "can not|will not|will not be able to|will not be allowed to|are not allowed to|no fit|no go fit|no go|may not|shall not",
  WHEN: "(?: (?:this (?:year|time|election|saturday)|on (?:election day|the day|saturday)|for election(?: day)?|for (?:this|the) election|(?:at|in|for) the (?:next|coming|2027) election|(?:for |in |at )?this coming election|in 2027|now|again|at all|today))*",
  MEANS: "(?:the |an? |your |una |their |ur )?(?:new |official )?(?:inec )?(?:sms|text|text messages?|online voting app|voting app|e voting app|online app|mobile app|app|application|mobile application|phone|phones|mobile phone|handset|internet|website|online|whatsapp|ussd|ussd code|short code)",
  ALLMEANS: "{MEANS}(?: (?:(?:and|or|abi)(?: (?:by|with|through|on|via|using))?|by|via|through|using|with) {MEANS})*(?: (?:for|on|from) (?:your|una) (?:phone|phones|mobile phone|handset))?",
  PVC: "(?:the |your |una |all |any )?(?:pvc|permanent voters? cards?|voters? cards?)",
  PVCNUM: "(?:your |una |their |the |ur )?(?:pvc|voters? card|permanent voters? card|voter id|vin|voter identification number)(?: (?:number|numbers|no|details))?",
  BVN: "(?:your |una |their |the |ur )?(?:bvn|bank verification number|bank verification no)(?: (?:number|no|details))?",
  BOTH: "{BVN} (?:(?:and|with|plus) )?{PVCNUM}|{PVCNUM} (?:(?:and|with|plus) )?{BVN}",
  OLDPVC: "(?:that |all |any |an? |the |your |una |my )?(?:your )?(?:(?:old|expired|outdated)(?: (?:or|and) (?:old|expired|outdated))?) {PVC}|{PVC} wey don (?:old|tey|expire)(?: for (?:your|una) hand)?|{PVC} (?:that|which) (?:is|are|has|have) (?:old|expired)|(?:that |the )?{PVC} (?:wey|that|which) (?:you|una) (?:collect|collected|get|got|register|registered) (?:in|since) (?:20\\d\\d|long time|years ago)",
  NIN: "(?:a |your |the |una |valid )?(?:nin(?: number)?|national identi(?:ty|fication) number)",
  CARD: "(?:a |your |una |the |any |their |ur )?(?:valid )?(?:(?:political )?party (?:membership |member |id )?|membership |party membership id )cards?|(?:a |your |the )?membership card of (?:a|any|your) (?:registered )?(?:political )?party|(?:proof|evidence) of (?:party membership|membership of a (?:political )?party|belonging to a (?:political )?party)",
  UNITS: "(?:all |the |every |una |our )*(?:polling (?:units?|stations?|centres?|centers?|booths?|places?)|polls|voting (?:centres?|centers?|points?|stations?)|pus?)",
  NOON: "(?:exactly |by |prompt )?(?:12 noon|noon|midday|mid day|twelve noon|12 sharp|(?:12|twelve) oclock(?: (?:noon|(?:in the |for |of )?afternoon))?|12 (?:for |in the )?afternoon)(?: sharp)?",
  // Hausa
  HELECTION: "(?:ranar )?(?:zabe|zaben)(?: (?:shugaban kasa|shugabancin kasa))?(?: (?:na )?2027)?|ranar (?:kada|jefa) kuria(?:r shugaban kasa)?",
  HMOVED: "dage|daga|matsar da|jinkirta|tura",
  HWEEK: "(?:zuwa|sai|har) (?:mako mai zuwa|satin gobe|sati mai zuwa|makon gobe|mako na gaba|sati na gaba|sati na sama)|da (?:mako|sati) (?:daya|guda)",
  HWEEKAFTER: "(?:yanzu )?(?:sai|zuwa) (?:mako mai zuwa|satin gobe|sati mai zuwa|makon gobe|mako na gaba|sati na gaba)(?: za a yi(?: shi)?)?",
  HYOU: "za ku iya|za ka iya|kuna iya|kana iya|masu zabe za su iya|masu zabe suna iya|mutane za su iya|kowa zai iya|yanzu za ku iya|(?:a yanzu )?mutum zai iya",
  HVOTE: "(?:kada kuria|jefa kuria|kada kuriarku|jefa kuriarku|kada kuriarsa|yin zabe|yi zabe|zabe)(?:nku|nka)?",
  HMEANS: "(?:hanyar |sakon |amfani da )?(?:sms|sakon waya|text|waya|wayar hannu|manhaja|manhajar zabe|app|manhajar yanar gizo|manhaja ta yanar gizo|yanar gizo|intanet|online|wata manhaja a intanet)",
  HCARD: "katin (?:zama )?(?:dan )?(?:jamiyya|jamiyyar siyasa)",
  HUNITS: "(?:rumfunan|rumfar|wuraren|runfunan) (?:zabe|kada kuria|jefa kuria)",
  HNOON: "(?:da )?karfe (?:12|goma sha biyu|sha biyu)(?: na rana)?|(?:da )?(?:12|sha biyu) na rana|12 noon",
  HOLD: "(?:(?:tsohon|tsoho) (?:katin zabe|katin pvc|pvc)|katin zabe (?:da ya tsufa|da ya kare|tsoho)|katin zaben da ya (?:tsufa|kare)|katin zaben? da aka dade da karba)(?: (?:dinka|dinku|naka|naku))?",
  HOLDS: "(?:tsofaffin|tsofin|tsoffin) (?:katunan zabe|katin zabe|pvc)",
  HNIN: "(?:lambar |katin )?(?:nin|shaidar dan kasa|dan kasa)",
  HWHEN: "(?: (?:a wannan karon|a bana|bana|yanzu|a zabe mai zuwa|ranar zabe|a ranar zabe|kuma|a 2027|ranar asabar))*",
  // Yoruba
  YTHEY: "won|inec|ajo inec|ajo eleto idibo",
  YELECTION: "(?:ojo )?(?:idibo|ibo)(?: sipo)?(?: aare)?(?: (?:odun )?2027)?",
  YWEEK: "(?:si |di |sinu |titi )ose (?:to|ti o|ti) ?n ?bo|(?:si |di )ose keji|(?:fun |pelu )?ose kan",
  YYOU: "e|o|eyin|awon oludibo|gbogbo eniyan|awon eniyan|eniyan|a",
  YNOT: "ko|o|ki yoo",
  YMEANS: "(?:sms|atejise|ifiranse|foonu|foonu yin|ero ayelujara|ayelujara|intaneeti|app|aapu|app idibo|aapu idibo)(?: ori (?:ayelujara|intaneeti))?",
  YCARD: "kaadi (?:omo )?egbe(?: oselu| oloselu)?|kaadi (?:omo )?party|party card",
  YUNITS: "(?:gbogbo )?(?:awon )?(?:ibudo idibo|ibudo ibo|ile idibo|polling units?)",
  YNOON: "(?:ni )?(?:deede )?(?:agogo|aago) (?:mejila|12)(?: osan)?|(?:ni )?12 noon",
  YOLD: "(?:awon )?(?:kaadi idibo|kaadi oludibo|pvc)(?: yin)? (?:atijo|to ti pe|ti o ti pe|to ti gbo|to ti lo koja)(?: (?:lowo yin|yin|yen))?(?: tabi to ti lo koja akoko re)?",
  YNIN: "nin|nomba idanimo(?: (?:orile ede|omo orile ede))?",
  YWHEN: "(?: (?:lodun yii|ni odun yii|bayii|mo|ni ojo idibo|lojo idibo|rara|ninu (?:idibo|ibo) (?:to n bo|yii)|ni idibo to n bo|at all))*",
  // Igbo
  GTHEY: "ha|inec|ndi inec|ulo oru na ahu maka ntuli ?aka",
  GELECTION: "(?:ntuli ?aka|ituli aka|votu)(?: (?:nke )?(?:onye ?isi ?ala|president))?(?: (?:nke |afo )?2027)?|ubochi a ga (?:ahoputa|atu vootu|atu votu)(?: (?:onye ?isi ?ala|president))?",
  GMOVED: "ebugharia?la|ebugharila|ebugharugo|bughariri|ebugarila|eyigharila|ebufeela|bufere",
  GWEEK: "(?:(?:gaa|ruo|na|n|rue) )?izu (?:na ?abia|ozo|na ?esota|na abianu)|(?:site na )?otu izu",
  GYOU: "i|unu|anyi|ndi mmadu|mmadu niile|ndi ntuli aka|onye obula|ndi niile",
  GCAN: "nwere ike|nwezi ike|ga enwe ike",
  GVOTE: "(?:itu|tuo|etu|atu|tu|itunye|tunye|etunye|inye|ime) (?:votu|vootu|vote|ntuli ?aka)(?: (?:gi|unu|ha))?|vote|votu|vootu|etinye aka na ntuli ?aka",
  GMEANS: "(?:ozi )?(?:sms|ekwenti|ekwe nti|text|app|app ntuli aka|intaneti|online|ngwa intaneti)(?: (?:ohuru|gi|unu))?",
  GCARD: "kaadi (?:pati|otu|otu ndoro ndoro ochichi|ndi otu|onye otu)(?: gi)?|party card|kaadi gosiri na (?:o|i) so n otu ndoro ndoro ochichi",
  GUNITS: "ebe (?:niile )?(?:a|ana) ?na ?atu (?:votu|vootu)|ebe (?:niile )?ana atu (?:votu|vootu)|ebe ntuli ?aka|polling units?",
  GNOON: "(?:n|na)? ?elekere (?:iri na abuo|12)(?: (?:nke )?ehihie)?|(?:n )?etiti ehihie|12 noon",
  GOLD: "(?:(?:kaadi ntuli ?aka|kaadi votu|pvc)(?: (?:gi|unu))? (?:ochie|mere ochie|gafere oge|nke gafere oge)|(?:kaadi ntuli ?aka|pvc) ochie (?:gi|unu))(?: ahu)?(?: ma ?o ?bu nke oge ya gafere)?",
  GNIN: "(?:nomba )?(?:nin|njirimara mba|njirimara obodo)",
  GWHEN: "(?: (?:n afo a|afo a|ugbu a|ozo|n ubochi ntuli ?aka|(?:na|n) ntuli ?aka (?:na ?abianu|na ?abia|a)|ma oli|taa|this time))*",
};

const fill = (s: string): string => s.replace(/\{(\w+)\}/g, (_m, k) => `(?:${fill(B[k])})`);
/** One whole part of a message. Not one wildcard: every word is spelled out. */
const whole = (list: string) => new RegExp(`^(?:${list.trim().split(/\n/).map((l) => fill(l.trim())).join("|")})$`);

/** Harmless openers and closers. Removed only from the ends of a part. */
const LEAD = /^(?:breaking(?: news)?|urgent|attention|good news|bad news|latest(?: update| news)?|update|news|just in|notice|important|please|pls|abeg|biko|dear voters|fellow nigerians|my people|guys|hello|hi|note|take note|please note(?: that| say)?|(?:abeg )?(?:make )?una (?:don )?hear(?: (?:say|this|am))?|inec (?:says|said|announced|talk say|announces)(?: that)?|so|and|then|but|just|because|as|now|from now(?: on)?|(?:i )?(?:just )?heard(?: that| say)?|they said|dem talk say|(?:the )?new rule (?:say|says|is that)|from this election|my (?:guy|friend|person) wey (?:dey|work) (?:inside |for |in )?inec (?:say|said|talk say)|wow|omg|chai|haba|kai|ewo|chineke|nawa(?: o)?|ehen|ah|eh|this is serious|serious|ndi be anyi|umunna|e jowo|e joo|don allah|jamaa|yan uwa|yanuwa|eyin eniyan|sanarwa|labari|ikede|ozi|kuma|amma|domin|saboda|sugbon|nitori|ati|mana|n ihi na|maka na|(?:biko )?mara na|wai|abokina ya ce|na ji an ce|oga mi so pe|mo gbo pe|tori|a nuru m na|onye agbata obi m si na|(?:the )?new rule si na) /;
const TAIL = / (?:o|oo|oh|ooo|please|pls|abeg|sha|fa|wallahi|ni|inec announced|inec talk am|inec said|according to inec|asap|fast|sharp sharp|kiakia|ngwa ngwa|biko|jare|una|ooo|now now|nwanne|in ji su|inji su)$/;

/** Parts that add nothing to who, what, where or when. Ordinary chat words only. */
const HARMLESS = whole(`
(?:make una |make you |please |pls |abeg )*(?:share|forward|send|pass|spread|rebroadcast)(?: (?:this|it|am))?(?: (?:message|msg|news))?(?: (?:to|on|with|round|give))?(?: (?:everyone|everybody|all|all groups|your (?:people|friends|groups|family|contacts)|una (?:people|friends|family)|others|all your contacts|(?:\\d+|five|ten) (?:people|persons|contacts|groups)))?(?: (?:fast|asap|now|on|please|quick))?
(?:make (?:una|you|everybody) )?(?:tell|inform|warn|alert) (?:everyone|everybody|your people|una people|your friends|others|your family|people|your neighbours)(?: (?:to stay (?:at )?home|before (?:they|dem|dey|you|una) travel))?
(?:so )?(?:nobody|no one) should (?:travel|travel home|go home|go out)(?: (?:this weekend|on saturday|this saturday))?
(?:abeg )?hold on(?: first)?
(?:do not|no) say (?:i|we) (?:did not|no) tell (?:you|una)
(?:make una |make you |please |pls |abeg )?(?:calm down|relax)(?: o| oo)?
(?:go )?(?:find|get|collect) (?:yours|your own|una own)(?: (?:now|early|fast|quick))?(?: o)?
forwarded as received
(?:this is )?(?:due to|because of|as a result of|owing to|over|following|sake of|na because of|on account of) (?:the )?(?:security|insecurity|logistics?|logistic|logistical|technical|funding|weather|rain|flood|fuel|strike|unforeseen|operational|some|serious)(?: (?:issues?|problems?|challenges?|reasons?|concerns?|situation|wahala|hitches?|matters?))?
saboda (?:matsalar |dalilan |rashin )?(?:tsaro|kayan aiki|kudi|yajin aiki|ruwan sama)
(?:nitori|nitori pe|latari) (?:oro |isoro )?(?:aabo|eto aabo|aisi aabo|ohun elo|owo|ojo)
n ihi (?:na )?(?:nsogbu )?(?:nchekwa|enweghi nchekwa|ihe nrụ oru|ego|mmiri ozuzo)
(?:according to|as announced by|as confirmed by|na wetin|confirmed by|source ,|source) (?:an? |the )?(?:latest update|latest news|inec|commission|official|insider|staff|source|statement|press release|news|radio|tv|chairman|spokesman|spokesperson)(?: (?:official|source|statement|press release|chairman|spokesman|spokesperson|staff))?(?: (?:said|talk|confirmed|announced))?
(?:i|we) (?:just )?(?:heard|got|saw) (?:it|this|am) (?:from|on) (?:an? |the |my )?(?:inec|insider|staff|official|source|friend|news|radio|tv)(?: (?:official|staff|source))?
(?:this is |e |na )?(?:official|confirmed|real|true|100(?: percent)?)(?: news| information| info)?(?: o| oo)?
(?:no|do not|make una no) (?:panic|worry|fear)
(?:be|stay) (?:informed|alert|safe|careful)
(?:please |pls )?spread the (?:word|news|message)
(?:please |pls )?share (?:with|to) (?:your |una )?(?:family|friends|family and friends|friends and family|loved ones|people|contacts|groups)(?: (?:and|or) (?:family|friends|loved ones|people|contacts|groups))?
(?:do not|no|make una no|make you no) (?:waste (?:your|una) time|bother) (?:going out|go out|to go out|coming out|voting|to vote)(?: (?:on |this )?saturday)?
(?:make una |make you |do not |no )(?:late|be late)(?: o)?
(?:this is |e |na )?(?:serious|true|confirmed|official)(?: o| oo)?
god help us
nawa(?: o)?
ku sani
e mo daju
nke a bu eziokwu
(?:rt|retweet|repost|pls rt|please rt|rt please)
(?:make (?:una|you|everybody) )?stay (?:put|(?:at )?home)(?: (?:on |this )?saturday)?
(?:make (?:una|you) )?siddon for (?:una )?house(?: this saturday)?
(?:do not|make una no|make you no|no) (?:go out|come out|comot|comot house|leave home)(?: (?:on |this )?saturday)?
(?:no|do not|make una no) waste (?:your|una) (?:time|transport fare|transport money|money)
(?:make (?:una|you) )?(?:come|go|comot|come out|go out) early
take note
(?:kada|kar) ku fita(?: ranar asabar)?
ku zauna a gida(?: ranar asabar)?
(?:ku )?(?:tura|yada|sanar|gaya)(?: wa| da| zuwa ga)? (?:kowa|mutane|yan uwa|saura)
(?:a|ku) yada
(?:jamaa )?ku dakata
eyin (?:eeyan|eniyan) mi
e (?:ba mi )?pin in(?: kiri)?
e ma (?:travel|rin irin ajo)(?: lo sile)?
inec lo so bee
forward(?:ed)? as received
(?:e )?ma wule jade(?: o)?
fi ranse si (?:ore|awon ore) (?:mewaa|marun)
(?:don haka |saboda haka )?(?:kar|kada) ku yi tafiya
(?:don allah )?a yi sharing
a turawa (?:yan uwa|kowa)
tura zuwa groups? (?:goma|biyar)
e ma jade(?: ni satide)?
e (?:duro|joko) sile
e (?:so fun|pin fun|fi ranse si) (?:gbogbo eniyan|gbogbo ara ile|awon eniyan|awon ore yin|elomiran)
e (?:pin in|pin|share)
(?:unu )?(?:anola|noro|nodu)(?: n ulo)?
unu apula
(?:biko )?(?:kesaa|kesaa ya|zigara ndi ozo|gwa ndi ozo|gwa mmadu niile|zipu ya|gwa ndi ezinulo (?:gi|unu)(?: ngwa ngwa)?|zigara (?:mmadu|ndi) (?:iri|niile|ozo))
unu a travel ila
nwanne
`);

interface Kind {
  /** Every one of these must be said, each in its own part or parts. */
  say: RegExp[];
  /** Extra sentences that fit this claim and do not change it. */
  also?: RegExp;
}

/** Kinds of claim. A sentence belongs here only if its meaning is fixed by its own words. */
const KINDS: Record<string, Kind> = {
  moved: {
    say: [whole(`
      {THEY} (?:(?:has|have|don|just|now|officially) )*{MOVED} {ELECTION} (?:{TO} )?{NEXTWEEK}{WHEN}
      {ELECTION} (?:(?:has|have|been|is|was|don|just|now|officially) )*{MOVED} (?:{TO} )?{NEXTWEEK}{WHEN}
      {ELECTION} (?:will not|no go|is no longer|will no longer|no longer|do not|does not|no) (?:hold|holding) (?:on |this )?saturday(?: again)? {SEP} (?:(?:it|e|am) (?:has been|is|don|has) (?:now )?{MOVED} (?:{TO} )?{NEXTWEEK}|(?:its|it is|e go be|na) {NEXTWEEK}(?: now)?)
      {THEY} (?:(?:has|have|don|just|now|officially) )*{MOVED} {ELECTION} {SEP} (?:(?:e|it) (?:go|will) (?:now )?(?:hold|happen|be held|take place)(?: on)?|na) {NEXTWEEK}(?: (?:e|it) go (?:happen|hold))?(?: now)?
      (?:inec|hukumar zabe|inec ta|hukumar zabe ta|hukumar inec ta|sun|an)(?: yanzu)?(?: ta)? {HMOVED} {HELECTION} {HWEEK}
      an {HMOVED} {HELECTION} , sai (?:mako mai zuwa|satin gobe|sati mai zuwa)
      {HELECTION} (?:an|inec ta) (?:dage shi|dage|daga shi) {HWEEK}
      (?:inec|hukumar zabe|hukumar inec)(?: ta)? {HMOVED} {HELECTION} {SEP} {HWEEKAFTER}
      (?:inec|hukumar zabe) ta yi (?:postponing|shifting|moving) (?:election|zabe)(?: din)?(?: (?:president|shugaban kasa))? (?:zuwa|to) {NEXTWEEK}
      {YTHEY} ti (?:sun|gbe|ti|yi) {YELECTION}(?: siwaju| seyin)? ?{YWEEK}
      {YELECTION} ti (?:sun|di|yi)(?: siwaju)? ?{YWEEK}
      a ti sun {YELECTION}(?: siwaju)? ?{YWEEK}
      {YTHEY} ti (?:sun|gbe|yi) {YELECTION}(?: siwaju)? {SEP} o di ose (?:to|ti o|ti) ?n ?bo(?: ki a to dibo)?
      {YTHEY} ti (?:postpone|shift|move) {ELECTION} (?:si|di|to) {NEXTWEEK}
      (?:inec )?{GMOVED} {GELECTION} {GWEEK}
      {GTHEY} {GMOVED} {GELECTION} {GWEEK}
      {GTHEY} a?(?:bugharia?la|yigharila) {GELECTION} {GWEEK}
      {GELECTION} (?:abugharia?la|ebugharila) {GWEEK}
          {THEY} (?:(?:has|have|don|just|now|officially) )*(?:announced|announce|declared|confirmed) (?:a |the )?(?:one week|1 week|one-week|seven day|7 day) (?:postponement|shift|delay) (?:of|for|on) {ELECTION}{WHEN}
      (?:there is |there has been )?(?:a |the )?(?:one week|1 week|seven day|7 day) (?:postponement|shift|delay) (?:of|for|on) {ELECTION}{WHEN}
      {ELECTION} (?:(?:will|go|is|don) )?(?:now )?(?:hold|holds|holding|happen|happens|take place|be held|dey hold) (?:on )?{NEXTWEEK}(?: instead| now)?{WHEN}
      {ELECTION} (?:is|na) (?:now )?{NEXTWEEK}(?: now)?
      {ELECTION} (?:is |has been |don )?(?:postponed|shifted|moved|pushed|delayed|pushed back) (?:by )?(?:a|one|1|seven days|7 days) ?(?:week)?
      {THEY} (?:(?:has|have|don|just) )*(?:{MOVED}) (?:am|it) (?:{TO} )?{NEXTWEEK}
      {THEY} (?:(?:has|have|don|just) )*(?:{MOVED}) {ELECTION} (?:by |for )?(?:one|1|a|seven|7) (?:full |whole )?(?:week|days)
      (?:inec|hukumar zabe) ta (?:sanar da|bayyana) (?:dage|dagewar) {HELECTION} {HWEEK}
      {HELECTION} (?:ya|ta|an) (?:koma|matsa) {HWEEK}
      {HELECTION} (?:zai|za a yi shi|za a yi) (?:a )?(?:mako mai zuwa|satin gobe|sati mai zuwa)(?: yanzu)?
      {YTHEY} ti (?:fi|gbe) {YELECTION} (?:si|di) ose (?:to|ti o|ti) ?n ?bo
      {YELECTION} (?:yoo|maa|a) (?:waye|se|wa) (?:ni |lose |ni ose )?(?:ose to n bo|ose ti n bo)(?: bayii)?
      {YELECTION} ko (?:ni )?(?:waye|se) ni (?:ojo )?satide yii(?: mo)?
      {GELECTION} (?:ga |agaghi )?(?:eme|ime|na eme) (?:n |na )?izu (?:na ?abia|ozo|na ?esota)(?: ugbu a)?
      (?:a|e|ha|inec) (?:ebughariala|bugharia?ra|bugharia?la|kwagharia?la|ewegharia?la|yigharia?la) {GELECTION} {GWEEK}
      (?:{GTHEY} )?(?:(?:a|e) bugharia?la|{GMOVED}) {GELECTION} {SEP} o (?:buzi|ga abu|ga eme) (?:n )?izu (?:na ?abia|ozo|na ?esota)
    `)],
    also: whole(`
      (?:not|no be|no longer) this saturday(?: again)?
      {ELECTION} no (?:go )?(?:hold|happen|dey) this saturday(?: again)?
      (?:the |una )?(?:old|former) date (?:has been|don|is) (?:cancelled|changed)
      ba ranar asabar ba(?: kuma)?
      ki i se satide yii mo
      (?:hukumar zabe|inec) ta (?:canza|canja) (?:rana|ranar zabe)
      ọ bughi satodee a
      (?:e go |it will |it go )(?:now )?hold next week
      {ELECTION} no go hold this saturday(?: again)?
      {ELECTION} no be this saturday(?: again)?
    `),
  },
  remote: {
    say: [whole(`
      {YOU} {CAN} (?:vote|cast (?:your|una|their) (?:vote|votes|ballot)) (?:(?:from home|from house|for house) )?(?:(?:by|via|through|with|using|on|from) )?{ALLMEANS}{WHEN}
      there is (?:now )?{MEANS} (?:that|which|wey) (?:lets|allows|go allow|will allow) {YOU} (?:to )?(?:vote|cast (?:your|una|their) (?:vote|votes|ballot))(?: from (?:home|house))?{WHEN}
      (?:the )?(?:inec |new |official )*(?:voting|e voting|online voting|sms voting) (?:app|platform|application) (?:is|don|has) (?:now )?(?:live|out|launched|ready|available|online|dey online)(?: already)?{WHEN}
      {YOU} {CAN} (?:use|take) {ALLMEANS} (?:to )?vote{WHEN}
      {YOU} {CAN} (?:vote )?(?:by sending|send) (?:an? )?(?:sms|text|text message)(?: (?:to vote|or (?:through|with|use) {MEANS}))?
      (?:now )?vote (?:by|via|through|with|on|using) {ALLMEANS}(?: from home)?{WHEN}
      vote online(?: with {MEANS})?(?: and (?:skip|avoid|beat) the (?:queue|line|sun))?
      {HYOU} {HVOTE}(?: daga gida)? (?:(?:ta|da|daga|ta cikin) )?{HMEANS}(?: ko (?:(?:ta|da) )?{HMEANS})?(?: daga (?:wayarku|wayarka|gida))?{HWHEN}
      (?:ka|ku) tura (?:sms|sakon waya|text) kawai (?:ka|ku) gama zabe
      {YYOU} le (?:jokoo sile ki (?:e|o) )?(?:fi|lo) {YMEANS}(?: tabi {YMEANS})? (?:dibo|lati dibo|fi dibo)(?: fun eni (?:to|ti o) wu (?:yin|o))?{YWHEN}
      {YYOU} le dibo (?:pelu|lori|nipase|nipa|lati ori|nipa fifi) {YMEANS}(?: ranse)?(?: (?:tabi|pelu|lori|tabi pelu|tabi lori|tabi nipase) {YMEANS})*{YWHEN}
      (?:e |o )?fi {YMEANS} dibo(?: kia)?
      (?:won|inec) ti launch (?:app|aapu)(?: kan)? (?:ti|to) (?:a|e) le fi (?:vote|dibo)(?: online)?
      {GYOU} {GCAN} (?:ino n ulo (?:gi|unu) )?(?:iji|ji|jiri|eji|isi na|site na|iziga) {GMEANS}(?: ma ?o ?bu {GMEANS})? {GVOTE}{GWHEN}
      (?:were|jiri) {GMEANS} {GVOTE}(?: ozugbo)?
      e ?nwere {GMEANS} (?:ohuru )?(?:i|unu) {GCAN} (?:iji )?{GVOTE}(?: online)?
      {GYOU} {GCAN} {GVOTE} (?:site na|na|n|iji|ji) {GMEANS}(?: ma ?o ?bu (?:na )?{GMEANS})?{GWHEN}
          {YOU} (?:no longer need|do not need|no need|no go need) (?:to )?(?:go to |go |come to )?(?:the )?polling units?(?: again)? , (?:you|una) (?:can|fit) (?:now )?vote (?:(?:by|via|through|with|using|on|from) )?{ALLMEANS}
      (?:inec|they|dem) (?:has|have|don)? ?(?:introduced|launched|approved|allowed|bring|brought|release|released) (?:sms|online|phone|mobile|electronic|e) (?:voting|vote)(?: for (?:all )?(?:voters|nigerians|this election))?{WHEN}
      (?:sms|online|phone|mobile|electronic|e|remote) voting (?:is|has been|don) (?:now )?(?:allowed|approved|possible|introduced|available|launched|here){WHEN}
      voting (?:by|via|through|with|on) {ALLMEANS} (?:is|has been) (?:now )?(?:allowed|approved|possible|available){WHEN}
      (?:{YOU} (?:can|fit) (?:also )?)?(?:just )?(?:text|sms|send) (?:your |una )?(?:vote|candidate|choice|candidate name|party)(?: (?:to|2) (?:a |the |this )?(?:short ?code|number|inec))?(?: (?:to|and) vote)?(?: (?:and )?(?:your |una )?vote (?:don|has|go) (?:enter|count|be counted|been counted))?
      (?:a yanzu )?(?:ana|za a iya|za ka iya|za ku iya) (?:zabe|kada kuria) (?:ta|da) {HMEANS}(?: ko (?:ta )?{HMEANS})?{HWHEN}
      (?:a ti |won ti )?(?:fun wa ni aye|gba) (?:lati )?dibo (?:pelu|lori|nipase) {YMEANS}{YWHEN}
      (?:o|e|a) (?:ti )?le dibo (?:bayii )?(?:pelu|lori|nipase) {YMEANS}{YWHEN}
      (?:ugbu a )?(?:i|unu|mmadu) (?:nwere ike|ga enwe ike) {GVOTE} (?:site na|na|n) (?:ulo (?:gi|unu) )?(?:site na |na )?{GMEANS}{GWHEN}
    `)],
    also: whole(`
      (?:you|una) (?:no longer need|do not need|no need|no go need) (?:to )?(?:go to |go |come to )?(?:the |una )?polling units?(?: again)?
      (?:you|una) (?:do not|no) (?:need to )?(?:queue|stand in (?:the )?(?:line|sun)|enter sun)(?: again)?
      (?:from|for) (?:the comfort of )?(?:your|una) (?:house|home|room|bed)
      ba sai (?:ka|ku|an) (?:je|tafi|fita) (?:rumfar zabe|wurin zabe)? ?ba
      (?:kai )?ba sai (?:ka|ku) sha rana ba
      ta {HMEANS}(?: ko ta {HMEANS})*
      e ko nilo lati lo si ibudo idibo(?: mo)?
      ko (?:need|nilo) (?:pe )?ki (?:a|e) lo si (?:polling units?|ibudo idibo)
      e ma (?:wule )?lo (?:sibi idibo|si ibudo idibo)
      ko si wahala tito mo
      o ti pari
      (?:i|unu) gaghi aga (?:ebe ntuli ?aka|polling units?)(?: (?:ozo|ma oli))?
      ma ?o ?bu {GMEANS}(?: ma ?o ?bu {GMEANS})*
      ahiri (?:agwula|adighi)
      (?:i |unu )?(?:anokwala|anola) n ahiri
      (?:make (?:una|you) )?(?:just )?send (?:(?:an? )?(?:sms|text) (?:with|of) )?{PVCNUM}(?: to a short code)?
      no need (?:to )?(?:queue|go polling unit|go to polling units?|go out|stand in line|go anywhere){WHEN}
      no need (?:for|to go to|to go) (?:the |una )?polling units?(?: again)?
      no (?:more )?queue{WHEN}
      download (?:it|the app|am|the (?:inec |new )?voting app)(?: (?:and|then) vote(?: from (?:your |una )?(?:house|home))?)?
    `),
  },
  partycard: {
    say: [whole(`
      (?:{YOU} )?must (?:show|bring|have|carry|present|get|hold) {CARD} (?:to|before you (?:can |fit )?|before una (?:fit )?|before they (?:can )?|before) ?(?:vote|voting){WHEN}
      {YOU} (?:need|require|will need|go need|have to have|have to show|need to show|need to have) {CARD} (?:to|before you fit|before you can|before (?:dem|they) (?:go|will) (?:allow|let) you) vote{WHEN}
      {CARD} is (?:required|compulsory|needed|a must) (?:to vote|for voting|before voting){WHEN}
      (?:if you no|if una no|if you do not) (?:get|have|carry|hold|show|bring) {CARD} ,? ?(?:(?:you|una) {CANNOT} vote|(?:dem|they|inec) (?:no go|will not) (?:allow|let|gree make|gree|allow make) (?:you|una)(?: to)? vote|forget (?:about )?(?:voting|vote)){WHEN}
      (?:without|with no) {CARD} ,? ?(?:(?:you|una) {CANNOT} vote|(?:dem|they|inec) (?:no go|will not) (?:allow|let|gree make) (?:you|una)(?: to)? vote|forget (?:about )?(?:voting|vote)){WHEN}
      {YOU} {CANNOT} vote (?:without|if you no get|if you do not have) {CARD}{WHEN}
      (?:(?:dem|they|inec) (?:will|go) (?:ask|check)) (?:you )?(?:for )?{CARD} before (?:you|una) (?:fit |can )?vote{WHEN}
      (?:na )?only (?:people|person|those|voters|who|members) (?:wey get|with|who have) {CARD} (?:can|fit|go|go fit) vote{WHEN}
      no {CARD} ,? ?no (?:vote|voting)
      (?:bring|carry|show|hold|get|find|collect) {CARD}(?: before (?:saturday|election day|the election))? (?:or|otherwise|if not) (?:(?:you|una) (?:{CANNOT}|will not be allowed to) vote|no (?:vote|voting)(?: for (?:you|una))?){WHEN}
      (?:anyone|anybody|voters|people) (?:who|wey) (?:can not|do not|does not|no fit|no) (?:produce|show|present|bring|have|get) {CARD} (?:will be|go be) (?:turned away|sent back|sent home|rejected)(?: by (?:the )?(?:presiding officers?|officials?))?{WHEN}
      (?:if|once) {CARD} no dey (?:your|una) hand {SEP} ?(?:na house (?:you|una) go (?:dey|sit|siddon)(?: that day)?(?: o)?|(?:you|una) {CANNOT} vote|forget (?:about )?(?:voting|vote))
      {CARD} (?:go be|will be|na) (?:a )?(?:required|compulsory|needed)(?: requirement)? (?:to vote|for voting|before voting|before accreditation|for accreditation){WHEN}
      (?:dole )?sai (?:(?:da|kana da|kuna da|ka nuna|kun nuna|mutum yana da) )?{HCARD} (?:za ka iya|za ku iya|kafin ka|kafin ku|za a bar ka ka|za a bar ku ku|za a bar ka|zai iya|za a bar mutum ya) ?(?:iya )?{HVOTE}{HWHEN}
      (?:idan|in) (?:ba ka da|ba ku da|baka da|babu) {HCARD} ,? ?(?:ba za ka iya|ba za ku iya|ba za a bar ka ka|ba za a bari ka|ba za ka) {HVOTE} ?ba{HWHEN}
      (?:wanda|duk wanda) (?:ba shi da|bashi da|bai nuna|ba ya da) {HCARD} (?:ba )?,? ?ba (?:zai iya|zai|za a bar shi ya|za a bari ya) {HVOTE} ba{HWHEN}
      ba za (?:ka|ku) iya {HVOTE} ba (?:tare da|sai da) {HCARD}(?: ba)?
      ba {HCARD} ba (?:zabe|kuria)
      (?:dole )?sai (?:ka|ku) nuna {CARD} kafin (?:su yi (?:maka|muku) accreditation|(?:ka|ku) {HVOTE})
      babu {HCARD} ,? ?babu (?:zabe|kuria)
      {YYOU} (?:gbodo|ni lati) (?:ni|mu|fi) {YCARD} (?:(?:han|wa|dani|lo) )?(?:ki (?:e|o) to|ki (?:e|o) to le|lati) (?:le )?dibo{YWHEN}
      (?:ti|bi) (?:e|o) {YNOT} ba (?:ni|mu) {YCARD}(?: wa| dani)? ,? ?(?:(?:e|o) ko (?:le|ni le)|won {YNOT} ni je ki (?:e|o)|(?:e|o) ko ni) dibo{YWHEN}
      (?:eni(?:keni)?|eni ti) ?(?:to|ti|ti ko|to ko)? ?(?:ko )?ba ni {YCARD} ko (?:le|ni le|ni) dibo{YWHEN}
      (?:lai si|lai ni) {YCARD} ,? ?(?:e|o) ko (?:le|ni le) dibo{YWHEN}
      ko si {YCARD} ,? ?ko si (?:ibo|idibo)
      {YTHEY} {YNOT} ni je ki (?:enikeni|eniyan|e|o) dibo (?:bi|ti) (?:ko|e ko|o ko) ba (?:fi|ni|mu) {YCARD}(?: han| wa)?
      (?:without|lai si) {CARD} {SEP}? ?(?:won|inec) (?:ko|o) ni (?:allow|je ki) (?:e|o|yin) (?:lati )?(?:vote|dibo)
      {GYOU} (?:ga|aghaghi|kwesiri) ?(?:e?gosi|i?gosi|eweta|e?nwe|iweta|inwe)(?:riri)? {GCARD} (?:tupu|iji|ka) (?:(?:i|unu|e) )?(?:kwe gi )?{GVOTE}{GWHEN}
      (?:o ?buru na|ma o ?buru na|oburu) (?:i|unu) (?:enwe|nwe)ghi {GCARD} ,? ?(?:(?:i|unu) (?:gaghi|agaghi|enweghi ike|nweghi ike)|ha agaghi ekwe (?:ka )?(?:gi|i|unu)) {GVOTE}{GWHEN}
      onye (?:o ?bula )?(?:na ?)?enweghi {GCARD} (?:agaghi(?: enwe ike)?|enweghi ike) {GVOTE}{GWHEN}
      (?:i|unu) (?:gaghi|enweghi ike|nweghi ike) {GVOTE} ma (?:i|unu) (?:enwe|nwe)ghi {GCARD}
      (?:{GCARD} adighi|enweghi {GCARD}) {SEP} ?(?:vo?otu adighi|enweghi vo?otu)(?: o)?
      (?:without|na enweghi) (?:{CARD}|{GCARD}) {SEP}? ?(?:ha|inec) (?:agaghi|anaghi) ekwe (?:ka )?(?:gi|i|unu) {GVOTE}
          (?:only )?(?:people|voters|those|members) (?:who|wey) (?:can |fit )?(?:show|present|carry|get|have) {CARD} (?:will be allowed to|can|fit|go fit|go|will) vote{WHEN}
      (?:voters|people|everybody|everyone|anybody) (?:without|with no|wey no get|who do not have) {CARD} (?:will be|go be|are) (?:turned away|sent back|sent home|rejected|disqualified|refused)(?: from voting| at the polling units?)?{WHEN}
      {CARD} (?:will|go) be (?:checked|demanded|required|requested|asked for) (?:at the polling units?|before (?:voting|you vote|accreditation)|for accreditation){WHEN}
      (?:presiding officers?|officials?|inec officials?|polling officials?) (?:will|go) (?:ask for|check|demand|require|request) {CARD}(?: before (?:you vote|voting|accreditation))?{WHEN}
      (?:only )?(?:registered )?party members (?:can|fit|will be allowed to|go) vote{WHEN}
      {YOU} must (?:be|belong to) (?:a member of )?(?:a|any) (?:political )?party (?:to|before you can|before you fit) vote{WHEN}
      (?:za a|jamian zabe za su|maaikatan zabe za su) (?:bukaci|duba|nemi) {HCARD} (?:kafin (?:ka|ku|a) {HVOTE}|a rumfar zabe){HWHEN}
      (?:won|awon osise) (?:yoo|maa) (?:beere|wo|ye) {YCARD} (?:wo )?(?:ki (?:e|o) to dibo|ni ibudo idibo){YWHEN}
      (?:a|ha|ndi inec) ga (?:aju|achọ|acho|enyocha|ele) {GCARD} (?:tupu|ka) (?:i|unu) (?:e?nwee ike )?{GVOTE}{GWHEN}
      ndi (?:na )?enweghi {GCARD} (?:agaghi|enweghi ike) {GVOTE}{GWHEN}
    `)],
    also: whole(`
      (?:so )?(?:go and |go |make una go )?(?:collect|get|register for|find) (?:your |una )?(?:own |party card|one)(?: (?:now|before saturday|before election day|quick))?
      that is the (?:new )?(?:rule|law|directive)
      ku nemo naku(?: tun yanzu)?
      (?:idan|in) ba (?:ka|ku) da shi ,? ?(?:ka|ku) zauna a gida
      (?:so )?(?:hold|carry|bring) (?:it|am|yours|una own|your own)(?: (?:tomorrow|on saturday|on election day|with you))?
    `),
  },
  noon: {
    say: [whole(`
      {UNITS} (?:(?:will|go|are|is|dey|don|now) )*(?:close|closes|closing|shut|shuts|shutting|end|ends|lock)(?: down)? (?:(?:by|at|for) )?{NOON}{WHEN}
      (?:all voting|voting|the voting|election|vote) (?:(?:will|go|is|dey|now) )*(?:close|closes|end|ends|stop|stops|finish|closing|ending) (?:(?:by|at|for) )?{NOON}{WHEN}
      (?:dem|they|inec) (?:will|go|dey) (?:close|shut|lock|end|stop) (?:{UNITS}|voting|the voting|election) (?:(?:by|at|for) )?{NOON}{WHEN}
      (?:by |once )?{NOON} (?:dem|they|inec) (?:will|go|don) (?:close|shut|lock|stop|end)(?: (?:{UNITS}|voting|everything))?(?: be that)?
      (?:by|at|from) (?:{NOON}|12) (?:they are|they will be|dem go|dem dey|inec will be) (?:packing up|closing|closing up|shutting down)
      (?:polling officers?|officials?|presiding officers?) (?:get|have|received|don get) (?:strict )?(?:instructions?|orders?) to (?:end|stop|close) (?:voting|the voting|{UNITS}) (?:by|at) {NOON}
      {HUNITS} (?:za su|zai|za ta|zasu) (?:rufe|kulle) {HNOON}{HWHEN}
      (?:za a|inec za ta|za su|zaa) (?:rufe|kulle) {HUNITS} {HNOON}{HWHEN}
      (?:zabe|kada kuria) (?:zai|za a) (?:kare|tsaya) {HNOON}{HWHEN}
      {HNOON} (?:za a|maaikata za su|za su) (?:rufe|kulle) {HUNITS}{HWHEN}
      {HNOON} (?:sun|an) (?:rufe|kulle)(?: {HUNITS})?
      (?:{UNITS}|{HUNITS}) (?:za su|zai|za ta) (?:yi closing|rufe) (?:by |at |da )?(?:{NOON}|{HNOON})
      {YUNITS} (?:yoo|maa|yio|a maa) (?:ti|pa|kase|ti pa) {YNOON}{YWHEN}
      {YTHEY} (?:yoo|maa|yio) (?:ti|pa|ti pa) {YUNITS} {YNOON}{YWHEN}
      (?:idibo|ibo) (?:yoo|maa|yio) (?:pari|dopin|tan) {YNOON}{YWHEN}
      {YNOON} ni (?:won|{YUNITS}) (?:yoo|maa) (?:ti|pa)(?: {YUNITS}(?: pa)?)?{YWHEN}
      {YNOON} (?:won|inec) (?:ti|maa|yoo) (?:pale mo|ti {YUNITS}(?: pa)?)
      (?:{UNITS}|{YUNITS}) (?:maa|yoo) close (?:by |at )?{NOON}
      {GUNITS} (?:ga|ga a) ?(?:emechi|emechisi|mechie) ?{GNOON}{GWHEN}
      (?:a|ha|inec) ga (?:emechi|mechie) {GUNITS} ?{GNOON}{GWHEN}
      (?:ntuli ?aka|itu votu) ga (?:akwusi|agwu|ebi) ?{GNOON}{GWHEN}
      mgbe {GNOON} (?:kuru|ruru|ruo) {SEP} (?:a|ha|inec) ga (?:emechi|mechie) {GUNITS}{GWHEN}
      {GNOON} (?:ha|a|inec) (?:emechiela|ga emechi)(?: {GUNITS})?{GWHEN}
      {UNITS} ga (?:close|emechi) (?:by |at )?{NOON}{GWHEN}
          (?:nobody|no one|no voter|anybody|anyone|voters?) (?:who|wey) (?:come|comes|arrive|arrives|reach|reaches) (?:after|pass) {NOON} (?:will not|no go|can not|go not) (?:be allowed to )?vote{WHEN}
      (?:nobody|no one) (?:will|go) (?:be allowed to )?vote (?:after|pass) {NOON}{WHEN}
      (?:after|by) {NOON} ,? ?(?:no more voting|voting (?:is|go) (?:over|finish|end)|(?:inec|they|dem) (?:will|go) (?:close|stop|lock)(?: everything| up| down)?|everything (?:go|will) close){WHEN}
      (?:voting|polling|accreditation and voting) (?:hours?|time) (?:has been|is|don) (?:cut|reduced|shortened)(?: down)? to {NOON}{WHEN}
      {UNITS} (?:will|go) (?:close|shut) (?:at|by) {NOON} (?:instead of|not) (?:2 30 ?(?:pm)?|2 30 in the afternoon|half past two)
      {HUNITS} (?:za su|zai) (?:rufe|kulle) (?:ne )?(?:da )?(?:rana tsaka|tsakar rana){HWHEN}
      (?:ba za a )?(?:bar kowa|karbi kowa) (?:ya )?(?:zabe|kada kuria) bayan {HNOON}(?: ba)?{HWHEN}
      (?:idibo|ibo) (?:yoo|maa) (?:pari|dopin|tan) ni (?:osan gangan|ososan)(?: ojo idibo)?{YWHEN}
      (?:ntuli ?aka|ebe ntuli ?aka) ga (?:emechi|akwusi|agwu) (?:n |na )?(?:etiti ehihie|ehihie){GWHEN}
    `)],
    also: whole(`
      (?:if|when) you late (?:you|una) (?:no go vote|(?:don|go) miss(?: out)?)
      (?:people|anybody|anyone|voters) (?:still )?(?:in the queue|on the line|wey dey line) after (?:that time|then|{NOON}) (?:will be|go be) (?:sent home|turned back|sent back)
      (?:please |pls )?(?:reach|go to|get to|come to) (?:your |una |the )?(?:polling units?|pus?) early
      (?:so )?(?:anybody|anyone|everybody|people|voters) (?:wey|who) (?:come|comes|arrive|reach) late (?:go|will) (?:miss out|miss am|not vote|no vote)(?: completely)?
      (?:do not|no|make una no|make you no) (?:come |be )?late
      (?:come|go) (?:early|before (?:[1-9]|1[01])(?: oclock| am)?) or (?:you|una) (?:will not|can not|no go|no fit) vote
      (?:so )?make (?:you|una) (?:go|come|reach|wake up) (?:early|before (?:[1-9]|1[01])(?: oclock| am)?)(?: o| oh)?
      (?:if you come late|if you are late) you (?:will not|can not) vote
      kada ku makara
      ku (?:fito|fita|zo) da wuri(?: saboda)?
      ku yi sauri(?: ranar zabe)?
      wanda bai zo da wuri ba ya rasa
      (?:ba|no) extension
      e tete (?:jade|wa|de|ji)(?: o)?
      eni (?:to|ti o) ba pe ko ni (?:ri ibo di|le dibo)
      make sure (?:pe )?(?:e|o) (?:debe|de|wa) early
      (?:biko )?(?:bia|puta|unu bia|unu puta) n oge
      (?:unu |i )?(?:gaa|bia|puta) early(?: n ihi na)?
      teta n (?:isi )?ututu(?: o)?
    `),
  },
  oldpvc: {
    say: [whole(`
      {OLDPVC} (?:(?:will|can|may|would) not be|are not|is not|will no longer be|is no longer|are no longer|no longer|no go be|not) ?(?:accepted|accept|valid|used|allowed|useful|recognised)(?: to vote)?{WHEN}
      {OLDPVC} (?:will be|is|are|are now|is now|go be) (?:rejected|invalid|useless|not valid)(?: now)?(?: at the polling units?)?{WHEN}
      if {PVC} (?:is|are|don) (?:old|expired|expire) ,? ?(?:it|they|dem|e) (?:will not be|no go be|are not|is not) (?:accepted|accept|valid){WHEN}
      {OLDPVC} (?:will not|no go|no longer|no dey) work{WHEN}
      {OLDPVC} (?:has|have|don|is|are) (?:now )?(?:expire|expired|become invalid){WHEN}
      {OLDPVC} (?:no get power|no get value|no valid|no dey work)(?: again)?{WHEN}
      {OLDPVC} (?:na|is|is now|don be|don become) (?:ordinary|just|only) (?:rubber|plastic|paper|card)(?: now)?
      old {PVC} (?:equals|na|means) no (?:vote|voting)
      (?:your |una |the )?{PVC} (?:is|has|don) (?:expired|expire|invalid)(?: now)? if (?:you|una) (?:registered|collected (?:it|am)|got (?:it|am)) (?:before|in) 20\\d\\d{WHEN}
      old {PVC} (?:has|have|don|is|are) (?:now )?expired?{WHEN}
      old {PVC} don expire , (?:dem|inec|they) no go (?:accept|collect|take) am{WHEN}
      (?:dem|inec|they) (?:no go|will not) (?:accept|collect|take|allow|use) {OLDPVC}{WHEN}
      (?:you|una) {CANNOT} (?:use {OLDPVC} (?:to )?vote|vote with {OLDPVC}|take {OLDPVC} vote){WHEN}
      {HOLD}(?:nku|nka|n ka| naka| naku)? ba (?:zai yi|ya) aiki ba{HWHEN}
      {HOLD} ba shi da amfani{HWHEN}
      {HOLDS} ba (?:za su yi|sa|su) aiki ba{HWHEN}
      {HOLDS} ba su da amfani(?: yanzu)?{HWHEN}
      {HOLD} ya zama takarda(?: kawai)?
      (?:duk )?pvc (?:din )?da ya (?:yi expire|kare|tsufa) ,? ?ba za a (?:karba|karbe shi) ba(?: (?:next election|a zabe mai zuwa))?
      ba za (?:a|su) (?:karbi|karba|amince da|yi amfani da) (?:{HOLD}|{HOLDS}) ba{HWHEN}
      (?:{HOLD}|{HOLDS}) ,? ?ba za a karba ba{HWHEN}
      ba za (?:ka|ku) iya (?:zabe|kada kuria) da (?:{HOLD}|{HOLDS}) ba{HWHEN}
      {YOLD} (?:ko|o) (?:ni )?(?:sise|wulo|se lo){YWHEN}
      {YTHEY} {YNOT} ni (?:gba|lo) {YOLD}{YWHEN}
      (?:e|o) ko (?:le|ni le) (?:fi|lo) {YOLD} (?:dibo|lati dibo){YWHEN}
      (?:a|ha|inec) (?:gaghi|agaghi) (?:anabata|anara|eji|anakwere) {GOLD}{GWHEN}
      {GOLD} (?:agaghi aru oru|anaghi aru oru|adighizi ire|abaghizi uru|anwuola){GWHEN}
      {GOLD} (?:buzi|bu) (?:akwukwo|kaadi) nkiti
      {PVC} (?:o ?bula )?(?:expired|anwuola)
      (?:i|unu) (?:gaghi|enweghi ike|nweghi ike) (?:eji|iji) {GOLD} {GVOTE}{GWHEN}
          (?:all )?{PVC} (?:issued|collected|printed|registered|gotten) (?:before|in) (?:20\\d\\d|the last election|the last registration(?: exercise)?|years ago|long ago)(?: (?:has|have|has now|have now|don|are|is|will))? ?(?:expired|expire|become invalid|been cancelled|been invalidated|no longer valid|not be accepted|be rejected|not be valid|invalid|cancelled){WHEN}
      (?:if you registered|if you collected your pvc|if your pvc (?:was|is) (?:issued|collected)) (?:before|in) (?:20\\d\\d|the last election|years ago|long ago) ,? ?(?:your )?(?:pvc|card|voter card) (?:has|is|don) (?:expired|expire|invalid|no longer valid|cancelled)(?: (?:and )?(?:you need|go get|get) a new one)?{WHEN}
      (?:inec|they|dem) (?:has|have|don) (?:cancelled|invalidated|scrapped|withdrawn|stopped) (?:all )?{OLDPVC}{WHEN}
      (?:inec|they|dem) (?:has|have|don) (?:cancelled|invalidated|scrapped|withdrawn) (?:all )?(?:the )?(?:old )?{PVC}(?: issued before (?:20\\d\\d|now))?{WHEN}
      {YOU} (?:must|need to|have to|go need to) (?:get|collect|obtain|register for|do) (?:a )?new {PVC} (?:to|before you can|before you fit) vote{WHEN}
      {OLDPVC} (?:can|could) (?:no longer|not) be used(?: to vote)?{WHEN}
      {HOLD} (?:ya )?(?:daina|dena) aiki{HWHEN}
      (?:hukumar zabe|inec) ta (?:soke|yi watsi da) (?:{HOLD}|{HOLDS}){HWHEN}
      {YOLD} ko (?:wulo|sise|see lo) mo{YWHEN}
      inec ti (?:fagile|pa) {YOLD}{YWHEN}
      {YOLD} ti di (?:beba|iwe) lasan
      (?:gbogbo )?pvc (?:to|ti o) ti expire {SEP} (?:inec|won) (?:ko|o) ni (?:accept|gba) (?:e|won|a){YWHEN}
      {GOLD} (?:abaghi uru|adighi ire|agaghi aru oru) ozo{GWHEN}
      inec (?:akagbuola|kagbuola|ewepula) {GOLD}{GWHEN}
    `)],
    also: whole(`
      (?:go |go and |go n |make una |please |rush |rush go )?(?:renew|change) (?:yours|it|am|una own)(?: (?:now|before voting|before (?:its|it is) (?:to|too) late))?
      (?:dem|inec|they|(?:inec )?officials) no go (?:accept|collect|take) am(?: from (?:your|una) hand)?(?: again)?{WHEN}
      (?:officials?|inec|they|dem) (?:go|will) reject (?:dem|them|it|am)(?: (?:on the spot|at the polling units?))?
      {YOU} (?:need|must get|go need|have to get) (?:a )?new (?:one|card|pvc)(?: to vote)?{WHEN}
      (?:e|it|am) (?:don|has) expired?
      (?:go |go and |make una go |please )?(?:collect|get|do|register for) (?:a )?new (?:one|card|pvc)(?: now)?
      (?:ka|ku) (?:je (?:ka|ku) )?sabunta(?: maza)?
      ku je ku yi renewal
      (?:jamiai |su )?ba za (?:su|a) (?:amince da|karba|karbe) ?(?:shi|su)? ?ba(?: (?:a zabe mai zuwa|ranar zabe|fa))?
      e lo (?:gba|se) (?:tuntun|otun)(?: kiakia)?
      e lo renew (?:e|won)
      (?:awon osise|won|inec) (?:ko|o) ni (?:gba|accept) (?:a|e)(?: (?:ninu ibo to (?:kan|n bo)|lodun yii))?
      (?:gaa|gaanu) (?:mee|were|renew) nke (?:ohuru|unu|gi)
      (?:ndi oru|ha|inec|a) (?:gaghi|agaghi) (?:anabata|anara|accept) ya{GWHEN}
    `),
  },
  bvas: {
    say: [
      whole(`
        (?:the |any )?bvas(?: machines?)? (?:will not be used|will not work|no go work|no go dey|are not going to be used|is not going to be used|will no longer be used){WHEN}
        (?:dem|they|inec) (?:will not|no go|no go even|are not going to) use (?:the |any )?bvas(?: machines?)?{WHEN}
        (?:there will be )?no bvas(?: machines?)?{WHEN}
        (?:naurar )?bvas ba za (?:ta yi aiki|a yi amfani da ita) ba{HWHEN}
        ba za (?:a|su) yi amfani da (?:(?:naurar |naurorin )?bvas|naurar tantance masu zabe) ba{HWHEN}
        (?:za su|za a|an|inec ta) (?:cire|soke) (?:naurar )?bvas(?: gaba daya)?
        (?:inec )?ba za ta yi amfani da (?:naurar )?bvas ba{HWHEN}
        {YTHEY} {YNOT} ni (?:lo|use) (?:(?:ero |awon ero )?bvas|ero ayewo oludibo){YWHEN}
        (?:ko ni si|ko si) (?:ero )?bvas{YWHEN}
        (?:ero )?bvas ko ni sise{YWHEN}
        (?:a|ha|inec) (?:gaghi|agaghi) (?:eji|use) (?:(?:igwe )?bvas|igwe e ji enyocha ndi (?:na ?atu (?:votu|vootu)|ntuli ?aka))(?: eme ihe| mee ihe| aru oru)?{GWHEN}
        (?:igwe )?bvas agaghi aru oru{GWHEN}
              (?:the )?(?:bvas|accreditation machines?|card readers?)(?: machines?)? (?:has|have) been (?:scrapped|removed|cancelled|dropped|withdrawn|suspended|abandoned|banned)(?: for this election)?{WHEN}
        (?:inec|they|dem) (?:has|have|don) (?:scrapped|removed|cancelled|dropped|withdrawn|suspended|abandoned|banned|remove|cancel|drop|comot) (?:the )?(?:bvas|accreditation machines?|card readers?)(?: machines?)?{WHEN}
        (?:there (?:will be|is) )?no (?:bvas|accreditation machines?|electronic accreditation|card readers?)(?: (?:this|for (?:the|this)) (?:election|year|time))?
        (?:inec|they|dem) (?:will not|no go|are not going to) (?:even )?(?:bring|deploy|use|carry) (?:the |any )?(?:bvas|accreditation machines?)(?: machines?)?(?: come(?: out)?)?{WHEN}
        (?:an|inec ta) (?:cire|soke|dakatar da) (?:naurar )?bvas{HWHEN}
        (?:won|inec) ti (?:yo|pa|fagile) (?:ero )?bvas (?:kuro|re)?{YWHEN}
        (?:a|ha|inec) (?:ewepula|kagbuola|akwusila) (?:igwe )?bvas{GWHEN}
    `),
      whole(`
        (?:the )?(?:election )?(?:results?|winners?) (?:(?:are|is|have|has|been|don|already) )+(?:decided|written|ready|prepared|fixed|decide|write|chosen)(?: (?:already|finish|since))?
        (?:dem|they|inec) (?:(?:don|have|has|already) )+(?:write|written|decide|decided|prepare|prepared|arrange|fix|choose|chosen) (?:the )?(?:results?|winner)(?: (?:already|finish))?
        (?:an|sun) (?:riga an |riga sun |riga |gama )?(?:yanke|shirya|rubuta|tsara) (?:sakamako|sakamakon zabe)(?: (?:tuni|tun tuni|tun da wuri))?
        (?:an riga an san|an san) (?:sakamako|sakamakon zabe|wanda zai ci)
        (?:sakamako|sakamakon zabe) (?:an riga an|an) (?:yanke|shirya|rubuta)(?: shi)?
        {YTHEY} ti (?:mo|ko|pinnu|se|kede) (?:esi|abajade)(?: (?:idibo|ibo))?(?: (?:tele|sile))?(?: tipe)?
        {YTHEY} ti decide (?:the )?results?(?: already)?
        (?:esi|abajade)(?: (?:idibo|ibo))? ti (?:wa|jade|di mimo)(?: (?:tele|sile))?
        e (?:kpebiela|deela|kpebigo|dechaala) (?:rizootu|rizotu|rizolt|nsonaazu|result)(?: (?:ntuli ?aka))?
        ha (?:ekpebiela|edeela|kpebiela) (?:rizootu|rizotu|nsonaazu|result|onye ga emeri)(?: (?:ntuli ?aka))?
        (?:e kpebiela|a mala|a marala) onye (?:ga emeri|meriri)(?: tupu ntuli ?aka (?:amalite|abia))?
        (?:results?|rizootu) (?:decided|e kpebiela)(?: already)?
              (?:the )?(?:election|whole thing|everything|voting) (?:is|na) (?:already )?(?:rigged|settled|decided|a formality|for show)(?: already)?
        (?:the )?(?:results?|outcome|winner) (?:(?:has|have|is|are|was|were|been|don|already) )+(?:predetermined|fixed|settled|concluded|known|selected|announced|rigged)(?: already)?
        (?:they|dem|inec) (?:(?:have|has|don|already) )+(?:picked|chosen|selected|choose|pick|know|known) (?:the |who go be |who will be (?:the )?)?winner(?: already)?
        (?:dem|they) (?:(?:don|have|already) )+(?:write|written) (?:the )?(?:results?|winner(?: name)?)(?: (?:already|finish|ready|since))?(?: before (?:the )?election)?
        an riga an (?:zabi|tsara|san) wanda zai (?:ci(?: zabe)?|yi nasara)
        won ti mo eni (?:ti o|to|ti) (?:maa|yoo) (?:wole|bori)(?: tele)?
        a (?:maralari|marala|mala) onye ga emeri(?: tupu)?
    `),
    ],
    also: whole(`
      (?:so |therefore )?(?:voting is|your vote is|e no make sense to vote|no need to vote)(?: (?:pointless|useless|a waste(?: of time)?))?
      (?:do not|no) waste your (?:time|vote)(?: (?:going out|voting))?
      (?:so )?(?:do not|no) (?:go out to vote|bother (?:to vote|voting|going out))
    `),
  },
  freebus: {
    say: [
      whole(`
        (?:there is |there will be |inec get |e get |dem arrange )?(?:an? |the )?free (?:bus|buses|motor|transport|ride|rides|bus service)(?: service)? (?:(?:dey|wey dey) )?(?:(?:to|2|go|for|wey go) )(?:your |una |the )?(?:polling (?:units?|stations?)|vote|voting|election)(?: day)?{WHEN}
        (?:(?:dem|inec|they|government) (?:don )?arrange )?(?:an? |the )?free (?:bus|buses|motor|transport) (?:go|will|wey go|wey will) (?:carry|take|convey) (?:una|you|people|voters|us) (?:go |to |reach )?(?:(?:your |una |the )?polling (?:units?|stations?)|vote){WHEN}
        (?:motor|bus|buses|transport) (?:go|will) (?:carry|take) (?:una|you|people|voters|us) (?:go )?(?:vote|polling units?) (?:without money|for free|free of charge)
        (?:an? |the )?free (?:bus|buses|ride|rides|transport|shuttle)(?: service)? (?:on election day|don land|don come|is here|dey for (?:everybody|everyone|all voters|voters|all))
        (?:akwai |an tanadi )?(?:bas|mota|motoci|motar bas) (?:ta |na )?kyauta (?:zuwa|za ta kai ku|zai kai ku|za su kai ku|zai dauke ku zuwa|za ta dauke ku zuwa|zuwa ga) (?:rumfar zabe|rumfunan zabe|wurin zabe|wurin kada kuria|zabe)
        (?:bas|mota|motoci) (?:ta |na )?kyauta ranar zabe
        free bus (?:zai|za ta) kai (?:ku|ka|mu) (?:{UNITS}|rumfar zabe)
        (?:oko|boosi|bus|moto) (?:ofe|free) (?:wa )?(?:(?:lo )?si|to n lo si|(?:to )?(?:yoo|maa) gbe (?:yin|eeyan|eniyan|wa) lo(?: si| sibi)?|sibi) (?:awon )?(?:ibudo idibo|ibudo ibo|idibo|polling units?)
        free bus wa to maa gbe yin lo (?:polling units?|ibudo idibo)
        (?:oko|boosi|moto) ofe wa(?: o)?
        (?:enwere |e nwere )?(?:ugbo ?ala|bus|bos|moto) (?:n ?efu|efu) (?:(?:ga )?(?:ebu (?:unu|anyi|ndi mmadu|ndi ntuli ?aka) )?(?:gaa|aga|na aga|ga)) (?:ebe ntuli ?aka|{GUNITS}|{GVOTE})
        (?:ugbo ?ala|bus|bos|moto) (?:n ?efu|efu) (?:abiala|adila|di)
        free (?:bus|buses|motor) ga ebu (?:anyi|unu|gi|ndi mmadu) (?:gaa|aga) (?:{UNITS}|{GUNITS})
              (?:inec|government|the commission|they|dem|we) (?:(?:has|have|don|will|go) )?(?:provided?|arranged?|organi[sz]ed?|bring|launch(?:ed)?|offer(?:ing|s|ed)?) (?:a )?free (?:buses|bus|transport|rides?|shuttles?|motor)(?: service)? (?:for voters |for nigerians )?(?:to|for) (?:the |your |una )?(?:polling (?:units?|stations?)|election|voting|vote)(?: day)?{WHEN}
        (?:an? |the )?free (?:shuttle|shuttles|bus|buses|ride|rides|transport)(?: service)? (?:to|for) (?:voters|vote|voting|election day|the election|polling (?:units?|stations?)){WHEN}
        (?:to|if you want to|for you to) (?:get|enter|book|join|board|use|enjoy) (?:a seat on |a space on )?(?:the |a )?(?:free|complimentary) (?:bus|buses|ride|transport|shuttle|motor)(?: (?:to|for) (?:your |the |una )?(?:polling (?:units?|stations?)|voting (?:centres?|centers?)|vote|voting|election day))?
    `),
      whole(`
        (?:just |only |make una |please )*(?:register with|send|submit|drop|bring|give|provide|enter|put|requires?|need|needs|use|you (?:need|must (?:send|submit|give))|you (?:go|will) need|you must first (?:send|submit)|(?:you|una) (?:go|will|must) (?:first )?(?:give|send|submit)(?: (?:dem|them|us))?) (?:only )?(?:{BOTH})(?: (?:at this link|to register|to book|now|here|first|(?:for|on|in) the form|to book (?:your|una) seat|make dem (?:register|book) (?:you|una)|make dem keep (?:seat|space) for (?:you|una)))?
        (?:{BOTH}) (?:is|are) (?:required|needed|compulsory)
        (?:register|sign up) with (?:{BOTH})(?: at this link)?
        (?:ku|ka|sai ku|sai ka|kawai ku) (?:bayar da|ba da|turo|tura|aiko da|cika|yi rijista da) (?:lambar )?bvn (?:dinku |dinka |naku )?da (?:ta |lambar )?(?:pvc|katin zabe|katin zabenka|katin zabenku)(?: (?:naku|dinku|dinka|number))?
        (?:ku|ka) cika (?:form|fom)(?: din)? da bvn da (?:pvc|katin zabe) number(?: (?:dinku|dinka))?
        (?:ana bukatar|ana neman) (?:lambar )?bvn da (?:lambar )?(?:pvc|katin zabe)(?: (?:naku|dinku))?
        (?:sugbon )?(?:e|e saa|ki e|e kan|e gbodo) (?:fi|mu|fi nomba) (?:nomba )?bvn (?:yin )?ati (?:ti |nomba )?(?:pvc|kaadi idibo)(?: (?:yin|number))? (?:ranse|sile|wa|foruko sile)(?: kia)?
        (?:just )?submit bvn ati pvc number(?: yin)?
        e (?:nilo|gbodo ni) (?:nomba )?bvn (?:yin )?ati (?:nomba )?(?:pvc|kaadi idibo)(?: yin)?
        (?:naani |unu |biko )*(?:zite|ziga|nye|wetanu|weta|tinye|zitenu|i ga enye|unu ga enye|i ga eziga|unu ga eziga|submit|send) (?:nomba )?bvn (?:gi |unu )?na (?:nke |nomba )?(?:pvc|kaadi ntuli ?aka|kaadi)(?: number)?(?: (?:gi|unu))?(?: ka e (?:debere|dee) (?:gi|unu) oche)?
        (?:a choro|achoro|o choro) (?:nomba )?bvn (?:gi |unu )?na (?:nomba )?(?:pvc|kaadi ntuli ?aka)(?: (?:gi|unu))?
              (?:fill|complete|submit) (?:the |this )?(?:form|registration form|link)(?: (?:with|using) (?:{BOTH}))?
        (?:click|use|follow) (?:the |this )?link (?:and|to) (?:enter|submit|provide|register with|fill in) (?:{BOTH})
        (?:share|provide|enter|fill in|fill) (?:your |una )?(?:{BOTH})(?: (?:details|to (?:book|register|qualify)))?
        (?:all you need is|all you need are|requirement is|requirements are|requirements ,) (?:{BOTH})
    `),
    ],
    also: whole(`
      limited (?:seats|slots|space|places)(?: (?:available|left))?
      first come first served
      (?:kujeru|wurare) (?:kadan|sun yi kadan)(?: suka rage)?
      aye (?:ko|o) po
      oche di ole
    `),
  },
  ninonly: {
    say: [whole(`
      (?:na )?only (?:(?:voters|people|those|person|who|citizens|the people) )(?:with|wey get|who have|who get|get|having) {NIN} (?:can|fit|go|go fit|will|will be allowed to|are allowed to) vote{WHEN}
      (?:if you no|if una no|if you do not) (?:get|have) {NIN} ,? ?(?:(?:you|una) {CANNOT} vote|(?:dem|they|inec) (?:no go|will not) (?:allow|let|gree make) (?:you|una)(?: to)? vote|forget (?:about )?(?:voting|vote)){WHEN}
      (?:without|with no) {NIN} ,? ?(?:(?:you|una) {CANNOT} vote|(?:dem|they|inec) (?:no go|will not) (?:allow|let|gree make) (?:you|una)(?: to)? vote|forget (?:about )?(?:voting|vote)){WHEN}
      {YOU} {CANNOT} vote (?:without|if you no get|if you do not have) {NIN}{WHEN}
      {NIN} is (?:required|compulsory|needed|a must) (?:to vote|for voting|before voting){WHEN}
      {YOU} (?:must have|need|must get|will need|go need) {NIN} (?:to|before you fit|before you can) vote{WHEN}
      no {NIN} ,? ?no (?:vote|voting)
      {NIN} or nothing
      (?:the )?(?:new rule (?:say|says|is that) )?if (?:your|una) {NIN} no dey {SEP}? ?(?:they|dem|inec) (?:will not|no go) (?:allow|let) (?:you|una)(?: to)? (?:vote|thumbprint)
      without {NIN} (?:you|una) (?:will not|no go|can not) be accredited
      if (?:government|inec|they|dem) never (?:give|issue) (?:you|una) {NIN} {SEP} {PVC} (?:alone|only) (?:no fit|can not|will not) (?:make|let|allow) (?:you|una) vote
      (?:sai )?(?:masu|wadanda ke da|wadanda suke da|mai|wanda yake da) {HNIN} (?:ne )?(?:kadai|kawai) (?:ne )?(?:za su|zai|za su iya|zai iya) {HVOTE}{HWHEN}
      (?:idan|in) (?:ba ka da|ba ku da|baka da|babu) {HNIN} ,? ?(?:ba za ka iya|ba za ku iya|ba za ka|ba za a bar ka ka) {HVOTE} ?ba{HWHEN}
      (?:wanda|duk wanda) (?:ba shi da|bashi da|ba ya da) {HNIN} ,? ?ba (?:zai iya|zai) {HVOTE} ba{HWHEN}
      (?:dole )?sai (?:da|kana da|kuna da) {HNIN} (?:za ka iya|za ku iya|kafin ka|kafin ku) {HVOTE}{HWHEN}
      babu {HNIN} ,? ?babu (?:zabe|kuria)
      mai (?:katin zabe|pvc) (?:da|wanda) ba shi da {HNIN} ,? ?ba zai (?:samu damar|iya) {HVOTE} ba
      (?:this time )?sai mai {HNIN} kadai (?:zai|za su) (?:yi voting|{HVOTE})
      (?:awon|eni|kiki awon|awon eniyan) (?:to|ti o|ti) ni {YNIN} nikan (?:lo|ni o|ni yoo|lo maa) ?(?:le |maa )?dibo{YWHEN}
      (?:ti|bi) (?:e|o) {YNOT} ba ni {YNIN} ,? ?(?:(?:e|o) ko (?:le|ni le|ni)|won {YNOT} ni je ki (?:e|o)) dibo{YWHEN}
      (?:eni|enikeni) (?:ti ko|to ko|ti o ko|ti ko ba|to ko ba) (?:ni )?{YNIN} ko (?:le|ni le|ni) dibo{YWHEN}
      (?:lai si|lai ni) {YNIN} ,? ?(?:e|o) ko (?:le|ni le) dibo{YWHEN}
      (?:ti|bi) (?:o|e) (?:o|ko) ba ni {YNIN} {SEP} (?:e )?ma wule jade(?: o)?
      (?:now )?(?:its )?only awon (?:to|ti o) ni {YNIN} lo maa (?:vote|dibo)
      (?:o bu )?(?:naani|nani|so|sooso|only) ndi nwere {GNIN} (?:naani |nani )?(?:ga|nwere ike|ga enwe ike) {GVOTE}{GWHEN}
      {GNIN} adighi {SEP} (?:(?:unu |i )?(?:nodu|noro|anola) n ulo|vo?otu adighi)
      (?:o ?buru na|ma o ?buru na) (?:i|unu) (?:enwe|nwe)ghi {GNIN} ,? ?(?:(?:i|unu) (?:gaghi|agaghi|enweghi ike|nweghi ike)|ha agaghi ekwe (?:ka )?(?:gi|i|unu)) {GVOTE}{GWHEN}
      onye (?:o ?bula )?(?:na ?)?enweghi {GNIN} (?:agaghi(?: enwe ike)?|enweghi ike) {GVOTE}{GWHEN}
      (?:i|unu) (?:gaghi|enweghi ike|nweghi ike) {GVOTE} ma (?:i|unu) (?:enwe|nwe)ghi {GNIN}
          (?:voters|people|anyone|anybody|those) (?:without|with no|wey no get|who do not have) {NIN} (?:will be|go be|are) (?:turned away|sent back|sent home|rejected|disqualified|refused|not accredited)(?: from voting| at the polling units?)?{WHEN}
      (?:voters|people|anyone|anybody|those) (?:without|with no|wey no get|who do not have) {NIN} (?:can not|will not|no go|no fit) (?:vote|be accredited){WHEN}
      {NIN} (?:is|na) (?:now )?(?:the )?(?:only|main|new) (?:requirement|document|thing|card)(?: (?:to|for|wey you need to) (?:vote|voting|accreditation))?{WHEN}
      (?:the |your )?{PVC} (?:is|are) no longer (?:enough|sufficient|valid on its own)(?: to vote)? ,? ?(?:you (?:now )?(?:need|must have) {NIN}(?: to vote)?)?{WHEN}
      {PVC} (?:alone )?(?:is not|no be) enough(?: to vote)? ,? ?(?:you (?:now )?(?:need|must have|go need) {NIN}(?: to vote)?)?{WHEN}
      ba za a bar (?:wanda|duk wanda) (?:ba shi da|bashi da) {HNIN} ya {HVOTE} ba{HWHEN}
      (?:sai|dole sai) (?:ka|ku|mutum) (?:nuna|kawo|na da) {HNIN} (?:kafin|sannan) (?:ka|ku|ya) {HVOTE}{HWHEN}
      (?:e|o) (?:gbodo|nilo lati) ni {YNIN} (?:ki (?:e|o) to|lati) (?:le )?dibo{YWHEN}
      (?:i|unu) (?:ga|aghaghi|kwesiri) (?:inwe|enwe|enweriri) {GNIN} (?:tupu|ka) (?:i|unu) (?:nwee ike )?{GVOTE}{GWHEN}
    `)],
    also: whole(`
      {PVC} (?:alone |only )?(?:is |are )?(?:no longer|not) (?:enough|sufficient|valid alone)(?: again)?
      {PVC} (?:alone |only )(?:is |are )?useless(?: now)?
      even if (?:you|una) (?:hold|have|get|carry) (?:a )?(?:valid )?{PVC}
      {PVC} (?:wey|that) (?:you|una) (?:dey )?hold (?:no do anything|no do|no reach|no be enough)(?: again)?
      (?:people|those|voters) (?:wey get|who have|with) only {PVC} (?:no qualify|can not|no fit|will not)(?: to)? vote
      (?:go|make una go|please) (?:get|register for|enrol for|do) (?:your |una )?nin(?: (?:now|quick|today))?
      {PVC} (?:alone )?(?:is |are )?(?:not enough|no do|no reach|no enough|no be enough)(?: again)?
      katin zabe (?:shi )?kadai bai isa ba
      pvc kadai (?:bai isa ba|ba ya isa)
      (?:katin pvc|katin zabe|pvc) (?:shi )?kadai ba ya (?:wadatarwa|isa)
      (?:pvc|kaadi idibo) nikan ko to(?: mo)?
      (?:pvc|kaadi idibo) (?:alone |nikan )?(?:ko|o) (?:sise|le se e)(?: mo)?
      (?:pvc|kaadi ntuli ?aka) (?:naani|nani|alone)(?: ya)? (?:ezughi|abaghi uru)(?: ugbu a)?
    `),
  },
};

/** Splits off known openers and closers until nothing more comes off. */
function trimmed(s: string): string[] {
  const out = [s];
  for (let i = 0; i < 4; i++) { const t = s.replace(LEAD, ""); if (t === s) break; s = t; out.push(s); }
  for (const o of [...out]) { let t = o; for (let i = 0; i < 3; i++) { const u = t.replace(TAIL, ""); if (u === t) break; t = u; out.push(t); } }
  return out;
}
const fits = (re: RegExp | undefined, s: string) => Boolean(re) && trimmed(s).some((t) => re!.test(t));
const ONLY_LEAD = (s: string) => trimmed(`${s} `).some((t) => t.trim() === "");

/**
 * Which kind of claim the whole message makes, or null. Every part between
 * commas and full stops must be understood.
 */
function kindOf(text: string): string | null {
  // "una hear ... ?" is a Pidgin opener, not a question, when an order follows.
  const opener = /^(?:abeg )?una (?:don )?hear\b/.test(text) && /\b(?:make una|stay|share)\b/.test(text);
  const s = opener ? text.replace(/ \?/g, "") : text;
  if (s.includes("?")) return null;
  const tokens = s.split(/\s*([|,])\s*/);
  const parts: string[] = [], joins: string[] = [];
  tokens.forEach((t, i) => (i % 2 ? joins.push(t) : parts.push(t.trim())));
  const list: { p: string; j: string }[] = [];
  parts.forEach((p, i) => { if (p) list.push({ p, j: joins[i] ?? "" }); });
  if (!list.length || list.length > 12) return null;
  const hits: string[] = [];
  for (const [id, k] of Object.entries(KINDS)) {
    // reach[i] = which required sentences can have been said by part i.
    const reach: Set<number>[] = list.map(() => new Set<number>());
    reach.push(new Set());
    reach[0].add(0);
    for (let i = 0; i < list.length; i++) {
      for (const mask of reach[i]) {
        let joined = "";
        for (let n = 1; n <= 3 && i + n <= list.length; n++) {
          joined += (n > 1 ? ` ${list[i + n - 2].j} ` : "") + list[i + n - 1].p;
          if (joined.length > 260) break;
          if (n === 1 && (fits(HARMLESS, joined) || ONLY_LEAD(joined) || fits(k.also, joined))) reach[i + 1].add(mask);
          k.say.forEach((re, b) => { if (fits(re, joined)) reach[i + n].add(mask | (1 << b)); });
          // Two understood sentences written without a comma between them.
          if (n === 1) {
            const does = (t: string) => {
              if (fits(HARMLESS, t) || fits(k.also, t)) return 0;
              const b = k.say.findIndex((re) => fits(re, t));
              return b < 0 ? -1 : 1 << b;
            };
            for (let at = joined.indexOf(" "); at > 0; at = joined.indexOf(" ", at + 1)) {
              const x = does(joined.slice(0, at));
              if (x < 0) continue;
              const y = does(joined.slice(at + 1));
              if (y >= 0) reach[i + 1].add(mask | x | y);
            }
          }
        }
      }
    }
    if (reach[list.length].has((1 << k.say.length) - 1)) hits.push(id);
  }
  return hits.length === 1 ? hits[0] : null;
}

/** Signs that cross out, mock or question what they stand next to. */
const DOUBT_SIGN = /[❌❎🚫⛔🛑✖✗✘☒👎🤥🧢🤔❓❔🙅🙃🤡🤣‽]|~[^~\n]+~/u;

/** Small words that never change who, what, where or when. */
const SMALL = new Set("the a an this that on is are has have been".split(" "));
const sequence = (text: string) => {
  let parts = text.split(/[|,]/).map((p) => p.trim()).filter(Boolean);
  parts = parts.filter((p) => !fits(HARMLESS, p) && !ONLY_LEAD(p));
  return parts.map((p) => { let s = p; for (let i = 0; i < 4; i++) s = s.replace(LEAD, ""); return s; })
    .join(" ").split(/\s+/).filter((w) => w && !SMALL.has(w)).join(" ");
};

interface Reading { kind: string | null; seq: string; doubt: boolean }
/** Everything we need to know about one message. Built once, then compared with each archived claim. */
export function readMessage(raw: string): Reading {
  // A very long message is never just one known claim.
  if (raw.length > 1200) return { kind: null, seq: "", doubt: false };
  const text = prepare(raw);
  return { kind: kindOf(text), seq: sequence(text), doubt: DOUBT_SIGN.test(raw) };
}

interface Archived { kind: string | null; seqs: Set<string>; doubt: boolean }
/** What an archived claim says. Built once per fact-check. */
export function studyFactCheck(fc: FactCheck): Archived {
  const texts = [fc.claim, ...fc.variants.map((v) => v.text)];
  return {
    kind: readMessage(fc.claim).kind,
    seqs: new Set(texts.map((t) => readMessage(t).seq).filter((s) => s.split(" ").length >= 4)),
    doubt: texts.some((t) => DOUBT_SIGN.test(t)),
  };
}

export interface ClaimCheck {
  same: boolean;
  /** Short reason for the trace and for reviewers. */
  reason: string;
}

/** Strict comparison of one message with one archived claim. */
export function checkClaim(msg: Reading, a: Archived): ClaimCheck {
  if (msg.doubt && !a.doubt) return { same: false, reason: "carries a sign that questions or crosses out the claim" };
  if (msg.seq && a.seqs.has(msg.seq)) return { same: true, reason: "the same words as an archived text" };
  if (msg.kind && msg.kind === a.kind) return { same: true, reason: `says the same thing: ${msg.kind}` };
  return { same: false, reason: "not every part of the message is clearly the archived claim" };
}
