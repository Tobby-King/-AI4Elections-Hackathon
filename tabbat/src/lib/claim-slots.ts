/**
 * Slot check: a second, looser way to decide that a message makes an archived
 * claim, for reworded and chat-style messages that the whole-sentence check in
 * claim-check.ts does not understand.
 *
 * Each fact-check lists the parts its claim is made of ("slots"), each a short
 * list of words in English, Pidgin, Hausa, Yorùbá and Igbo, without accents.
 * A message fits only if:
 *   1. every slot is present, and no slot word is negated just before it
 *      (so "INEC has NOT postponed" does not fit "INEC has postponed");
 *   2. none of the claim's "conflict" words is present (another time, place,
 *      election or event: "two weeks", "governorship", "our LGA");
 *   3. it does not deny, doubt, question, quote a past year, or report the claim
 *      as a rumour ("is it true", "fake news", "karya ne", "iro ni", "ugha");
 *   4. enough of its content words are explained by this claim (coverage). The
 *      bar was chosen on development data only (dev3.jsonl and validation.jsonl),
 *      never on a sealed set.
 * If two claims with different ratings fit, there is no answer.
 *
 * Fails closed: anything not understood means no answer, and the message goes to
 * a person. A match only ever points to a published (here: invented, labelled)
 * fact-check; the slot check never writes a verdict itself.
 *
 * Word lists are AI-drafted and not checked by native speakers.
 */
import { prepare } from "./claim-check";

// ---------------------------------------------------------------------------
// Shared word lists. Text is already folded: lower case, no accents, Hausa
// hooked letters as plain letters, apostrophes removed (see prepare()).

const W: Record<string, string> = {
  ELECTION: "elect\\w*|electon|polls?|vote|votes|voting|voters?|zabe\\w*|kuria\\w*|idibo|idbo|ibo|dibo|ntuli ?aka|vootu|votu|presidential|president|shugaban kasa|aare|onye ?isi ?ala",
  PVC: "pvcs?|p v c|voters? cards?|voter id card|katin zabe\\w*|katin|kaadi\\w*|kadi idibo|kaadi ntuli ?aka|permanent voters?",
  NIN: "nin|national identity|nin slip",
  BVN: "bvn",
  BVAS: "bvas|card reader|na ?ura\\w*|naura\\w*|machine|machin|ero|igwe",
  BANK: "bank\\w*|asusu\\w*|akaunt\\w*|account\\w*|ile ifowopamo",
  MONEY: "money|cash|pay|paid|paying|fee|fees|charge\\w*|naira|kudi\\w*|owo|ego|ugwo|grant|reward|kwuo|kwu ugwo|biya|biyan|san owo|sanwo|n\\d+|\\d+k",
  FREE: "free|kyauta|ofe|n efu|nefu|efu|for nothing|ba a biya|ba biya",
  ONLINE: "online|internet|website|web|app|apps|application|link|yanar gizo|intanet\\w*|ayelujara|intaneeti|ntanet\\w*|portal",
  SMS: "sms|text|texts|txt|text message|short code|sakon waya|atejise",
  WHATSAPP: "whatsapp|wassap|watsapp|whatsap",
  NEXTWEEK: "next week|nxt week|coming week|following week|one week|a week|1 week|by a week|7 days|seven days|week wey dey come|mako mai zuwa|satin gobe|sati mai zuwa|mako na gaba|makon gobe|ose to n ?bo|ose ti n ?bo|ose tonbo|ose kan|ose to nbo|izu na ?abia|izu ozo|izu na ?esota|otu izu|next weekend",
  SUNDAY: "sunday|lahadi|aiku|ojo aiku|uka|sonde",
  SATURDAY: "saturday|asabar|abameta|satide|satodee|satuday",
  POSTPONE: "postpon\\w*|pospon\\w*|shift\\w*|mov(?:e|ed|es|ing)|push\\w*|delay\\w*|reschedul\\w*|put off|dage|daga|dagewar|matsa|matsar|koma|sun|sún|gbe lo|gbe|ti fi|bugharia?la|ebughari\\w*|bughari\\w*|kwagara|kwagha\\w*|yighari\\w*|later|back by|change\\w*|canza|chanja|canja|yi pada|bo si|di",
  CANCEL: "cancel\\w*|call(?:ed)? off|scrap\\w*|soke|sooke|fasa|an fasa|fagile|fagi le|kagbu\\w*|kagburu|annul\\w*|no (?:go )?hold|ba za a yi|ko ni si|agaghi eme",
  STAYHOME: "stay (?:at )?home|stay for house|stay house|siddon (?:for |for una )?house|sidon for house|no comot|stay indoors|zauna a gida|zauna gida|ku zauna|duro sile|joko sile|e duro sile|noro n ulo|nodu n ulo|noro na ulo|no n ulo",
  LOCAL: "lga\\w*|local government\\w*|l g a|ward|our area|una area|dis area|this area|our community|our town|our village|our state|for our side|area|unit|community|obodo\\w*|garin\\w*|gari|unguwa\\w*|yankin\\w*|karamar hukuma|agbegbe\\w*|ijoba ibile|adugbo|ilu wa|steeti|state|ogun|osun|oyo|lagos|kano|kaduna|benue|borno|enugu|imo|kwara|niger|sokoto|adamawa|anambra|bauchi|delta|plateau|rivers|cross river",
  NATION: "nationwide|whole country|entire country|all over the country|across (?:the )?(?:whole )?country|everywhere|all states|nigeria|naija|general election\\w*|duk fadin|fadin kasa|kasa baki daya|babban zabe|gbogbo orile|orile ede|kaakiri|gbogbogbo|ala niile|mba niile|n ala anyi niile|nationally",
  RESULTS: "results?|rizolt|sakamako\\w*|esi|abajade|nsonaazu|result sheets?",
  COLLATION: "collation|collate\\w*|tattara\\w*|akojopo|nchikota",
  BALLOT: "ballots?|ballot papers?|takardar zabe|takardun zabe|iwe idibo|akwukwo ntuli ?aka|ballot box",
  PHOTO: "photo\\w*|picture\\w*|pic|pics|selfie|snap\\w*|hoto\\w*|foto\\w*|aworan|ya aworan|see foto",
  POST: "post\\w*|upload\\w*|share|send|wallafa|tura|fi ranse|gbe si|zipu|zite",
  UNIT: "polling units?|polling stations?|polin units?|poling units?|pu|pus|units?|rumfa\\w*|rumfu\\w*|runfa\\w*|ibudo idibo|ibudo|ebe ntuli ?aka|ebe a na atu vootu|booth|polling booth",
  WARD: "ward\\w*|wọọdu|woodu|wodu|mazab\\w*|ward headquarters|ward hq|olu ile",
  MERGE: "da(?: \\w+){0,4} po|merg\\w*|combin\\w*|join\\w*|hade\\w*|hada\\w*|da po|dapo|ko jo|jikota|jikọta|jikotara|jikoro|gbakoo|one place|all go",
  ANY: "eyikeyi\\w*|any|anywhere|whichever|nearest|closest|kowace|ko ina|kowanne|ibikibi|ibi to ba wu|ebe obula|ebe o bula|ebe ntuli aka obula",
  STATE: "state|jiha\\w*|ipinle\\w*|steeti|in your state|within",
  WOMEN: "women|woman|females?|mata|obinrin|umunwanyi|nwanyi|ndi nwanyi",
  MEN: "men|man|males?|maza|okunrin|umunwoke|nwoke|ndi nwoke",
  TENAM: "10 ?am|10am|10 oclock|10 in the morning|ten oclock|10 am|10|ten|goma|mewa|iri|ten am|karfe 10|aago mewa",
  QUEUE: "queue|line|layi|ila|ahiri\\w*|on the line|on line",
  TURNBACK: "turn\\w* back|sent back|send (?:you|una|them) back|go back|pursue|drive|no (?:go )?vote|won(?:t| not) vote|will not vote|can not vote|cannot vote|mayar|koma gida|ba zai yi zabe|ko ni dibo|da pada|pada|agaghi atu|agaghi etu|zighachi|ghachi",
  CURFEW: "curfew|lockdown|lock down|movement restriction|dokar hana fita|hana fita|konile ?gbele|ofin konile|mgbachi|igbochi|ka mmadu ghara ipu",
  SOLDIER: "soldiers?|army|military|soja\\w*|sojoji|ologun|ndi agha|onye agha|agha",
  RUN: "run|control|manage|take over|in charge|decide|choose|tafiyar|kula|ce wa|zabi|akoso|pinnu|ekpebi|na achi|chi|lead",
  STRIKE: "strike|down tools|yajin aiki|yaji|idase(?:ele)?|daseele|ti dase|iyanselodi|iyanselode|gba strike|na agba strike|ikwusi oru|kwusi oru",
  OFFICIAL: "officials?|staff|workers?|ad ?hoc|corp(?:s|ers)?|jamian\\w*|maaikata|osise\\w*|ndi oru|ndi oru inec|presiding officers?|poll workers?",
  PHONE: "phones?|fone|handset|mobile|waya|wayar\\w*|foonu|ekwenti|ekwe nti",
  ARREST: "arrest\\w*|lock (?:you|una|dem) up|carry (?:you|una) go station|kama\\w*|a kama|mu (?:yin|o|e|enikeni)|won ma mu|jide|ga ejide|ejide|tinye n mkporo",
  PRIORITY: "priority|first|fifiko|gaba|koko|ibere|akoko|mbu|buru uzo|uzo|vote first|skip the queue|front",
  ELDERLY: "elderly|old people|aged|older|seniors?|tsofaffi|dattawa|agbalagba|arugbo|agadi|ndi okenye|okenye|ndi agadi",
  PREGNANT: "pregnant|mata masu ciki|masu ciki|aboyun|ime|di ime",
  DISABLED: "disabilit\\w*|disabled|pwd|physically challenged|nakasa|masu nakasa|alaabo|alaabo ara|abirun|nkwaru|ndi nwere nkwaru",
  BLIND: "blind|visually impaired|makaho|makafi|afoju|kpuru isi|ndi kpuru isi|anya ha",
  BRAILLE: "brail\\w*|magnif\\w*|tactile",
  HELPER: "someone|somebody|person|helper|assist\\w*|help|taimaka\\w*|mataimaki|wani|wanda|eniyan|enikan|olutoju|iranlowo|ran lowo|enyemaka|onye|nyere aka",
  TRUST: "trust|choice|choose|want|amince|yarda|zaba|gbekele|fokan tan|wu|tukwasi|choro|ahoro",
  PHOTOCOPY: "photocopy|photo copy|copy|copies|picture|photo\\w*|snap\\w*|screenshot|kwafi\\w*|hoto\\w*|eda|fotokopi|foto|aworan",
  TWICE: "twice|two times|2 times|two places|2 places|double|sau biyu|waje biyu|wurare biyu|lemeji|ẹ̀ẹ̀meji|emeji|ibi meji|ugboro abuo|ebe abuo|ugboro 2",
  ABROAD: "abroad|diaspora|overseas|outside nigeria|outside the country|uk|us|america|kasashen waje|kasar waje|waje|oke okun|ilu oyinbo|ilu okeere|mba ofesi|mba ozo|n mba ozo",
  EMBASSY: "embass\\w*|consulate|high commission|ofishin jakadanci|ofisoshin jakadanci|jakadanci|ile ise asoju|asoju|ulo oru nnochite|embassy",
  FINGER: "finger\\w*|thumb\\w*|biometric|zanen yatsa|yatsa|ika|ika owo|mkpisi aka|mkpisiaka|aka",
  EMPTY: "empty|drain|steal|clear|wipe|collect (?:your )?money|take (?:your )?money|kwashe|sace|zuke|ko owo|gba owo|ji owo|kpochapu|zuru|wepu ego|na ego|wipe out",
  RECORD: "record\\w*|store\\w*|see|know|show\\w*|track\\w*|save\\w*|nadi\\w*|rubuta|adana|gani|mo|ri|ko sile|kosile|ede|edeba|na edeba|chekwaa|mara",
  CHOICE: "candidate|choice|who you vote|wey you vote|who you voted|who you choose|party you vote|wanda ka zaba|dan takarar|eni ti o dibo fun|eni to dibo fun|oludije|onye i tuuru|onye i turu|onye i tụrụ|onye i votu",
  FAIL: "fail\\w*|spoil\\w*|break\\w*|broke|stop\\w* work\\w*|malfunction\\w*|no work|not work\\w*|lalace|baci|mutu|daina aiki|baje|bajẹ|ko sise|ko ṣiṣẹ|mebiri|mebie|ruchapu|ghara oru|aru oru",
  CAP: "cap|hat|hijab|veil|head ?tie|gele|scarf|hula|mayafi|fila|okpu|ichafu|akwa isi",
  REJECT: "reject\\w*|refus\\w*|turn\\w* back|not accept|no go accept|deny|ki a|ki|ki yarda|ko|ko gba|ko ni gba|ajụ|aju|ga aju|agaghi anabata|chupu|ki karba",
  BEFORE: "before|ahead of|already|even before|tun kafin|kafin|ki|ki o to|ki idibo|tele|tupu|tupuu|ugbua|ugbu a|already|don",
  FINAL: "final|winner|winners?|announc\\w*|declar\\w*|out|released|sanar\\w*|bayyana|kede|ti kede|ekwuputa\\w*|ekwuputala|kwuputa",
  ABUJA: "abuja|hq|headquarters|hedikwata|olu ilu",
  REPLY: "reply|respond|send|text|tura|fi ranse|zite|zitere|zipu|ziga",
  PRINT: "download\\w*|print\\w*|sauke|buga|gba sile|te jade|tẹ|bipụta|biputa|bipu",
  LINKUP: "link\\w*|connect\\w*|attach\\w*|tie|merge|hada\\w*|hade\\w*|so po|sopo|jikota|jikọ\\w*|jiko\\w*|jikoro",
  DEACTIVATE: "deactivat\\w*|block\\w*|cancel\\w*|invalid\\w*|disabl\\w*|suspend\\w*|stop work\\w*|soke|rufe|dakatar|daina aiki|fagile|ko ni sise|ti pa|kagbu\\w*|akwusi|kwusi|gbochi",
  REGISTER: "regist\\w*|enrol\\w*|rajista\\w*|forukosile|foruko sile|foruko|debanye aha|debanye|ndebanye",
  DETAILS: "details?|name|address|photo|nin|info\\w*|bayanai\\w*|bayananka|suna|oruko|adiresi|nkowa|aha gi|data",
  TRANSFER: "transfer\\w*|change (?:your )?(?:polling )?unit|move (?:your )?(?:polling )?unit|canza rumfa\\w*|chanja rumfa\\w*|yi .*? pada|gbe .*? lo|gbanwe|igbanwe|ịgbanwe",
  EVE: "eve|day before|night before|last day|till election|until election|up to election|jajibir\\w*|ranar da ta gabaci|ojo kan saaju|ojo ti o saaju|ojo kan ki|ubochi tupu|ubochi gara tupu|abali tupu",
  SIXTEEN: "16|sixteen|17|seventeen|under ?18|below 18|underage|yan shekara 16|shekara 16|goma sha shida|merindinlogun|iri na isii|iri na isi",
  LEGAL: "legal|allowed|lawful|no crime|not a crime|not an offence|no offence|no wahala|ok now|halas|halal|an yarda|ya halatta|halatta|ba laifi|ofin gba|ko si ese|ese ko si|iwu kwadoro|iwu kwere|dị mma|di mma|ọ dighi nsogbu|o dighi nsogbu|nothing do you|nothing go happen",
  SELL: "sell\\w*|sold|buy\\w*|bought|sayar\\w*|saye|sayi|ta|ra|ree|ire|zuo|zụọ|ere|ree ya|ire ya",
  NEWONE: "new one|another one|replace\\w*|get new|sabo|sabon|tuntun|omiiran|ohuru|ozo|nke ohuru",
  ACCREDIT: "accredit\\w*|approv\\w*|register\\w*|recogni\\w*|amince|tantance|fowosi|nabata|kwado",
  OBSERVER: "observers?|monitors?|masu sa ido|sa ido|alafojusi|oluwoye|ndi nlere anya|ndi observer|nlere",
  RECRUIT: "recruit\\w*|hiring|hire|job|jobs|vacanc\\w*|employ\\w*|aiki|ise|daukar ma aikata|daukar aiki|ngo|oru|ewe|na ewe|igba|gba sise",
  GRANT: "grant|cash|money|stipend|palliative|support fund|tallafi|kudi|owo iranlowo|owo|ego|enyemaka",
  AIRTIME: "airtime|data|recharge|credit|katin waya|kati|kaadi ipe|data ofe",
  LATE: "late|delay\\w*|did not arrive|no arrive|jinkiri|jinkirta|pe de|ti pe|pe|egbu oge|lata",
  COMPROMISED: "compromis\\w*|rigged|fraud|spoil\\w*|finish|lalace|an lalata|baci|magudi|ti baje|baje|ru|mebiri|gbagọrọ|gbagoro|aghugho|rig\\w*|tainted|useless|nullif\\w*|invalid",
  WHOLE: "whole|entire|all|everything|the election|total|gaba daya|baki daya|duka|gbogbo|niile|nile|kpam kpam|dum",
  TURNOUT: "turnout|turn out|few people|people no come|nobody came|low|empty|mutane kadan|ba mutane|mutane ba su zo|eniyan ko po|awon eniyan ko jade|eniyan die|ndi mmadu abiaghi|mmadu ole na ole|abiaghi|abighi",
  RIG: "rig\\w*|fraud|magudi|ojoro|maguɗi|aghugho|rigiri|rigged|manipulat\\w*|cook\\w*|fix\\w*",
  PROOF: "prove\\w*|proof|show\\w*|mean\\w*|means|confirm\\w*|tabbatar|nuna|ya nuna|fi han|fihan|fi han pe|eri|gosiri|gosi|putara|pụtara|e show|na sign|sign say",
  THUMBED: "thumbprint\\w*|thumb printed|thumbed|pre ?mark\\w*|marked|already marked|thumb\\w*|buga yatsa|danna yatsa|tẹ ika|te ika|ika te|mkpisi aka|tinyela mkpisi|tinye mkpisi|tinyela",
  DAYBEFORE: "before election|before the election|before voting|before election day|ahead|tun kafin|kafin zabe|kafin ranar zabe|saaju idibo|ki idibo to|ki ojo idibo|tupu ubochi|tupu ntuli|ugbua|already|don",
};

const fill = (s: string): string => s.replace(/\{(\w+)\}/g, (_m, k: string) => `(?:${W[k] ?? k})`);
const re = (s: string) => new RegExp(`(?<![a-z0-9])(?:${fill(s)})(?![a-z0-9])`, "g");

// ---------------------------------------------------------------------------
// Claims

interface Slot {
  /** Words for this part of the claim. */
  any: RegExp;
  /** The words themselves say "not" (as in "will not be used"), so a negation before them is expected. */
  negative?: boolean;
}

interface Signature {
  id: string;
  slots: Slot[];
  /** Any of these means it is a different claim (another time, place, election or event). */
  conflict?: RegExp;
  /** Written and measured, but switched off: see the note above the first 8. */
  off?: boolean;
}

const s = (words: string, negative = false): Slot => ({ any: re(words), negative });

/** Words that never change the claim: greetings, calls to share, fillers, small grammar words. */
const FILLER = new Set(`
the a an of to in on for and or is are be was were will by with at from this that it as all you your our we they their has have had do does did i me my am
so but if then just now new news breaking urgent alert update important info please pls abeg o oo oh ooo sha jare oga bros guys people everyone everybody anybody anyone
make una dem don dey go na wey say e fit get am im for no
share forward pass tell send warn spread let know family friends group groups contacts broadcast message msg as received forwarded serious
heard hear said says say told someone they say dem talk talk them
inec commission electoral body nigeria nigerians country fellow voters voter
ku a ta da na ne ce cewa kuma yanzu wai sai za an su ya yi da shi ta su kowa don allah wannan ga mu ka ki
won ti ni si ati pe o e ẹ mo ki lo fun yin wa ninu bayii gbo tun gbogbo eniyan awon ise
ha na ka nke a e unu anyi ya ndi onye niile ugbu biko ozo nwanne nwannem gi
`.trim().split(/\s+/));

const SIGS: Signature[] = [
  // ---- the first 8: switched OFF ----
  // These 8 keep only the strict whole-sentence check in claim-check.ts. With the
  // slot check on, 100+ of the hand-written trick messages in tests/matching.test.ts
  // (denials, other bodies, wishes, "nobody shifted...", polarity flips) got an
  // answer. Their signatures stay here, measured and off, as a record.
  { id: "fc-postponed", off: true, slots: [s("{ELECTION}|vote|ibo|zabe"), s("{POSTPONE}"), s("{NEXTWEEK}")], conflict: re("two weeks|2 weeks|three weeks|month|months|next year|2028|2019|2015|2023|governorship|governor\\w*|senat\\w*|house of reps|house of assembly|assembly|council\\w*|chairman\\w*|by ?election|re ?run|primar\\w*|local government|lga|ward|our area|exam|match|wedding|rally|debate|school|meeting|makonni|wata|osu|onwa|gomina|gwamna|sunday|lahadi|aiku|uka") },
  { id: "fc-sms-vote", off: true, slots: [s("{ELECTION}|vote|dibo|zabe|kuria|vootu"), s("{SMS}|online|app|apps|application|internet|website|manhaja\\w*|yanar gizo|ayelujara|intanet\\w*|phone|waya|foonu|ekwenti")], conflict: re("wrong|problem\\w*|issue\\w*|cancel\\w*|spoil\\w*|hack\\w*|register\\w*|rajista\\w*|forukosile|results?|sakamako|esi|locate|find|check|transfer|news|pvc number|bvn") },
  { id: "fc-party-card", off: true, slots: [s("party|jamiyya\\w*|egbe oselu|egbe|otu ndoro|pati|kaadi otu|otu"), s("card|katin|kaadi|kadi|kaadị|membership|id"), s("{ELECTION}|vote|dibo|zabe|kuria|vootu")], conflict: re("only (?:your )?pvc|need only|do not need|dont need|no need|not need|nobody (?:go |will )?ask|no voter is asked|ba a bukatar|ko nilo|achoghi|odighi onye|o dighi onye|belong") },
  { id: "fc-close-noon", off: true, conflict: re("(?:unit|pu|ward|units|polling unit) \\d+|bank\\w*|branch|shop\\w*|market|office|school|kasuwa|banki|oja|ahia|ulo akwu|2 ?30|2:30|half past two|agogo meji abo|meji abo|karfe 2|elekere 2"), slots: [s("{UNIT}|polls|voting|zabe|idibo|ntuli ?aka"), s("clos\\w*|shut\\w*|end\\w*|stop\\w*|rufe|ti|tii|emechi|mechie|mechi|kpochi|over"), s("12|noon|midday|twelve|sha biyu|mejila|iri na abuo|etiti ehihie")] },
  { id: "fc-expired-pvc", off: true, slots: [s("{PVC}"), s("old|expire\\w*|expiry|outdated|tsofaffin|tsohon|tsoho|tsofin|atijo|ti pe|ochie|gafere|kare|ti pari|pari|tey")], conflict: re("register\\w*|collect\\w*|fee|pay|money|free|still|si wulo|wulo|can still|fit still|zai iya|ka nwere ike|si le|does not expire|do not expire|dont expire|no dey expire|naghi anwu|ba ya karewa|ba ya lalacewa|ko pari|kii pari|ki i pari") },
  { id: "fc-bvas", off: true, slots: [s("bvas|card reader|machine|na ?ura\\w*|ero|igwe"), s("not (?:be )?us\\w*|no (?:go )?use|not work|no work|ba za a yi amfani|ba za a yi amfani|ko ni lo|o ni lo|ko ni work|a gaghi eji|agaghi eji|gaghi eji|no be used|wont be used|will not be used|not going to be used|scrap\\w*|cancel\\w*|ban\\w*", true), s("{RESULTS}|result")] },
  { id: "fc-free-bus", off: true, slots: [s("bus\\w*|ride|motor|transport|car|keke|mota\\w*|bas|boosi|bọọsi|ugbo ala|ugboala"), s("{BVN}"), s("{PVC}|pvc")] },
  { id: "fc-nin-only", off: true, slots: [s("{NIN}"), s("only|alone|kadai|kawai|nikan|naani|nani|sai|so|na only|must|need|requir\\w*|no nin no vote|without|ba tare da|no get nin|gbodo|ga enwerịrị|ga enwerirị|ga enweriri|ma o bu na"), s("{ELECTION}|vote|dibo|zabe|vootu|votu|pvc")], conflict: re("no need|do not need|dont need|dont need|you no need|ba a bukatar|ko nilo|achoghi|not required|na your pvc|nin slip is enough|enough to vote|ya isa|to lati dibo|ezuola") },
  // ---- PVC and registration ----
  { id: "fc-pvc-deadline-never", slots: [s("{PVC}|card"), s("tomorrow|gobe|ola|echi|deadline|by friday|before|kafin|tupu"), s("never|forever|for life|lose (?:your )?right|no fit vote again|can not vote again|ba za ka sake|har abada|ko ni le dibo mo|titi lae|lailai|ebighi ebi|ma oli|ozo ma oli|lose|again for life|again|mo|ọzọ|ozo", true)], conflict: re("extend\\w*|still collect|can still|next window|later window") },
  { id: "fc-pvc-fee", slots: [s("{PVC}|card"), s("pay|paid|fee|fees|charge\\w*|money|naira|cash|kudi\\w*|biya\\w*|owo|san owo|sanwo|ego|ugwo|kwuo|\\d+k|n\\d+")], conflict: re("free|kyauta|ofe|n efu|nefu|efu|no pay|do not pay|dont pay|not pay|no money|ba a biya|ba biya|ko si owo|ko san|anaghi akwu|aghaghi ikwu|driver|licen[cs]e|passport|bank account|grant|reward|bvn|airtime|data|link|whatsapp|sell|buy") },
  { id: "fc-pvc-free-true", slots: [s("{PVC}|card"), s("free|kyauta|ofe|n efu|nefu|efu|no (?:need to )?pay|do not (?:have to )?pay|dont pay|not pay|nothing to pay|no money|pay nothing|ba a biya|ba biya|kyauta ne|ko si owo|e ko san|ko si san|anaghi akwu ugwo|onweghi ugwo|odighi ugwo|odighi onye kwesiri|nobody suppose collect money", true)], conflict: re("sell\\w*|buy|bus|ride|airtime|data|new one free") },
  { id: "fc-pvc-proxy", slots: [s("{PVC}|card"), s("collect|pick|get|karba|karbo|karbi|karbe|gba|naara|nara|inara|inaara|ina"), s("photocopy|photo copy|copy|kwafi\\w*|fotokopi|eda|id|id card|identity")] },
  { id: "fc-pvc-download", slots: [s("{PVC}|card"), s("{PRINT}"), s("{ELECTION}|vote|dibo|zabe|vootu|use")] },
  { id: "fc-pvc-bank-link", slots: [s("{PVC}|card"), s("{BVN}|bank|asusu\\w*|akaunt\\w*|account"), s("{LINKUP}|with|da|ati|na|so po|jikoghi|jikọghị")] },
  { id: "fc-register-whatsapp", slots: [s("{REGISTER}"), s("{WHATSAPP}")] },
  { id: "fc-transfer-eve", slots: [s("you|your|ur|u|una|we|voters?|ka|ku|kana|kuna|e|yin|i|gi|unu|anyi|everyone|anybody"), s("transfer\\w*|change|canza|chanja|yi .{0,30}pada|gbanwe|igbanwe|move"), s("{UNIT}|polling|rumfa\\w*|ibudo"), s("{EVE}|election eve|eve of|even on|up to|until|till|har zuwa|titi di|ruo")], conflict: re("bank|ẹka ile|eka ile|branch|closed|close|weeks before|ended") },
  { id: "fc-sixteen-vote", slots: [s("{SIXTEEN}"), s("{ELECTION}|vote|dibo|zabe|vootu")], conflict: re("waec|exam|idanwo|must be 18|sai ka kai 18|18 or older|not allowed|ba za su iya|ko le|agaghi") },
  // ---- polling units and voting day ----
  { id: "fc-vote-any-unit", slots: [s("{ELECTION}|vote|dibo|zabe|vootu"), s("{ANY}"), s("{UNIT}|polling|rumfa\\w*|ibudo")], conflict: re("only|kadai|nikan|naani|where you register\\w*|inda ka yi rajista|bank|atm") },
  { id: "fc-units-merged-ward", slots: [s("{UNIT}|polling|rumfa\\w*|ibudo|units"), s("{MERGE}"), s("{WARD}|headquarters|hedikwata|olu ile")] },
  { id: "fc-women-sunday", slots: [s("{WOMEN}"), s("{SUNDAY}"), s("{MEN}|{SATURDAY}")], conflict: re("same day|rana daya|ojo kan naa|otu ubochi") },
  { id: "fc-election-sunday", slots: [s("{ELECTION}|vote|dibo|zabe"), s("{SUNDAY}")], conflict: re("{WOMEN}|{MEN}|meeting|church|family|wedding|2019|2023|2015") },
  { id: "fc-election-cancelled", slots: [s("{ELECTION}|vote|dibo|zabe|idibo|ntuli ?aka"), s("{CANCEL}"), s("{NATION}|general|gbogbogbo|babban")], conflict: re("{LOCAL}|stay (?:at )?home|strike|curfew|collation|app") },
  { id: "fc-accreditation-10am", slots: [s("{TENAM}"), s("{QUEUE}|line|layi|ila|ahiri|before|kafin"), s("{TURNBACK}", true)], conflict: re("2 ?30|2:30|8 ?30|noon|12|bank|traffic") },
  { id: "fc-curfew-no-voting", slots: [s("{CURFEW}"), s("{ELECTION}|vote|dibo|zabe|idibo|vootu|election day|ranar zabe|ojo idibo")], conflict: re("farm\\w*|manoma|riot|ba ruwanta da zabe|not about") },
  { id: "fc-soldiers-run-units", slots: [s("{SOLDIER}"), s("{UNIT}|polling|rumfa\\w*|ibudo|units"), s("{RUN}")] },
  { id: "fc-staff-strike", slots: [s("{OFFICIAL}|inec|jamian zabe|osise idibo|osise|ndi oru|staff"), s("{STRIKE}")], conflict: re("teacher\\w*|school|malamai|doctor\\w*|asuu|nurses?|olukọ|oluko") },
  { id: "fc-phone-arrest", slots: [s("{PHONE}"), s("{ARREST}")] },
  { id: "fc-priority-voters", slots: [s("{ELDERLY}|{PREGNANT}|{DISABLED}"), s("{PRIORITY}")], conflict: re("no priority|not get priority|ba a ba|ba su da|everyone wait|kowa ya jira") },
  { id: "fc-braille-guide", slots: [s("{BRAILLE}|braille"), s("{BLIND}|ballot|guide|jagora\\w*|itosona|ntuziaka|nduzi")] },
  { id: "fc-assist-any-person", slots: [s("{DISABLED}|{BLIND}"), s("{HELPER}"), s("{TRUST}|bring|come with|zo da|mu|wa|kpota|soro|mu wa|wa pelu")] },
  // ---- what you can vote with ----
  { id: "fc-vote-pvc-photo", slots: [s("{PVC}|card|katin|kaadi"), s("photo\\w*|picture|pic|copy|photocopy|snap\\w*|screenshot|hoto\\w*|kwafi\\w*|foto|fotokopi|aworan|eda"), s("{ELECTION}|vote|dibo|zabe|vootu|ya isa|enough")], conflict: re("will not work|ba zai yi aiki|not accepted|need the real|sai ainihin|ainihin|bvas|ballot|post|reward|cash") },
  // After the 11 December sealed run: "you can vote without NIN; your PVC is enough" got this claim. The "enough" word must now belong to the NIN.
  { id: "fc-vote-nin-no-pvc", slots: [s("{NIN}|nin"), s("no pvc|without (?:a |any |your )?pvc|no need (?:for )?pvc|(?:do not|dont|no) need (?:any |your |a )?pvc|instead of (?:a |your |the )?pvc|ba sai da pvc|achoghi pvc|nin(?: (?!pvc\\b)\\w+){0,3} (?:is |ta |ya )?(?:enough|ya isa|ta isa|ti to|ezuola)|(?:slip|takarda\\w*)(?: \\w+){0,2} (?:is |ta |ya )?(?:enough|ya isa|ta isa|ti to|ezuola)|kadai ta isa|replace (?:the |your )?pvc", true), s("{ELECTION}|vote|dibo|zabe|vootu")], conflict: re("pvc (?:alone|nikan|kadai|naani|nani)|pvc(?: \\w+){0,2} (?:is |ya |ta )?(?:enough|ya isa|ta isa|ti to|ezuola|ezu)|laini nin|lai ni nin|enweghi nin|n enweghi nin|ba tare da nin|ba sai da nin|nin (?:is )?not (?:enough|needed)|nin no do|without (?:a |any )?nin|(?:do not|dont|no) need nin|ko nilo nin|achoghi nin|ba a bukatar nin|na (?:your )?pvc|only (?:voters with )?pvc") },
  { id: "fc-vote-twice", slots: [s("{TWICE}"), s("{ELECTION}|vote|dibo|zabe|vootu|votes"), s("allow\\w*|can|fit|may|permit\\w*|yarda|an yarda|iya|le|nwere ike|kwere|ekwe|register|rajista|regist\\w*|two places|waje biyu|ibi meji|ebe abuo")], conflict: re("offence|crime|laifi|ese|mpu|not allowed|ba a yarda") },
  { id: "fc-diaspora-embassy", slots: [s("{ABROAD}|abroad|waje"), s("{EMBASSY}"), s("{ELECTION}|vote|dibo|zabe|vootu")], conflict: re("passport|visa") },
  // ---- BVAS ----
  { id: "fc-bvas-bank", slots: [s("bvas|machine|na ?ura\\w*|ero|igwe"), s("{BANK}|money|kudi\\w*|owo|ego|account"), s("{FINGER}|{EMPTY}")] },
  { id: "fc-bvas-records-choice", slots: [s("bvas|machine|na ?ura\\w*|ero|igwe"), s("{RECORD}"), s("{CHOICE}|vote for|voted for|you vote|dibo fun|tuuru|turu|tụrụ|zaba|choose")] },
  { id: "fc-bvas-fail-cancel", slots: [s("bvas|machine|na ?ura\\w*|ero|igwe|card reader"), s("{FAIL}"), s("{CANCEL}|cancel\\w*|soke|fagile|kagbu\\w*|void|invalid|waste")] },
  { id: "fc-bvas-face-only", slots: [s("bvas|machine|na ?ura\\w*|ero|igwe"), s("{CAP}"), s("{REJECT}|{TURNBACK}|reject|refuse|ajụ|aju|ki")] },
  // ---- results and collation ----
  { id: "fc-results-already-out", slots: [s("{RESULTS}|result|winner"), s("{FINAL}"), s("before|even before|ahead|already|kafin|tun kafin|saaju|ki .{0,20}to pari|ki idibo|tupu|ugbua|while voting")], conflict: re("whatsapp image|state|governorship|2019|2023") },
  { id: "fc-collation-abuja", slots: [s("{COLLATION}"), s("{CANCEL}|cancel\\w*"), s("{ABUJA}")] },
  { id: "fc-results-sms-pvc", slots: [s("{RESULTS}|result"), s("{REPLY}|reply"), s("{PVC}|pvc")] },
  { id: "fc-ballots-prethumbed", slots: [s("{BALLOT}|ballot|takarda|iwe idibo|akwukwo ntuli"), s("{THUMBED}"), s("{DAYBEFORE}|before|already|kafin|tupu|ugbua|tele")] },
  { id: "fc-ballot-photo-cash", slots: [s("{BALLOT}|ballot"), s("{PHOTO}"), s("{MONEY}|reward|cash|kudi|owo|ego|pay|paid|collect")] },
  { id: "fc-vote-buying-legal", slots: [s("money|cash|kudi\\w*|owo|ego|pay|paid|collect money|sell (?:your )?vote|buy\\w* vote\\w*|vote buying|sayar da kuria|ta ibo|ire vootu|iwere ego"), s("{ELECTION}|vote|dibo|zabe|vootu|kuria|ibo"), s("{LEGAL}|legal|new law|sabuwar doka|ofin tuntun|iwu ohuru")], conflict: re("still (?:an? )?(?:crime|offence)|ka bu mpu|mpu|laifi ne|offence|crime|ese ni|agbanwebeghi|has not changed") },
  { id: "fc-low-turnout-rigged", slots: [s("{TURNOUT}|turnout|low"), s("{RIG}|compromis\\w*"), s("{PROOF}|{WHOLE}")] },
  { id: "fc-one-delay-compromised", slots: [s("{LATE}|delay\\w*|late"), s("{COMPROMISED}"), s("{WHOLE}|entire|whole")], conflict: re("arrived two hours late according|according to the observer|observer group|observer checklist|extended|extend\\w*") },
  // ---- cancelled or moved in one area ----
  { id: "fc-local-cancelled", slots: [s("{CANCEL}"), s("{STAYHOME}"), s("{LOCAL}|ballot\\w*|collation|polling units?|the polling unit|voter register|register|takardar zabe|rumfa\\w*|ibudo idibo|ebe ntuli ?aka")], conflict: re("{NATION}|strike|curfew|abuja|bvas") },
  // After the 11 December sealed run: "our local government election moved by one week" got this claim. A council election is a different claim.
  { id: "fc-local-moved", slots: [s("vot\\w*|election|zabe|idibo|ntuli ?aka|dibo"), s("{POSTPONE}"), s("{NEXTWEEK}"), s("lga\\w*|l g a|local government\\w*|karamar hukuma|ijoba ibile|our area|una area|our community|our town|obodo\\w*|agbegbe\\w*")], conflict: re("local government elections?|council elections?|chairmanship|councillorship|lg elections?|lga elections?|zaben kananan hukumomi|idibo ijoba ibile|ntuli aka ochichi obodo|ward\\w*|\\d+ states|two weeks|month|governorship|2019|2023|2015|{NATION}") },
  // ---- recruitment, money and scams ----
  { id: "fc-adhoc-fee", slots: [s("{RECRUIT}|ad ?hoc|adhoc|staff"), s("fee|fees|pay|paid|money|registration fee|kudi\\w*|owo|ego|ugwo|kwuo|biya")] , conflict: re("free|kyauta|ofe|n efu|observer\\w*") },
  { id: "fc-voter-cash-grant", slots: [s("grant|cash|money|stipend|tallafi|owo iranlowo|ego enyemaka|enyemaka|support"), s("{PVC}|pvc|voters?|registered|masu rajista|oludibo|debanyere|apply")], conflict: re("reward|ballot|photo|vote buying|sell") },
  { id: "fc-free-data-pvc", slots: [s("{AIRTIME}"), s("{PVC}|pvc"), s("free|kyauta|ofe|n efu|nefu|efu|get|samu|gba|nweta")] },
  { id: "fc-observer-fee", slots: [s("{OBSERVER}"), s("fee|pay|paid|money|kudi\\w*|owo|ego|ugwo|akwu|biya"), s("{WHATSAPP}|{ACCREDIT}")] },
  { id: "fc-pvc-sell-safe", slots: [s("{PVC}|pvc|card"), s("sell\\w*|sold|sayar\\w*|ta a|ta|ree|ere|ire|sell your")], conflict: re("offence|crime|laifi|ese|mpu|not allowed|ba a yarda") },
];

// ---------------------------------------------------------------------------
// Reading a message

/** Denials, doubt, questions and reports that a claim is a rumour: never an answer. */
const DENY = re([
  "not true|no be true|that is wrong|is wrong|but that is|did not at any time|has not|have not|never did|amma ba haka ba|ba haka ba ne|is (?:a )?(?:lie|false|hoax|rumou?r|scam|fake)|fake news|fake|false|hoax|na lie|lie wey|dem dey lie|rumou?rs?|ignore|disregard|do not believe|dont believe|i doubt|doubt\\w*|not sure|no believe|i no too believe|no dey believe|debunk\\w*|fact ?check\\w*|na scam|is scam|be like scam|e be like fake|misinformation|propaganda",
  "karya\\w*|jita ?jita|ba gaskiya ba|ban yarda|ban yarda ba|shakka|ina shakka|labarin karya",
  "iro|iro ni|ahese|ahesọ|mi o gbagbo|mi o gba|mi ko gbagbo|ko si ooto|kii se ooto|ki i se ooto|jibiti|ofege",
  "ugha|asiri|obughi eziokwu|o bughi eziokwu|abughi eziokwu|enweghi m obi|ekwetaghi m|ekweghi m|aghugho okwu",
  // Added 11 December 2026 from the error types on the development sets (doubt, denial, scam warnings), in all five languages.
  "^facts?\\b|the fact is|the truth is|truth be told|never said|never announced|did not say|didnt say|did not announce|didnt announce|no talk say|never talk|no announce am|bai ce|bai fadi|bai sanar|ko so|ko kede|o kwughi|ekwughi|ekwuputaghi|cant be true|cannot be true|doesnt add up|dont buy|i no buy|no enter my head|no gree|no make sense|sounds fake|scammers?|fraud\\w*|419|wayo|ndi wayo|damfara|yan damfara|zamba|onijibiti|enyela|ezitela|ekwenyela|akwula|ezila|e ma se|ma se fi|mase",
].join("|"));
const ASK = re("is it true|na true say|na true|e true say|is this true|does anyone know|anyone know|who knows|can someone confirm|confirm am|se ooto|se ooto ni|shey|shin|da gaske ne|gaskiya ne|o bu eziokwu|obu eziokwu|o ga ekwe omume|really\\?|abi na lie");
/** Wishes, advice, plans and other people's demands are not the claim itself ("INEC should move it", "elders urged INEC to"). */
const HEDGE = re("if|would|could|almost|nearly|failed|refus\\w*|soon|wan|dem for|for shift|dream\\w*|joke|lol|laugh|film|movie|liar|lied|says nobody|said nobody|who said|who talk|who tell|nobody (?:told|tell)|stop telling|reports? that|some people|people say|some claim|was arrested|arrest\\w*|denied|denies|deny|reversed|used to|years ago|before before|da an|da za a|ti won ba|oburu na|ana so|won fe|fe ki|wan make|kusa|an kusa|an hana|watsi|ki amincewa|da gaske|nje|choro|riorio|asi|o bu asi|sikwala|daina yada|ku daina|e ma gbagbo|anughi|should|ought|urg\\w*|begg?\\w*|plead\\w*|plan\\w* to|a plan|propos\\w*|argu\\w*|demand\\w*|call\\w* on|consider\\w*|might|maybe|perhaps|i think|i feel|wish|hope|want\\w* inec|wants? to|suggest\\w*|rejected|asked inec|petition\\w*|kamata|ya kamata|roko|yakamata|ye ki|o ye|o ye ki|yẹ|kwesiri|kwesịrị|riọ|rio|aririo|still holds|still on|go ahead|goes ahead|as planned|on schedule|unchanged|no change|never change|remains|dey hold|still hold");
/**
 * Another body, place, group or event than the claim's ("Ghana", "student union",
 * "church", "the film", "in Zamfara only"). Blocks a claim unless the word is in
 * that claim's own wording.
 */
const OTHER = re("ghana|kenya|estonia|niger republic|nijar|togo|benin republic|cameroon|abroad only|union|church|mosque|school|class|students?|pupils?|prefect|family|group|estate|cooperative|congress|convention|primar\\w*|party election|apc|pdp|nba|nurtw|asuu|club|team|football|match|player|singer|big brother|radio|station|food|exam|jarrabawa|quiz|mock|training|press|briefing|prisoners?|bank loans?|airport|lunch|tomorrow in|only for|only in|for staff|for group|our people|egbe akekoo|umu akwukwo|kungiyar|dalibai|ile iwe|otu|gasar|waka|posters?|queue moved|machines? moved|result announcement|announcement|hours|reopen|midnight|12 am|later|after 12|long after|hours after|still be open|optional|hide|leave before|removed|hate|zamfara|ekiti|ilorin|surulere|kano has|opposition|lawmakers|parliament|court|judge|majalisa|traders|elders|lawyers|analysts|contractors|oloselu");
/** A year other than the coming election's: a past event, not this claim. */
const PAST = re("(?:19|20)(?:[0-1]\\d|2[0-5])|back in|last election|in the past|zaben da ya gabata|ni idibo to koja|ntuli aka gara aga");
/** Words that say "not" just before a word. Igbo negation is a verb ending (-ghi), checked separately. */
const NOT_NEG_AFTER_NO = new Set("need wahala problem matter worry shaking".split(" "));
const NEG = new Set("not no never nor neva bai ban babu kar ko kii cannot cant dont doesnt didnt wont isnt arent wasnt werent shouldnt bughi abughi obughi".split(" "));
/** Hausa "ba" is "not" only with a closing "ba" later ("ba za a ... ba"); alone it can mean "give". */
const negated = (p: Prepared, first: number) => {
  const before = p.words.slice(Math.max(0, first - 4), first);
  // "no need", "no wahala", "no problem" are not a "not" on the claim.
  const lo = Math.max(0, first - 4);
  if (before.some((w, i) => NEG.has(w) && !(w === "no" && NOT_NEG_AFTER_NO.has(p.words[lo + i + 1] ?? "")))) return true;
  // Yoruba "ò ní" (will not), typed "o ni"; Pidgin and English "..., no" or "... not" at the very end.
  if (/(?:^| )(?:o|ko) ni$/.test(before.join(" "))) return true;
  if (/ (?:no|not|no be so|ba haka ba)$/.test(p.text)) return true;
  if (before.includes("ba") && p.words.slice(first + 1).includes("ba")) return true;
  // Igbo: a negative verb ends in -ghi ("agaghi", "ebugharighi").
  return /ghi$/.test(p.words[first] ?? "") || /^(?:a|e)?gaghi$/.test(p.words[first - 1] ?? "");
};
/**
 * Claims that themselves say "not" ("old PVCs will NOT be accepted", "PVC alone is
 * NOT enough"): their slots are not checked for a "not" before them; their own
 * words and conflict lists decide.
 */
const SAYS_NOT_IDS = new Set(["fc-expired-pvc", "fc-nin-only", "fc-accreditation-10am", "fc-curfew-no-voting", "fc-pvc-deadline-never", "fc-bvas"]);

export interface Prepared {
  text: string;
  words: string[];
  /** Character offset of each word in text. */
  starts: number[];
  question: boolean;
  blocked: string | null;
}

/** Collapse "pleaseeee" and "sooooo" to two letters; drop the sentence marks prepare() leaves. */
function plain(raw: string): string {
  return prepare(raw).replace(/[|,?]/g, " ").replace(/([a-z])\1{2,}/g, "$1$1").replace(/\s+/g, " ").trim();
}

export function readSlots(raw: string): Prepared {
  const text = plain(raw);
  const words = text ? text.split(" ") : [];
  const starts: number[] = [];
  let at = 0;
  for (const w of words) { starts.push(at); at += w.length + 1; }
  // A short opener such as "Did you hear?" or "Unu nụrụ?" is not a question about the claim.
  const sentences = raw.split(/(?<=[?.!\n])/).map((x) => x.trim()).filter(Boolean);
  const question = sentences.some((x) => x.endsWith("?") && x.split(/\s+/).length > 3) || re("is it true|na true say|se ooto|shin|da gaske|o bu eziokwu|obu eziokwu").test(text);
  let blocked: string | null = null;
  if (raw.length > 600) blocked = "too long to be one known claim";
  else if (question || ASK.test(text)) blocked = "asks whether it is true";
  else if (DENY.test(text)) blocked = "denies or doubts the claim";
  else if (PAST.test(text)) blocked = "about another year";
  for (const r of [ASK, DENY, PAST]) r.lastIndex = 0;
  return { text, words, starts, question, blocked };
}

const wordAt = (p: Prepared, offset: number) => {
  let i = 0;
  while (i + 1 < p.starts.length && p.starts[i + 1] <= offset) i++;
  return i;
};

/** Is the slot said, and not negated just before it? */
function said(p: Prepared, slot: Slot, checkNot = true): { ok: boolean; span: [number, number][] } {
  const span: [number, number][] = [];
  let ok = false;
  slot.any.lastIndex = 0;
  for (let m = slot.any.exec(p.text); m; m = slot.any.exec(p.text)) {
    if (m[0] === "") { slot.any.lastIndex++; continue; }
    const first = wordAt(p, m.index), last = wordAt(p, m.index + m[0].length - 1);
    span.push([first, last]);
    if (slot.negative || !checkNot) ok = true;
    else if (!negated(p, first)) ok = true;
  }
  slot.any.lastIndex = 0;
  return { ok, span };
}

function foreign(text: string, r: RegExp, own: Set<string>): boolean {
  r.lastIndex = 0;
  let hit = false;
  for (let m = r.exec(text); m; m = r.exec(text)) if (!m[0].split(" ").every((w) => own.has(w))) { hit = true; break; }
  r.lastIndex = 0;
  return hit;
}

export interface SlotResult {
  id: string;
  /** Share of the message's content words explained by this claim, 0 to 1. */
  coverage: number;
  reason: string;
}

/** Vocabulary of each claim: words of its claim text and variants. */
let VOCAB: Map<string, Set<string>> | undefined;
let NOTS: Set<string> | undefined;

/**
 * Every archived claim whose slots the message fills, best first. `texts` gives
 * the archive's own wording (claim and variants) per id, used to explain words.
 */
export function slotMatches(p: Prepared, texts: Map<string, string[]>): SlotResult[] {
  if (p.blocked || p.words.length === 0) return [];
  if (!VOCAB || [...texts.keys()].some((k) => !VOCAB!.has(k))) {
    VOCAB = new Map();
    NOTS = new Set();
    for (const [id, list] of texts) {
      VOCAB.set(id, new Set(list.flatMap((t) => plain(t).split(" "))));
      if (SAYS_NOT_IDS.has(id)) NOTS.add(id);
    }
  }
  const out: SlotResult[] = [];
  for (const sig of SIGS) {
    if (!texts.has(sig.id)) continue;
    if (sig.off) continue;
    // Another body or event, or a wish, plan, doubt or story: blocked unless those words are in the claim's own wording.
    if (foreign(p.text, OTHER, VOCAB.get(sig.id)!) || foreign(p.text, HEDGE, VOCAB.get(sig.id)!)) continue;
    if (sig.conflict) {
      sig.conflict.lastIndex = 0;
      const c = sig.conflict.test(p.text);
      sig.conflict.lastIndex = 0;
      if (c) continue;
    }
    const covered = new Set<number>();
    let all = true;
    for (const slot of sig.slots) {
      const r = said(p, slot, !NOTS!.has(sig.id));
      if (!r.ok) { all = false; break; }
      for (const [a, b] of r.span) for (let i = a; i <= b; i++) covered.add(i);
    }
    if (!all) continue;
    const vocab = VOCAB.get(sig.id)!;
    let content = 0, explained = 0;
    p.words.forEach((w, i) => {
      if (FILLER.has(w) || w.length < 2) return;
      content++;
      if (covered.has(i) || vocab.has(w)) explained++;
    });
    const coverage = content ? explained / content : 0;
    out.push({ id: sig.id, coverage, reason: `every part of the claim is there (${sig.slots.length} parts), ${Math.round(coverage * 100)}% of the words explained` });
  }
  return out.sort((a, b) => b.coverage - a.coverage);
}

/** For development: why a claim's slots do or do not fit (scripts/dev-match.mts --why). */
export function explainSlots(raw: string, id: string): string {
  const p = readSlots(raw);
  const sig = SIGS.find((x) => x.id === id);
  if (!sig) return "no signature";
  const parts = [`blocked=${p.blocked}`, `text="${p.text}"`];
  if (sig.conflict) {
    sig.conflict.lastIndex = 0;
    const m = sig.conflict.exec(p.text);
    sig.conflict.lastIndex = 0;
    if (m) parts.push(`conflict="${m[0]}"`);
  }
  if (sig.off) parts.push("off");
  const own = VOCAB?.get(id) ?? new Set<string>();
  if (foreign(p.text, OTHER, own)) parts.push("other-body");
  if (foreign(p.text, HEDGE, own)) parts.push("hedge");
  sig.slots.forEach((sl, i) => parts.push(`slot${i}=${said(p, sl, !NOTS?.has(id)).ok}`));
  const r = slotMatches(p, VOCAB ?? new Map()).find((x) => x.id === id);
  if (r) parts.push(`coverage=${r.coverage.toFixed(2)}`);
  return parts.join(" ");
}

/** Ids that have a slot signature. */
export const SLOT_IDS: ReadonlySet<string> = new Set(SIGS.map((x) => x.id));

/**
 * True if the slot-prepared text (readSlots(raw).text) uses a word from any of
 * these shared word lists. For topic cues outside matching (related-notice.ts);
 * the slot check itself never calls it.
 */
export function usesWords(text: string, ...keys: string[]): boolean {
  return keys.some((k) => new RegExp(wordsRe(k).source).test(text));
}

/** One shared word list as a global regular expression (a new object each call). */
export function wordsRe(key: string): RegExp {
  if (!W[key]) throw new Error(`unknown word list ${key}`);
  return re(`{${key}}`);
}
