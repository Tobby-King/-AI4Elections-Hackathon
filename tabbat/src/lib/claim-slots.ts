/**
 * Second way to see that a message makes an archived claim: by meaning slots.
 *
 * Each word or short phrase is looked up in small word lists (English, Pidgin,
 * Hausa, Yoruba, Igbo; written without accents, because matching folds them).
 * A list entry names a slot value: the subject (election, polling units), the
 * action (postpone, close, vote, accept, require), the object (PVC, NIN, party
 * card, SMS, BVAS, bus), the time (next week, 12 noon), and the words that set
 * polarity (not, only, if, without). Each clause becomes a small set such as
 * "ELECTION MOVE WEEK1" or "ACCEPT- OLD PVC" ("-" means negated).
 *
 * A message gets the claim's answer only if:
 *  - no word is unknown (plain chat words are allowed by a stop list),
 *  - nothing asks, doubts, hedges or is ambiguous,
 *  - every clause is a clause of one of the fact-check's own texts (claim or
 *    variant), or a known harmless extra, and
 *  - together the clauses say everything one of those texts says.
 * Anything else goes to a person.
 *
 * The lists were written from dictionary knowledge and the fact-checks' own
 * words, not from evaluation messages. They have not been checked by native
 * speakers. Used only for fact-check matching, never for signatures.
 */

type Lang = "en" | "pcm" | "ha" | "yo" | "ig";

/**
 * Word lists. Key: slot value, "-" at the end for a negated one, several
 * values joined by a space. Value: phrases separated by "/".
 */
const LEX: Record<Lang, Record<string, string>> = {
  en: {
    IGN: "the/a/an/this/that/these/those/it/its/is/are/was/were/be/been/being/has/have/had/of/to/in/on/at/for/by/via/through/using/as/please/just/so/really/actually/indeed/also/too/all/every/each/any/our/your/my/me/i/guys/hello/hi/ok/okay/oh/wow/omg/there/which/who/that is/still/even/do/does/did/hereby/the new/new/own/whole/entire/exactly/sharp/same/your own/kindly/folks/dear/fellow/heads up/attention/alert/note/notice/update/latest/breaking/news/urgent/important/at this link/this link/the link/from them/then/therefore/thus/hence/at the/am/itself/them/now officially/officially/indeed/certainly/surely/definitely/simply/basically/literally/its official/obviously/clearly",
    FILL: "now/again/today/this year/this time/this election/on election day/on the day/at the next election/at the election/for the election/in the election/for election/for this election/at the coming election/at the upcoming election/in the coming election/in the upcoming election/in 2027/2027/from now/from now on/henceforth/anymore/any more/at all/this round/this season/come election day/on voting day",
    AGENT: "inec/the commission/commission/electoral commission/the electoral commission/independent national electoral commission/electoral body/the electoral body/they/the electoral umpire/electoral umpire",
    YOU: "you/voters/voter/all voters/every voter/everyone/everybody/anybody/anyone/people/citizens/nigerians/we/us/all nigerians/all of us/registered voters/each voter/those/person/persons",
    PRES: "presidential/president/presidency/president election",
    WILL: "will/shall/going to/gonna/is going to/are going to/will be",
    ALREADY: "already/beforehand/in advance/ahead of time/ahead/long ago",
    SAY: "says/said/announced/announces/announce/confirmed/confirms/declared/declares/stated/states/disclosed/revealed/reports/reported/has announced/has confirmed",
    ELECTION: "election/elections/poll/polls/vote/voting/election day/voting day/poll date/election date/the polls/general election/general elections/elections day",
    MOVE: "postponed/postpone/shifted/shift/moved/move/rescheduled/reschedule/pushed/push/pushed back/push back/put off/delayed/delay/adjourned/carried over/postponement/shifted forward/moved forward/rescheduling",
    HOLD: "hold/holds/holding/held/take place/takes place/taking place/happen/happens/happening",
    CLOSE: "close/closes/closing/closed/shut/shuts/shutting/shut down/end/ends/ending/stop/stops/lock/lock up/close down/wind up",
    OPEN: "open/opens/opening/opened/start/starts/starting/begin/begins/beginning/commence/commences",
    UNITS: "polling unit/polling units/polling station/polling stations/polling centre/polling centres/polling center/polling centers/polling booth/polling booths/voting centre/voting centres/voting center/voting centers/voting point/voting points/voting station/voting stations/pu/pus/polling place/polling places/all polling units",
    NOON: "12 noon/noon/midday/mid day/twelve noon/12 oclock/twelve oclock/12 oclock noon/12 oclock in the afternoon/12 in the afternoon/12 oclock afternoon/12 afternoon/12 sharp/12 noon sharp",
    VOTE: "cast your vote/cast your votes/cast their votes/cast their vote/cast a vote/cast vote/cast your ballot/cast ballots/to vote",
    CAN: "can/able to/are able to/be able to/will be able to/allowed to/are allowed to/allow/allows/allowed/let/permitted/permit/is possible to",
    "CAN-": "can not/unable to/not able to",
    REQ: "must/need/needs/needed/required/require/requires/requirement/compulsory/mandatory/have to/has to/a must/necessary/need to/needs to/is required/demand/demanded/requested/request",
    HAVE: "with/get/show/bring/carry/present/possess/own/who have/that have/who has/having/holding/hold a/holders of",
    "HAVE-": "without/with no/who do not have/who has no/who have no/lacking",
    ONLY: "only/solely/alone/exclusively",
    ENOUGH: "enough/sufficient/adequate",
    IF: "if/in case",
    BEFORE: "before/before you can/before you/before they/prior to",
    DECIDE: "decided/decide/written/write/fixed/fix/settled/predetermined/ready/prepared/chosen/choose/picked/selected/known/rigged/concluded/arranged/determined/finalised/finalized/sorted",
    RESULT: "results/result/outcome/winner/winners/the winner/election results/election result/final results",
    BVAS: "bvas/bvas machine/bvas machines/bvas device/bvas devices/accreditation machine/accreditation machines/card reader/card readers/bimodal voter accreditation system",
    USE: "used/use/deployed/deploy/utilised/utilized/employed",
    WORK: "work/works/working/function/functional",
    ACCEPT: "accepted/accept/valid/recognised/recognized/honoured/honored/usable/acceptable/accepting",
    "ACCEPT-": "rejected/reject/invalid/useless/refused/refuse/cancelled/canceled/void/worthless/turned away/disqualified/sent back",
    OLD: "old/expired/expire/expires/outdated/expiring",
    PVC: "pvc/permanent voter card/permanent voters card/permanent voter cards/permanent voters cards/voter card/voters card/voter cards/voters cards/voter id/vin/voter identification number/pvc number/pvc numbers/voter card number/pvc details/your pvc",
    NIN: "nin/nin number/national identity number/national identification number/national id number/nin slip",
    CARD: "party card/party cards/party membership card/party membership cards/party member card/party id card/party id/membership card/membership cards/proof of party membership/political party card/party membership id/membership card of a political party/membership card of any political party",
    PARTY: "party/parties/political party",
    MEANS: "sms/text/text message/text messages/online/internet/website/app/application/mobile app/phone/phones/mobile phone/mobile phones/handset/whatsapp/ussd/ussd code/short code/shortcode/e voting/online voting app/voting app/online app/e voting app/mobile application/electronically/smartphone/your phone/a text/an sms/sending an sms/sending sms/text messaging",
    HOME: "from home/from your house/from your home/from the comfort of your home/from your room/at home",
    BUS: "bus/buses/bus service/transport/ride/rides/shuttle/shuttles/vehicle/vehicles/transportation/transport service/bus services",
    FREE: "free/free of charge/at no cost",
    BVN: "bvn/bank verification number/bvn number",
    SEND: "send/submit/provide/give/drop/enter/register with/fill in/fill/share/supply/sending",
    CARRY: "carry you/take you/convey/convey you/take voters/carry voters",
    WEEK1: "next week/the following week/following week/coming week/the coming week/next saturday/a week/one week/1 week/seven days/7 days/a week later/one week later/by a week/by one week/a week from now/one week from now/the next week/a weeks time",
    SAT: "saturday/this saturday/on saturday/sat",
    CONJ: "and/or/plus/as well as/and also/and your",
    NEG: "not/no/never/nobody/no one/none/nothing/neither/nor/no longer/not be/will not/do not/does not/did not/is not/are not/was not/were not/has not/have not",
    Q: "is it true/true or false/any truth/can anyone confirm/who said/is this true/really true/confirm this/is that so/what if/why",
    DOUBT: "false/fake/lie/lies/lying/hoax/rumour/rumours/rumor/rumors/untrue/not true/unfounded/misinformation/disinformation/debunk/debunked/denies/deny/denied/scam/fact check/fact checked/wrong/nonsense/propaganda/claim/claims/claimed/alleged/allegedly/reportedly/supposedly/so called/joke/kidding/satire/parody/false alarm/ignore/fabricated/baseless/misleading",
    HEDGE: "may/might/could/would/should/ought/maybe/perhaps/possibly/probably/likely/unlikely/plan/plans/planning/planned/considering/consider/considers/propose/proposes/proposed/want/wants/wanted/hope/hopes/wish/pray/dream/think/believe/suppose/expected/expect/soon/later/might be/rumoured/speculation/suggest/suggests/suggested/proposal/intend/intends",
  },
  pcm: {
    IGN: "na/dey/don/go/wey/say/o/oo/ooo/sha/abeg/am/e/for/di/dis/dat/de/sef/jare/ehn/eh/abi na/oya/chai/haba/kai/nawa/wahala dey/my people/una hear/make una hear/abeg hear/hear this/hear am/dem dey/e don/e go/sotey/wella/kpatakpata/finish finish/as e be so/now now/sharp sharp/ehen/omo",
    FILL: "dis year/this year na/dis time/dis election/for election day/for dis election/for this election/for the election/again/from now go/for 2027",
    AGENT: "dem/inec people/the people for inec/oga inec",
    YOU: "una/everybody/all of una/una all/una people",
    ALREADY: "finish/don already/before before/since",
    SAY: "talk say/talk am/don talk/talk/don announce/announce am/inec talk/dem talk say/don confirm",
    MOVE: "shift am/move am/don shift/don move/push am/carry go/postpone am",
    CLOSE: "go close/don close",
    VOTE: "cast vote/vote am",
    CAN: "fit/fit now/now fit/don fit/go fit/fit to/gree make/gree",
    "CAN-": "no fit/no go fit/no fit to",
    REQ: "must carry/need am",
    HAVE: "wey get/wey carry/wey hold/hold",
    "HAVE-": "wey no get/wey no carry",
    DECIDE: "don ready/ready already/cook/cooked/don cook",
    RESULT: "result sheet",
    WORK: "go work",
    ACCEPT: "collect/take am",
    OLD: "don expire/wey don expire/don old/wey don old/tey",
    MEANS: "una phone/your phone/phone dey/sms dey",
    BUS: "motor/motors/keke/danfo/bus wey go",
    CARRY: "carry una/carry us/carry people/carry everybody/take una",
    WEEK1: "week wey dey come/next week o/one week time/for next week",
    NEG: "no go/no be/no dey/never/no more",
    Q: "abi/shey/sebi/e true say/na true/wetin/true true/who talk say/how far",
    DOUBT: "na lie/lie lie/no be true/fake news/na scam/gist/na rumour",
    HEDGE: "make/wan/fit be/maybe na/e fit/dem fit/dem dey plan/dey plan",
  },
  ha: {
    IGN: "a/ga/na/ne/ce/cewa/shi/ita/su/ku/ka/ki/ta/mu/wannan/wadannan/da wuri ba/dai/fa/kam/kuma dai/don allah/yan uwa/yanuwa/jamaa/haba/kai/wallahi/ya/yi/ake/ana/ne kadai ba/da ya/to/kawai dai/lambar/lamba/dinku/dinka/naku/naka/nasu/ga duk/duka/dukkan/duk/kowane/ku sani/sanarwa/labari/gaggawa/yan najeriya/za a yi/ta hanyar/hanyar/ta cikin/cikin/daga yanzu/an sanar/sanar",
    FILL: "yanzu/a yanzu/a wannan karon/wannan karon/bana/a bana/a zabe mai zuwa/ranar zabe/a ranar zabe/a 2027/kuma/har yanzu/a wannan zabe/zaben nan/a zaben nan",
    AGENT: "inec ta/hukumar zabe/hukumar zabe ta/hukumar inec/hukumar/an/sun/za a/inec za ta",
    YOU: "kowa/kowa da kowa/mutane/masu zabe/mutum/masu kada kuria/yan kasa/ka/ku/kun/kuna/kana/kina/yana/suna",
    PRES: "shugaban kasa/shugabancin kasa/na shugaban kasa/zaben shugaban kasa na",
    WILL: "za/zai/za su/za ta/za ku/za ka/zasu/zata/zaa",
    ALREADY: "riga/an riga an/tuni/tun da wuri/sun riga sun/riga an",
    SAY: "ta ce/ta sanar/ta bayyana/sun ce/ya ce/ta tabbatar",
    ELECTION: "zabe/zaben/zaben shugaban kasa/ranar zaben/babban zabe/babban zaben",
    MOVE: "dage/dage zabe/an dage/jinkirta/matsar da/matsa/dagewar/dagewa/mayar/mayar da/koma",
    CLOSE: "rufe/kulle/rufewa/rufe su/tsayar/kare zabe",
    OPEN: "bude/budewa/fara/farawa",
    UNITS: "rumfar zabe/rumfunan zabe/wuraren zabe/wurin zabe/runfunan zabe/rumfuna/rumfar kada kuria/wuraren kada kuria/rumfuna zabe/runfar zabe",
    NOON: "karfe sha biyu na rana/karfe 12 na rana/karfe goma sha biyu/karfe goma sha biyu na rana/karfe sha biyu/sha biyu na rana/12 na rana/tsakar rana/rana tsaka/karfe 12",
    VOTE: "kada kuria/jefa kuria/kada kuriarku/jefa kuriarku/yi zabe/yin zabe/kada kuriar/kada kuriunku/zabi/zaba",
    CAN: "iya/zai iya/za su iya/za ku iya/za ka iya/kuna iya/kana iya/samu damar",
    REQ: "dole/wajibi/ana bukatar/bukatar/bukata/tilas/sai an/dole ne",
    HAVE: "da/kana da/kuna da/yana da/mai/masu/wanda yake da/wadanda ke da/wadanda suke da/nuna/kawo/rike/riko/ka nuna/ku nuna",
    "HAVE-": "ba tare da/bashi da/baka da/babu shi",
    ONLY: "sai/kadai/kawai",
    ENOUGH: "isa/ya isa/ishe",
    IF: "idan/in/muddin",
    BEFORE: "kafin/kafin ka/kafin ku/kafin a",
    DECIDE: "yanke/shirya/rubuta/tsara/san/sani/gama/an san/zaba/zabi",
    RESULT: "sakamako/sakamakon/sakamakon zabe/wanda zai ci/wanda zai yi nasara",
    BVAS: "naurar bvas/naurorin bvas/injin bvas",
    USE: "amfani da/yi amfani da/yin amfani da/aiki da",
    WORK: "aiki/yi aiki",
    ACCEPT: "karba/karbi/karbar/amince da/amince",
    "ACCEPT-": "kin karba/watsi da/soke",
    OLD: "tsohon/tsoho/tsofaffin/tsoffin/tsofin/da ya kare/da ya tsufa/ya kare/ya tsufa/wanda ya kare/kare aiki",
    PVC: "katin zabe/katin pvc/katunan zabe/katin zabenku/katin zaben/katin masu zabe",
    NIN: "lambar nin/shaidar dan kasa/lambar shaidar dan kasa/katin shaidar dan kasa/lambar dan kasa",
    CARD: "katin jamiyya/katin zama dan jamiyya/katin dan jamiyya/katin jamiyyar siyasa/katin jamiyyarku/katin membobin jamiyya",
    PARTY: "jamiyya/jamiyyar/jamiyyu",
    MEANS: "sakon waya/sakon text/waya/wayar hannu/manhaja/manhajar zabe/manhajar yanar gizo/manhaja ta yanar gizo/yanar gizo/intanet/wayarku/wayarka/sakon kar ta kwana/sakon sms",
    HOME: "daga gida/a gida",
    BUS: "mota/motoci/bas/motar bas/motocin bas/abin hawa/motar",
    FREE: "kyauta/na kyauta",
    SEND: "turo/aiko da/aika/bayar da/ba da/cika/yi rijista da/aiko/tura mana",
    CARRY: "kai ku/za ta kai ku/zai kai ku/za su kai ku/kai mutane/dauke ku",
    WEEK1: "mako mai zuwa/satin gobe/sati mai zuwa/makon gobe/mako na gaba/sati na gaba/zuwa mako mai zuwa/mako guda/sati guda/mako daya/sati daya/kwana bakwai/sai mako mai zuwa",
    SAT: "asabar/ranar asabar",
    CONJ: "kuma/sannan/tare da/da kuma/ko kuma",
    NEG: "babu/bai/bata/basu/kada/kar",
    Q: "shin/ko gaskiya ne/gaskiya ne/da gaske ne/da gaske/me yasa/ina gaskiya",
    DOUBT: "karya/karya ce/karya ne/jita jita/labarin karya/ba gaskiya/yaudara/zamba/wai/an ce/ance/rade radi",
    HEDGE: "ana so/suna so/ina so/muna so/na so/sun so/watakila/kila/mai yiwuwa/yiwuwa/ana shirin/shirin/suna shirin/zata iya yiwuwa/nema/roki/nemi",
  },
  yo: {
    IGN: "ni/naa/yi/yii/o/oo/ooo/jo/e jowo/ejowo/sa/re/yin/won yin/tiwa/wa/si/fun/lati/ki e to/ki o to/ki e to le/ki a to/ki won to/pe/pelu/nipase/lori/lati ori/ninu/fi/ati pe/gbogbo/awon/eyi/ikede/eyin eniyan/e ku ojumo/naa ni/nitori naa/sugbon/to ba/nibi/nkan/lo si/se",
    FILL: "bayii/lodun yii/ni odun yii/odun yii/mo/ni ojo idibo/lojo idibo/ojo idibo/ninu idibo to n bo/ninu ibo to n bo/ni idibo to n bo/ninu idibo yii/idibo to n bo yii/ni 2027/2027/titi lai/lasiko yii/nigba yii",
    AGENT: "won/inec/ajo inec/ajo eleto idibo/ajo to n seto idibo/ijoba",
    YOU: "e/eyin/awon oludibo/oludibo/gbogbo eniyan/eniyan/awon eniyan/a/enikeni/eni/awa",
    PRES: "aare/sipo aare/ipo aare",
    WILL: "yoo/maa/a maa/yio/o maa/maa n/yo",
    ALREADY: "tele/sile/tetele/ti pe",
    SAY: "won ni/so pe/kede pe/ti kede/kede",
    ELECTION: "idibo/ibo/eto idibo/idibo aare/ibo aare/idibo gbogbogbo",
    MOVE: "sun/sun siwaju/sun si/sun sehin/gbe idibo/fa idibo seyin/siwaju/seyin",
    CLOSE: "pa/ti pa/pa ibudo/tilekun/ti ilekun",
    OPEN: "si sile/bere/sile ibudo",
    UNITS: "ibudo idibo/ibudo ibo/ile idibo/awon ibudo idibo/gbogbo ibudo idibo",
    NOON: "agogo mejila/aago mejila/agogo mejila osan/aago mejila osan/agogo 12/aago 12/agogo 12 osan/aago 12 osan/osan gangan/ososan/deede agogo mejila/deede aago mejila",
    VOTE: "dibo/lati dibo/fi dibo/di ibo/dibo yin",
    CAN: "le/a le/e le/le dibo pelu",
    "CAN-": "ko le/ko ni le/e ko le/ko lee",
    REQ: "gbodo/nilo/ni lati/dandan/gbodo ni/gbodo mu/se dandan/ye ki",
    HAVE: "mu/ni kaadi/fi han/han/gbe dani/mu dani/dani/to ni/ti o ni/ti won ni/awon to ni/eni to ni",
    "HAVE-": "lai si/lai ni/laisi/to ko ni/ti ko ni/eni ti ko ni/ti ko ba ni",
    ONLY: "nikan/kiki/nikansoso",
    ENOUGH: "to/tito",
    "ENOUGH-": "ko to/ko tito",
    IF: "ti e ba/ti o ba/bi e ba/bi o ba/ti a ba/ti eniyan ba",
    "IF NEG": "ti e ko ba/ti o ko ba/bi e ko ba/bi o ko ba/ti eniyan ko ba",
    DECIDE: "pinnu/ti pinnu/kede esi/seto",
    RESULT: "esi/abajade/esi idibo/esi ibo/abajade idibo/eni to maa wole/eni ti yoo wole",
    BVAS: "ero bvas/awon ero bvas",
    USE: "lo bvas",
    WORK: "sise/sisẹ/wulo",
    ACCEPT: "gba/gba won/fowo si",
    "ACCEPT-": "fagile",
    OLD: "atijo/to ti pe/ti o ti pe/to ti gbo/to ti lo koja/ti pari/to ti pari/ti o ti pari",
    PVC: "kaadi idibo/kaadi oludibo/kaadi idibo yin/pvc yin",
    NIN: "nomba idanimo/nomba idanimo orile ede/nomba idanimo omo orile ede/nomba nin",
    CARD: "kaadi egbe/kaadi egbe oselu/kaadi omo egbe/kaadi party/kaadi egbe oloselu/kaadi omo egbe oselu",
    PARTY: "egbe/egbe oselu/egbe oloselu",
    MEANS: "atejise/ifiranse/foonu/foonu yin/ero ayelujara/ayelujara/intaneeti/aapu/app idibo/aapu idibo/ero alagbeka/ifiranse sms",
    HOME: "lati ile/ni ile/nile",
    BUS: "oko/boosi/moto/oko ofe/oko boosi",
    FREE: "ofe/lofe",
    SEND: "ranse/fi ranse/foruko sile pelu",
    CARRY: "gbe yin/gbe e/maa gbe yin/yoo gbe yin/gbe yin lo",
    WEEK1: "ose to n bo/ose ti n bo/ose to nbo/ose ti o n bo/ose keji/ose kan/ose to mbo/ose ti mbo/si ose to n bo/di ose to n bo/titi ose to n bo",
    SAT: "satide/ojo satide/satide yii",
    CONJ: "ati/tabi/abi/pelu ati",
    NEG: "ko/kii/ki i/ki yoo/ko ni/ma se/rara/kii se/ki i se",
    AMBIG: "ma/o le/o ni/o gbodo/o si/o ko/ti ko",
    Q: "se/nje/sebi/se loto/se ooto/ooto ni/otito ni/se otito/bawo/kilode/ki lo de",
    DOUBT: "iro/iro ni/iro nla/aheso/ahesọ/agbasọ/agbaso/ofege/jibiti/ayederu/ko si ooto/ki i se otito",
    HEDGE: "boya/o seese/seese/fe/n gbero/gbero/le je/a gbo pe/n ro",
  },
  ig: {
    IGN: "na/n/nke/ya/ahu/a/e/biko/ndi be anyi/umunna/ka/kwa/o/oo/gi/unu ndi/niile/dum/onye obula/ozi/ozi oma/mara/maara/ihe/ihe a/nke a/ka anyi/site na/iji ya/ma/ugbua/taa/gaa/ruo/rue/ga n/nke gi/nke unu/ya bu",
    FILL: "ugbu a/n afo a/afo a/ozo/n ubochi ntuli aka/ubochi ntuli aka/na ntuli aka a/na ntuli aka na abia/n ntuli aka na abia/n ntuli aka a/ma oli/n 2027/2027/ugbua",
    AGENT: "ha/inec/ndi inec/ndi otu inec/ulo oru inec",
    YOU: "i/unu/anyi/ndi mmadu/mmadu niile/ndi ntuli aka/ndi niile/mmadu/onye/ndi/onye o bula",
    PRES: "onye isi ala/onyeisiala/president/onye isi obodo",
    WILL: "ga/ga a/ga e/aga/ga eme",
    ALREADY: "ugbua ugbua/tupu oge/agbanyela",
    SAY: "kwuru na/kwuru/kwupuru/kpọsara/kposara",
    ELECTION: "ntuli aka/ntuliaka/ituli aka/votu/vootu/ntuli aka onye isi ala",
    MOVE: "ebugharila/ebughariala/ebugharigo/bughariri/ebugarila/kwagharia/kwagharila/akwagharila/ebufeela/bufere/bugharia/ebughariela/abugharila",
    "MOVE-": "ebugharighi/bugharighi/akwagharighi",
    CLOSE: "emechi/mechie/emechisi/akwusi/kwusi/emechi uzo/mechi",
    OPEN: "emepe/mepee/mepe/amalite",
    UNITS: "ebe ntuli aka/ebe a na atu vootu/ebe ana atu vootu/ebe a na atu votu/ebe ntuliaka/ebe niile a na atu vootu/ebe ntuli aka niile",
    NOON: "elekere iri na abuo/elekere 12/etiti ehihie/elekere iri na abuo nke ehihie/elekere 12 nke ehihie/n etiti ehihie/n elekere iri na abuo",
    VOTE: "tuo vootu/itu vootu/atu vootu/tu vootu/itu votu/tuo votu/atu votu/itunye vootu/tunye vootu/ime ntuli aka/itu vote/tuo vote/atu vote/ga atu vootu",
    CAN: "nwere ike/nwezi ike/ga enwe ike/ga enwe ike/nwee ike/kwe/ekwe",
    "CAN-": "enweghi ike/nweghi ike/agaghi enwe ike/enwechaghi ike",
    REQ: "aghaghi/ghaghi/kwesiri/kwesiri ka/achoro/choro/a choro/o di mkpa/mkpa",
    "REQ-": "achoghi/choghi/a choghi/o dighi mkpa",
    HAVE: "nwere/enwe/nwe/egosi/gosi/igosi/eweta/weta/iweta/inwe/ndi nwere/onye nwere/enweriri/nwee",
    "HAVE-": "enweghi/nweghi/na enweghi/onye na enweghi/ndi na enweghi/ndi enweghi",
    ONLY: "naani/nani/sooso",
    ENOUGH: "ezu/ezuru",
    "ENOUGH-": "ezughi/ezughi oke",
    IF: "o buru na/ma o buru na/oburu na/obu na",
    BEFORE: "tupu/tupu i/tupu unu",
    DECIDE: "kpebiela/ekpebiela/deela/kpebigo/kpebiri/dechaala/edeela/kpebie/akpebiela/mala/marala",
    "DECIDE-": "kpebibeghi/kpebighi/ekpebibeghi/edebeghi",
    RESULT: "rizootu/rizotu/rizolt/nsonaazu/onye ga emeri/onye meriri/result",
    BVAS: "igwe bvas",
    USE: "eji/iji/ji",
    "USE-": "ejighi",
    WORK: "aru oru/ru oru",
    ACCEPT: "anabata/nabata/anara/nara/anakwere/ire",
    "ACCEPT-": "adighi ire/adighizi ire/abaghi uru/abaghizi uru/jụ/ajuola",
    OLD: "ochie/mere ochie/gafere oge/nke gafere oge/agafeela oge",
    PVC: "kaadi ntuli aka/kaadi votu/kaadi vootu/kaadi ntuliaka",
    NIN: "nomba nin/njirimara mba/njirimara obodo/nomba njirimara",
    CARD: "kaadi pati/kaadi otu/kaadi otu ndoro ndoro ochichi/kaadi ndi otu/kaadi onye otu/kaadi pati ndoro ndoro",
    PARTY: "pati/otu ndoro ndoro ochichi",
    MEANS: "ekwenti/ekwe nti/intaneti/ozi sms/ozi ekwenti/ekwenti gi/ekwenti unu",
    HOME: "n ulo/site n ulo/n ulo gi",
    BUS: "ugbo ala/ugboala/bos/moto/ugbo ala efu",
    FREE: "n efu/efu/na efu",
    SEND: "zite/ziga/nye/tinye/wetanu/zitenu/eziga/izite",
    "SEND-": "ezitela/ezigala/enyela/etinyela",
    CARRY: "ebu unu/ga ebu unu/buru unu/ebu gi",
    WEEK1: "izu na abia/izu ozo/izu na esota/otu izu/izu na abianu/izu nke abia/izu na abia a",
    SAT: "satodee/ubochi satodee",
    CONJ: "ma o bu/maobu/ma obu/na kwa",
    NEG: "agaghi/gaghi/anaghi/adighi/o bughi/abughi/ọ bughi/agaghị/eme ghi/nweghi ihe",
    Q: "o bu eziokwu/eziokwu/kedu/olee/gini mere/o bu n ezie",
    DOUBT: "okwu ugha/ugha/asiri/wayo/aghugho/ozi ugha/ozi asi/asi",
    HEDGE: "ma eleghi anya/eleghi anya/enwere ike/nwere ike ime/na eche/chọrọ/na atụ anya/ma ọ ga",
  },
};

/** Slot values that may carry "-" (negated). */
const ACTIONS = new Set("MOVE HOLD CLOSE OPEN VOTE USE WORK ACCEPT OLD REQ HAVE CAN ENOUGH DECIDE SEND CARRY".split(" "));
/** Things a person can have, show or be asked for. */
const DOCS = new Set("NIN CARD PVC BVN".split(" "));
/** Words that only set the scene: dropped from the clause. */
const DROP = new Set("IGN FILL AGENT YOU PRES WILL ALREADY".split(" "));
/** Words that stop the check. */
const BLOCK: Record<string, string> = { Q: "asks a question", DOUBT: "doubts, denies or reports the claim", HEDGE: "says maybe, should or plan", AMBIG: "a word with two opposite readings" };

interface Tok { t: string; neg: boolean; w: string }

/** Phrase to slot values, all languages together. Built once. */
let TABLE: Map<string, string[]> | undefined;
let LONGEST = 1;
function table(): Map<string, string[]> {
  if (TABLE) return TABLE;
  const m = new Map<string, string[]>();
  for (const lang of Object.keys(LEX) as Lang[])
    for (const [tag, list] of Object.entries(LEX[lang]))
      for (const p of list.split("/").map((x) => x.trim().replace(/\?$/, "")).filter(Boolean)) {
        // The first language to list a phrase decides it. English comes first.
        if (!m.has(p)) m.set(p, tag.split(" "));
        LONGEST = Math.max(LONGEST, p.split(" ").length);
      }
  return (TABLE = m);
}

/** How many entries each language's word lists hold. For the report. */
export function lexiconSize(): Record<Lang, number> {
  const out = {} as Record<Lang, number>;
  for (const lang of Object.keys(LEX) as Lang[]) out[lang] = Object.values(LEX[lang]).reduce((n, l) => n + l.split("/").filter((x) => x.trim()).length, 0);
  return out;
}

/** Words that need their neighbours to be read. */
const SPECIAL: Record<string, string> = { with: "WITH", ko: "KO", ti: "TI", sun: "SUN", tura: "TURA", daga: "DAGA", mo: "MO", lo: "LO", ba: "BA", da: "WITH" };

/** Splits one clause into slot values. Unknown words come back as "?word". */
function tag(words: string[]): Tok[] {
  const tb = table();
  const out: Tok[] = [];
  for (let i = 0; i < words.length; ) {
    let hit = 0;
    for (let n = Math.min(LONGEST, words.length - i); n >= 1; n--) {
      const p = words.slice(i, i + n).join(" ");
      if (n === 1 && Object.hasOwn(SPECIAL, p)) { out.push({ t: SPECIAL[p], neg: false, w: p }); hit = 1; break; }
      const tags = tb.get(p);
      if (tags) {
        for (const x of tags) out.push({ t: x.replace(/-$/, ""), neg: x.endsWith("-"), w: p });
        hit = n;
        break;
      }
    }
    if (!hit) { out.push({ t: "?", neg: false, w: words[i] }); hit = 1; }
    i += hit;
  }
  return out;
}

export interface ClauseResult { key: string | null; reason: string }

/** English questions start with a helping verb: "Has INEC moved ...", "Can we vote ...". */
const ASK_START = /^(?:has|have|is|are|was|were|will|can|could|did|does|do you|do they|do we|should|would|shall|must you|must we|is it|are you|wont|isnt|se|nje|shin|abi|shey|sebi)\b/;

/** One clause to a sorted key such as "ACCEPT- OLD PVC", or a reason why not. */
export function clauseKey(text: string): ClauseResult {
  const words = text.split(" ").filter((w) => w && w !== "," && w !== "|");
  if (!words.length) return { key: null, reason: "empty" };
  if (ASK_START.test(words.join(" ")) && !/^do not\b/.test(words.join(" "))) return { key: null, reason: BLOCK.Q };
  let toks = tag(words);
  const unknown = toks.find((x) => x.t === "?");
  if (unknown) return { key: null, reason: "a word the lists do not know" };
  const blocked = toks.find((x) => Object.hasOwn(BLOCK, x.t));
  if (blocked) return { key: null, reason: BLOCK[blocked.t] };
  // Pidgin "dem for shift" (would have shifted), Hausa "da za a dage" (had they postponed): not a statement.
  if (toks.some((x, i) => x.w === "for" && ACTIONS.has(toks[i + 1]?.t)) || words[0] === "da") return { key: null, reason: BLOCK.HEDGE };
  const has = (t: string) => toks.some((x) => x.t === t);

  // SAY only after INEC or "they": "INEC announced". Anyone else is not the claim.
  toks = toks.filter((x, i) => !(x.t === "SAY" && i > 0 && toks[i - 1].t === "AGENT"));
  if (has("SAY")) return { key: null, reason: "someone other than INEC says it" };
  toks = toks.filter((x) => !DROP.has(x.t));
  const is = (t: string) => toks.some((x) => x.t === t);

  // Words with two readings, settled by the rest of the clause.
  const acts = () => toks.filter((x) => ACTIONS.has(x.t)).length;
  for (let i = 0; i < toks.length; i++) {
    const x = toks[i];
    if (x.t === "KO") {
      // Hausa "ko" (or) between two things of one kind; Yoruba "ko" (not) otherwise.
      const a = toks[i - 1]?.t, b = toks[i + 1]?.t;
      x.t = a && a === b && !ACTIONS.has(a) ? "CONJ" : "NEG";
    } else if (x.t === "TI") {
      // Yoruba "ti": perfect, "if", or "shut". Shut only beside polling units and noon with no other verb.
      if (is("UNITS") && is("NOON") && !is("CLOSE") && !is("OPEN")) {
        if (words.includes("si") || words.includes("sile")) return { key: null, reason: BLOCK.AMBIG };
        x.t = "CLOSE";
      } else x.t = "IGN";
    } else if (x.t === "SUN") x.t = acts() ? "IGN" : "MOVE"; // Hausa "sun" (they have), Yoruba "sun" (postpone)
    else if (x.t === "TURA") x.t = is("BVN") ? "SEND" : is("ELECTION") ? "MOVE" : "AMBIG";
    else if (x.t === "DAGA") x.t = is("ELECTION") && is("WEEK1") ? "MOVE" : "AMBIG";
    else if (x.t === "MO") x.t = is("RESULT") ? "DECIDE" : "IGN"; // Yoruba "mo": know, or "any more"
    else if (x.t === "LO") x.t = is("BVAS") ? "USE" : "IGN"; // Yoruba "lo": use, or go
    else if (x.t === "WITH") {
      // "with" or "da" before something you have, in a clause about voting: having it.
      const nxt = toks.slice(i + 1).find((y) => y.t !== "IGN");
      x.t = nxt && DOCS.has(nxt.t) && (is("VOTE") || is("ELECTION") || is("CAN")) ? "HAVE" : "IGN";
    }
  }
  if (toks.some((x) => x.t === "AMBIG")) return { key: null, reason: BLOCK.AMBIG };
  toks = toks.filter((x) => x.t !== "IGN");

  // Hausa "ba ... ba": a second "ba" closes the first ("bai ... ba", "ba tare da ... ba" too).
  let open = 0;
  for (const x of toks) {
    if (x.t === "BA") { if (open) { x.t = "IGN"; open--; } else { x.t = "NEG"; open++; } }
    else if (/^(?:bai|bata|basu|ba tare da)$/.test(x.w) && (x.t === "NEG" || x.neg)) open++;
  }
  toks = toks.filter((x) => x.t !== "IGN");

  // Polarity: "not" belongs to the next verb; "no NIN" means not having it.
  const out: Tok[] = [];
  let pending = false;
  for (let i = 0; i < toks.length; i++) {
    const x = toks[i];
    if (x.t === "NEG") { pending = !pending; continue; }
    if (pending && (DOCS.has(x.t) || x.t === "BVAS") && toks[i - 1]?.t === "NEG") { out.push({ t: "HAVE", neg: true, w: "" }, x); pending = false; continue; }
    if (ACTIONS.has(x.t) || x.t === "ELECTION") { out.push({ ...x, neg: x.neg !== pending }); pending = false; continue; }
    out.push(x);
  }
  if (pending) return { key: null, reason: "a 'not' with nothing to deny" };

  // Same meaning, said another way.
  const bag = new Map<string, boolean>();
  for (const x of out) {
    if (x.t === "CONJ") continue;
    if (bag.has(x.t) && bag.get(x.t) !== x.neg) return { key: null, reason: "says a thing and its opposite" };
    bag.set(x.t, x.neg);
  }
  const on = (t: string) => bag.get(t) === false;
  const off = (t: string) => bag.get(t) === true;
  const any = (t: string) => bag.has(t);
  const del = (...ts: string[]) => ts.forEach((t) => bag.delete(t));
  const doc = [...bag.keys()].some((t) => DOCS.has(t));
  const eNeg = bag.get("ELECTION");
  if (any("MOVE")) {
    if (eNeg) return { key: null, reason: "a 'not' with nothing to deny" };
  } else if (any("CLOSE") && any("ELECTION")) {
    if (eNeg) return { key: null, reason: "a 'not' with nothing to deny" };
    del("ELECTION"); bag.set("UNITS", false);
  } else if (any("ELECTION") && !any("VOTE") && (eNeg || any("CAN") || any("REQ") || any("ONLY") || any("HAVE"))) {
    del("ELECTION"); bag.set("VOTE", eNeg!);
  } else {
    if (eNeg) return { key: null, reason: "a 'not' with nothing to deny" };
    del("ELECTION");
  }
  if (off("VOTE")) { bag.set("VOTE", false); if (!any("CAN")) bag.set("CAN", true); else if (on("CAN")) return { key: null, reason: "says a thing and its opposite" }; }
  if (any("MEANS") && any("VOTE")) {
    del("USE", "SEND", "HOME");
    // "Vote by SMS" said as an order is the same claim; "bring your phone to vote" is not.
    if (!any("CAN") && on("VOTE") && ![...bag.keys()].some((t) => ACTIONS.has(t) && t !== "VOTE")) bag.set("CAN", false);
  }
  if (any("WORK")) { const n = bag.get("WORK")!; del("WORK"); if (any("BVAS")) bag.set("USE", n); else if (any("PVC") || any("OLD")) bag.set("ACCEPT", n); else bag.set("WORK", n); }
  if (any("CAN") && any("PVC") && any("OLD") && !any("VOTE") && !any("ACCEPT")) { bag.set("ACCEPT", bag.get("CAN")!); del("CAN"); }
  if (any("BVAS") && off("HAVE") && !any("USE")) { del("HAVE"); bag.set("USE", true); }
  if (any("ENOUGH")) del("ONLY");
  if (doc && any("VOTE") && !any("BVN")) {
    if (any("CARRY")) { bag.set("HAVE", bag.get("CARRY")!); del("CARRY"); }
    if (any("USE")) del("USE");
    const req = () => { del("ONLY", "CAN", "IF", "BEFORE"); bag.set("REQ", false); bag.set("HAVE", false); bag.set("VOTE", false); };
    if (on("REQ") && !off("HAVE") && !any("CAN")) req();
    else if (any("ONLY") && on("HAVE") && !off("CAN") && !off("REQ")) req();
    else if (off("HAVE") && off("CAN") && !any("REQ") && !any("ONLY")) req();
    else if (any("BEFORE") && on("HAVE") && !any("REQ") && !any("CAN")) req();
  }
  if (any("BUS")) del("CARRY");
  if (any("BVN") && (any("SEND") || any("REQ")) && !off("HAVE")) { const n = bag.get("SEND") ?? bag.get("REQ")!; del("SEND", "REQ", "HAVE"); bag.set("REQ", n); }
  if (any("RESULT") && any("DECIDE")) del("ALREADY");
  const key = [...bag].map(([t, n]) => (n ? `${t}-` : t)).sort().join(" ");
  return key ? { key, reason: "" } : { key: null, reason: "says nothing" };
}

/** A question or a word of doubt anywhere, even in a harmless part, stops the check. */
export function globalBlock(text: string): string | null {
  if (text.includes("?")) return BLOCK.Q;
  const toks = tag(text.split(" ").filter((w) => w && w !== "," && w !== "|"));
  for (const x of toks) if (x.t === "DOUBT" || x.t === "Q") return BLOCK[x.t];
  return null;
}

// ---------------------------------------------------------------------------

/** Parts are the pieces between commas and full stops, already trimmed of openers. */
export interface SlotFrame {
  /** Every clause key any understood text of the fact-check makes. */
  all: Set<string>;
  /** For each understood text, the keys it makes. A message must make all of one. */
  texts: string[][];
}

/** A part that starts like this needs the next part: "If you have no NIN, you cannot vote". */
const LEADS_ON = /^(?:if|without|with no|no|idan|in|ti|bi|o buru na|ma o buru na|lai|babu)\b/;
/** Words that cannot end a clause. */
const NEEDS_MORE = new Set("for to of by with at on in from the a an your their our my this that na ta da ni si pelu fun n gaa go wey say dey don is are was were be been has have will would can must not no and or then so but because if when after before than as".split(" "));

/** Words that cannot start a clause ("for results already decided"). */
const STARTS_LATE = new Set("for to of by with at on in from than as".split(" "));

/** The clause keys of one archived text, or null if any part is not understood. */
export function textKeys(parts: string[], extra: (p: string) => boolean): string[] | null {
  const keys: string[] = [];
  for (let i = 0; i < parts.length; i++) {
    let p = parts[i];
    if (extra(p)) continue;
    // "If you have no NIN, you cannot vote": the first part needs the second.
    while (i + 1 < parts.length && LEADS_ON.test(p) && clauseKey(p).key === null) p = `${p} ${parts[++i]}`;
    const k = clauseKey(p).key;
    if (k) { keys.push(k); continue; }
    // Two clauses joined by "and": both sides must hold a verb.
    const w = p.split(" ");
    let ok = false;
    for (let j = 1; j < w.length - 1 && !ok; j++) {
      if (!/^(?:and|kuma|sannan|ati|na)$/.test(w[j])) continue;
      const a = clauseKey(w.slice(0, j).join(" ")).key, b = clauseKey(w.slice(j + 1).join(" ")).key;
      if (a && b) { keys.push(a, b); ok = true; }
    }
    if (!ok) return null;
  }
  return keys.length ? keys : null;
}

export function buildFrame(textsParts: string[][], extra: (p: string) => boolean): SlotFrame | null {
  const texts = textsParts.map((p) => textKeys(p, extra)).filter((k): k is string[] => Boolean(k));
  if (!texts.length) return null;
  return { all: new Set(texts.flat()), texts };
}

/**
 * Does the message, cut into parts, make the archived claim? Each part may be a
 * harmless extra, a clause, two or three parts read as one clause, or one part
 * read as two clauses.
 */
export function checkSlots(parts: string[], frame: SlotFrame, extra: (p: string) => boolean): { same: boolean; reason: string } {
  const flip = (k: string) => k.split(" ").map((t) => (t.endsWith("-") ? t.slice(0, -1) : `${t}-`)).sort().join(" ");
  const reasons = new Set<string>();
  const ok = (p: string): string | null | undefined => {
    if (extra(p)) return undefined; // harmless, no key
    const r = clauseKey(p);
    if (r.key && frame.all.has(r.key)) return r.key;
    if (r.key) {
      // Name the nearest kind of difference, for the counts.
      const ts = r.key.split(" ");
      if ([...frame.all].some((k) => k === flip(r.key!) || k.split(" ").some((t) => ts.includes(t.endsWith("-") ? t.slice(0, -1) : `${t}-`)))) reasons.add("polarity differs from the claim");
      else reasons.add("a slot differs from the claim");
    } else reasons.add(r.reason);
    return null;
  };
  // reach[i]: sets of keys said by parts before i.
  const reach: Set<string>[] = parts.map(() => new Set<string>());
  reach.push(new Set());
  reach[0].add("");
  const add = (i: number, prev: string, keys: (string | undefined)[]) => {
    const s = new Set(prev ? prev.split("|") : []);
    for (const k of keys) if (k) s.add(k);
    reach[i].add([...s].sort().join("|"));
  };
  for (let i = 0; i < parts.length; i++) {
    for (const prev of reach[i]) {
      if (reach[i].size > 64) break;
      let joined = "";
      for (let n = 1; n <= 3 && i + n <= parts.length; n++) {
        // Parts are read together only after "if" or "without", as in the archived texts.
        if (n > 1 && !LEADS_ON.test(parts[i])) break;
        joined = n === 1 ? parts[i] : `${joined} ${parts[i + n - 1]}`;
        const k = ok(joined);
        if (k !== null) add(i + n, prev, [k]);
        if (n === 1) {
          const w = joined.split(" ");
          for (let j = 1; j < w.length; j++) {
            // Never cut after a word that needs what follows ("used for | results").
            if (NEEDS_MORE.has(w[j - 1]) || STARTS_LATE.has(w[j])) continue;
            const a = ok(w.slice(0, j).join(" "));
            if (a === null) continue;
            const b = ok(w.slice(j).join(" "));
            if (b !== null) add(i + 1, prev, [a, b]);
          }
        }
      }
    }
  }
  const ends = [...reach[parts.length]].map((s) => new Set(s ? s.split("|") : []));
  if (!ends.length) return { same: false, reason: `slots: ${[...reasons][0] ?? "not understood"}` };
  for (const said of ends) if (frame.texts.some((t) => t.every((k) => said.has(k)))) return { same: true, reason: "same subject, action, object, time and polarity as the claim" };
  return { same: false, reason: "slots: part of the claim is missing" };
}
