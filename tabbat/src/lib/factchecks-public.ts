/**
 * Real, public fact-checks by named Nigerian fact-checkers.
 *
 * These are NOT invented, unlike the seed data. Each entry points to the
 * outlet's own article, which is the authority. We store only:
 *   - the claim, in our own words,
 *   - a one or two sentence summary, in our own words (no article text),
 *   - the outlet's verdict mapped to a Tabbat rating, and the outlet's own label,
 *   - the outlet's name, the date it published, and the link.
 * Summaries are in English only. Other languages fall back to the English.
 * Variants are short phrasings we wrote ourselves, to help matching.
 * No party or candidate names appear here (tests/factchecks-public.test.ts).
 *
 * Every link was opened and checked on 8 December 2026. Each `cand-` comment
 * is the row in the selection list the team approved.
 *
 * OFF BY DEFAULT. None of these entries is loaded, shown or matched unless
 * both are true:
 *   1. the outlet has given written permission, recorded in LICENCE below
 *      (`allowed: true` and `permission: { date, by }`), and
 *   2. the server runs with TABBAT_PUBLIC_FACTCHECKS=on.
 * The setting alone does nothing: with no permission recorded, nothing loads.
 * Today no outlet has given permission. DUBAWA's terms allow use only for
 * "reporting and journalism" and forbid building a database of its work. CDD
 * publishes no reuse terms. So every entry stays here, ready, but switched off.
 * On start, tabbat.ts also removes any public entry that is not allowed from a
 * data store that loaded it before. See docs/datasheet.md, section 2a.
 */
import type { FactCheck, Lang, Rating } from "./types";

const CDD = "CDD West Africa Fact-Check";
const DUBAWA = "DUBAWA";

interface Entry {
  id: string;
  claim: string;
  variants: [Lang, string][];
  rating: Rating;
  /** The verdict exactly as the outlet labelled it. */
  label: string;
  summary: string;
  outlet: string;
  date: string;
  url: string;
}

const pub = (e: Entry): FactCheck => ({
  id: e.id,
  claim: e.claim,
  variants: e.variants.map(([lang, text]) => ({ lang, text })),
  rating: e.rating,
  summary: { en: e.summary },
  source: { name: e.outlet, url: e.url, label: e.label },
  // Midday in Nigeria, so the date shows the same in every time zone nearby.
  publishedAt: `${e.date}T12:00:00+01:00`,
  reviewerId: `public:${e.outlet}`,
  origin: "public",
});

/** What an outlet allows, and the written permission we hold, if any. */
export interface Licence {
  /** The site the articles are on. Checked against each link's host. */
  site: string;
  /** True only once written permission is recorded below. */
  allowed: boolean;
  /** Where the outlet's own terms are, if it publishes any. */
  terms?: string;
  /** When we last read the terms. */
  checked: string;
  why: string;
  /** Written permission: when it was given, and by whom at the outlet. Without it nothing loads. */
  permission?: { date: string; by: string };
}

/** The setting that turns public fact-checks on. It works only for outlets with recorded permission. */
export const PUBLIC_SWITCH = "TABBAT_PUBLIC_FACTCHECKS";

/** Reuse terms per publishing site. */
export const LICENCE: Record<"DUBAWA" | "CDD", Licence> = {
  DUBAWA: {
    site: "dubawa.org",
    allowed: false,
    terms: "https://dubawa.org/terms-of-use/",
    checked: "2026-12-10",
    why: 'Use is allowed only "within the lines of reporting and journalism", and the terms forbid "unauthorized creation of an electronic database constituting all or part of Dubawa\'s intellectual property". Other use needs permission from contact@dubawa.org. Not yet asked for or given.',
  },
  CDD: {
    site: "cddfactcheck.org",
    allowed: false,
    checked: "2026-12-09",
    why: "No published reuse terms. Permission not yet given.",
  },
};

export type LicenceKey = keyof typeof LICENCE;

/** Which licence covers a fact-check, from the host of its link. Undefined if no licence is known. */
export function licenceOf(f: FactCheck): LicenceKey | undefined {
  let host = "";
  try {
    host = new URL(f.source.url ?? "").hostname.replace(/^www\./, "");
  } catch {
    return undefined;
  }
  return (Object.keys(LICENCE) as LicenceKey[]).find((k) => LICENCE[k].site === host);
}

/** True only if the licence says allowed and a written permission (date and who) is recorded. */
export const hasPermission = (l: Licence | undefined): boolean =>
  Boolean(l?.allowed && l.permission && /^\d{4}-\d{2}-\d{2}$/.test(l.permission.date) && l.permission.by.trim());

/** True only when the entry's outlet has given recorded permission. Unknown sites never are. */
export const licenceAllows = (f: FactCheck): boolean => {
  const k = licenceOf(f);
  return k !== undefined && hasPermission(LICENCE[k]);
};

/** True when the server was started with the switch on. */
export const publicSwitchOn = (env: Record<string, string | undefined> = process.env): boolean => env[PUBLIC_SWITCH]?.trim().toLowerCase() === "on";

/** Every public fact-check we wrote up. None is loaded by default; see loadedPublicFactChecks. */
export const ALL_PUBLIC_FACTCHECKS: FactCheck[] = [
  // cand-02
  pub({
    id: "pub-cdd-vin-without-pvc",
    claim: "If you have no PVC, you can still vote with the last digits of your VIN after checking the INEC portal.",
    variants: [
      ["en", "No PVC? You can vote with the last five digits of your VIN"],
      ["en", "Check your VIN on the INEC portal and vote without your voter card"],
      ["pcm", "If you no get PVC, use the last five numbers for your VIN vote"],
    ],
    rating: "false",
    label: "False",
    summary: "This is false. The Electoral Act 2022 says you need your PVC to be accredited, and INEC kept its rule: no PVC, no vote.",
    outlet: CDD,
    date: "2023-01-26",
    url: "https://cddfactcheck.org/2023/01/26/are-you-eligible-to-vote-without-your-pvc/",
  }),
  // cand-03
  pub({
    id: "pub-cdd-cancel-2023-insecurity",
    claim: "INEC plans to cancel or postpone the 2023 general elections because of insecurity.",
    variants: [
      ["en", "INEC may cancel the 2023 elections because of insecurity"],
      ["en", "The 2023 general elections will be postponed over insecurity, INEC official says"],
      ["pcm", "INEC wan cancel 2023 election because of insecurity"],
    ],
    rating: "false",
    label: "False (in the conclusion; no formal label)",
    summary: "Reports cut short an official's remark about insecurity. The INEC chairman said the 2023 timetable was not changing.",
    outlet: CDD,
    date: "2023-01-17",
    url: "https://cddfactcheck.org/fact-check-does-inec-have-plans-to-cancel-or-postpone-elections/",
  }),
  // cand-04
  pub({
    id: "pub-cdd-epe-tippex-sheet",
    claim: "A presiding officer uploaded a result sheet altered with correction fluid (Tipp-Ex) to IReV for a polling unit in Epe, Lagos.",
    variants: [
      ["en", "Tipp-Ex result sheet from Epe uploaded on IReV"],
      ["en", "Presiding officer in Epe, Lagos uploaded a cancelled and rewritten result sheet to IReV"],
    ],
    rating: "true",
    label: "True",
    summary: "The altered sheet was on IReV for the named polling unit in Epe. The check is about the upload only. Collation was still going on at the time.",
    outlet: CDD,
    date: "2023-03-19",
    url: "https://cddfactcheck.org/fact-check-did-inec-officials-upload-manipulated-result-sheet-on-irev/",
  }),
  // cand-06
  pub({
    id: "pub-cdd-court-arrest-ex-chair",
    claim: "A court ordered the Inspector-General of Police to arrest the former INEC chairman for contempt.",
    variants: [
      ["en", "Court orders IGP to arrest former INEC chairman for contempt"],
      ["en", "Osogbo Federal High Court says police must arrest the past INEC chairman"],
    ],
    rating: "true",
    label: "TRUE",
    summary: "Media reports confirmed that a Federal High Court in Osogbo made this order, in a case brought by a political party.",
    outlet: CDD,
    date: "2025-10-10",
    url: "https://cddfactcheck.org/2025/10/10/fact-check-did-court-order-igp-to-arrest-immediate-past-inec-chair-mahmood-yakubu-for-contempt/",
  }),
  // cand-07
  pub({
    id: "pub-cdd-ondo-rec-sacked",
    claim: "Ondo State's Resident Electoral Commissioner was sacked before the 2024 governorship election.",
    variants: [
      ["en", "Ondo REC has been sacked ahead of the governorship election"],
      ["en", "INEC removes Ondo Resident Electoral Commissioner before the 2024 guber poll"],
      ["pcm", "Dem don sack Ondo REC before the governorship election"],
    ],
    rating: "false",
    label: "FALSE",
    summary: "No credible report backed this. An INEC update showed the commissioner was still in her post.",
    outlet: CDD,
    date: "2024-11-16",
    url: "https://cddfactcheck.org/2024/11/16/fact-check-has-ondo-rec-oluwatoyin-babalola-been-sacked-ahead-of-the-2024-guber-polls/",
  }),
  // cand-08
  pub({
    id: "pub-cdd-edo-fresh-guber",
    claim: "INEC will hold a fresh Edo governorship election to replace the governor-elect.",
    variants: [
      ["en", "INEC to conduct fresh governorship election in Edo"],
      ["en", "There will be a new Edo governorship election to replace the governor-elect"],
    ],
    rating: "misleading",
    label: "Misleading",
    summary: "The planned poll is a bye-election for seats in the state assembly that the winners left empty. It is not a new governorship election.",
    outlet: CDD,
    date: "2024-09-28",
    url: "https://cddfactcheck.org/2024/09/28/fact-check-how-true-are-reports-of-inec-planning-to-conduct-fresh-elections-in-edo/",
  }),
  // cand-09
  pub({
    id: "pub-cdd-edo-video-officer-altering",
    claim: "A video shows an INEC officer altering Edo governorship election results.",
    variants: [
      ["en", "Watch this INEC officer changing Edo election results"],
      ["en", "Video of INEC staff altering result sheets in the Edo governorship election"],
      ["pcm", "See video as INEC officer dey change Edo election result"],
    ],
    rating: "missing-context",
    label: "NO EVIDENCE",
    summary: "The video is real but too unclear to read what is written. Nothing shows the person works for INEC or that any result was changed.",
    outlet: CDD,
    date: "2024-09-28",
    url: "https://cddfactcheck.org/2024/09/28/fact-check-does-video-show-inec-officer-altering-results-in-edo-governorship-election/",
  }),
  // cand-10
  pub({
    id: "pub-cdd-okpella-ec8a",
    claim: "Form EC8A for polling unit 1, Okpella IV, Etsako East (Edo) shows more valid votes than accredited voters.",
    variants: [
      ["en", "Okpella IV polling unit result has more valid votes than accredited voters"],
      ["en", "Etsako East result sheet shows valid votes higher than accreditation"],
    ],
    rating: "true",
    label: "TRUE",
    summary: "The form does record more valid votes than accredited voters for that polling unit.",
    outlet: CDD,
    date: "2024-09-28",
    url: "https://cddfactcheck.org/2024/09/28/fact-check-form-ec8a-shows-higher-valid-votes-than-accredited-voters-in-pu-1-okpella-iv-etsako-east-lga/",
  }),
  // cand-13
  pub({
    id: "pub-cdd-edo-flood-bvas",
    claim: "INEC said flooding affected over 4,000 BVAS machines in Edo State.",
    variants: [
      ["en", "Flood damaged 4,000 BVAS machines in Edo, INEC says"],
      ["en", "INEC chairman says flooding hit more than 4,000 BVAS in Edo"],
    ],
    rating: "true",
    label: "TRUE",
    summary: "The INEC chairman did say that over 4,000 BVAS machines were affected by flooding in Edo, and that most had been recovered.",
    outlet: CDD,
    date: "2024-07-02",
    url: "https://cddfactcheck.org/2024/07/02/fact-check-did-inec-say-flooding-has-affected-4000-bvas-machines-in-edo-state/",
  }),
  // cand-14
  pub({
    id: "pub-cdd-imo-irev-passwords",
    claim: "INEC withdrew the IReV upload passwords from officials in Imo before the 2023 governorship election.",
    variants: [
      ["en", "INEC has withdrawn IReV passwords from Imo officials"],
      ["en", "Passwords to transmit results to IReV taken away in Imo"],
    ],
    rating: "missing-context",
    label: "NO EVIDENCE",
    summary: "INEC denied it. It explained that presiding officers upload results, not the officials named in the claim.",
    outlet: CDD,
    date: "2023-11-11",
    url: "https://cddfactcheck.org/2023/11/11/fact-check-passwords-to-transmit-results-to-irev-withdrawn-by-inec-in-imo/",
  }),
  // cand-15
  pub({
    id: "pub-cdd-kogi-prefilled-sheets",
    claim: "Pre-filled result sheets were found in Ogori-Magongo LGA, Kogi State, during the 2023 governorship election.",
    variants: [
      ["en", "Already filled result sheets found in Ogori-Magongo, Kogi"],
      ["en", "Results were written before voting in Ogori/Magongo LGA"],
    ],
    rating: "true",
    label: "TRUE",
    summary: "Observers saw a pre-filled result sheet at one polling unit, and voting was reportedly stopped in several units.",
    outlet: CDD,
    date: "2023-11-11",
    url: "https://cddfactcheck.org/2023/11/11/fact-check-prefilled-election-results-found-in-ogori-magongo-lga-in-kogi-state/",
  }),
  // cand-17
  pub({
    id: "pub-cdd-irev-selfies",
    claim: "Presiding officers uploaded selfies and other photos to IReV instead of result sheets in 2023.",
    variants: [
      ["en", "Presiding officers posted selfies on IReV instead of results"],
      ["en", "Selfie pictures uploaded to the IReV portal in place of result sheets"],
    ],
    rating: "true",
    label: "Confirmed (no formal label)",
    summary: "Checks of polling units in three states found that photos that were not result sheets had indeed been uploaded.",
    outlet: CDD,
    date: "2023-02-28",
    url: "https://cddfactcheck.org/2023/02/28/fact-check-did-presiding-officers-upload-selfies-instead-of-results-sheet-on-irev-portal/",
  }),
  // cand-18
  pub({
    id: "pub-cdd-video-fake-irev-upload",
    claim: "A video shows unauthorised people logging into INEC's server and uploading fake results to IReV.",
    variants: [
      ["en", "Video shows people hacking INEC server and uploading fake results"],
      ["en", "Watch them log into the INEC server to post fake results on IReV"],
      ["pcm", "See as dem enter INEC server dey upload fake result"],
    ],
    rating: "false",
    label: "False",
    summary: "The website in the video was not IReV, and INEC denied the claim.",
    outlet: CDD,
    date: "2023-02-26",
    url: "https://cddfactcheck.org/2023/02/26/fact-check-video-does-not-show-unauthorised-persons-uploading-fake-results-to-irev-portal/",
  }),
  // cand-19
  pub({
    id: "pub-cdd-ondo-irev-table",
    claim: "An image shows the 2024 Ondo governorship results from IReV for all 18 local government areas.",
    variants: [
      ["en", "Ondo governorship results for all 18 LGAs from IReV"],
      ["en", "IReV summary of Ondo election results by LGA"],
    ],
    rating: "false",
    label: "FALSE",
    summary: "Collation had not started, IReV has no summary table like this, and the figures did not match the results later declared.",
    outlet: CDD,
    date: "2024-11-17",
    url: "https://cddfactcheck.org/2024/11/17/fact-check-how-true-is-this-circulating-ondo-election-result-purportedly-from-irev/",
  }),
  // cand-20
  pub({
    id: "pub-cdd-osun-osogbo-form",
    claim: "The viral Form EC8A from an Osogbo polling unit in the 2026 Osun governorship election was altered.",
    variants: [
      ["en", "Viral Osun election result sheet from Osogbo has been manipulated"],
      ["en", "The Osogbo polling unit result going round is not the same as the one on IReV"],
    ],
    rating: "true",
    label: "TRUE",
    summary: "The copy on IReV shows no such changes, so the form going round had been altered.",
    outlet: CDD,
    date: "2026-08-16",
    url: "https://cddfactcheck.org/2026/08/16/fact-check-has-the-viral-result-of-polls-in-osun-governorship-election-been-manipulated/",
  }),
  // cand-21
  pub({
    id: "pub-cdd-fct-25-percent-ruling",
    claim: "The Supreme Court ruled that 25% of the votes in the FCT is not needed to win the presidential election.",
    variants: [
      ["en", "Supreme Court says 25 percent in FCT is not required to become president"],
      ["en", "Court rules that winning 25% in Abuja is not needed for presidency"],
    ],
    rating: "false",
    label: "FALSE",
    summary: "There was no such ruling. At the time, the election petition was still at the pre-hearing stage.",
    outlet: CDD,
    date: "2023-05-17",
    url: "https://cddfactcheck.org/2023/05/17/fact-check-supreme-courts-ruling-says-25-in-fct-not-required-to-win-presidential-election/",
  }),
  // cand-22
  pub({
    id: "pub-cdd-inec-cannot-review-results",
    claim: "INEC has no power to cancel or review election results once they are announced.",
    variants: [
      ["en", "Once results are declared, INEC cannot nullify them"],
      ["en", "INEC lacks powers to nullify announced results"],
    ],
    rating: "false",
    label: "False",
    summary: "The Electoral Act 2022 lets INEC review a declaration that was made against the law or under pressure.",
    outlet: CDD,
    date: "2023-04-20",
    url: "https://cddfactcheck.org/2023/04/20/fact-check-does-inec-lack-powers-to-nullify-announced-results-as-senator-abbo-claims/",
  }),
  // cand-23
  pub({
    id: "pub-cdd-video-printing-inec-tags",
    claim: "A video shows a woman printing INEC tags for use on election day.",
    variants: [
      ["en", "Woman caught printing INEC tags at a business centre"],
      ["en", "Video of INEC identity tags being printed privately before the election"],
    ],
    rating: "true",
    label: "True",
    summary: "The video is real. It shows tags being printed at a private business centre, although only INEC may produce them.",
    outlet: CDD,
    date: "2023-04-02",
    url: "https://cddfactcheck.org/2023/04/02/fact-check-does-this-video-show-a-woman-printing-inec-tags/",
  }),
  // cand-24
  pub({
    id: "pub-cdd-modakeke-tear-gas",
    claim: "Police invaded the Modakeke RAC and fired tear gas to disrupt the sharing of election materials in the 2026 Osun election.",
    variants: [
      ["en", "Police tear-gassed Modakeke RAC to stop election materials"],
      ["en", "Police invade Modakeke registration area centre during Osun election"],
    ],
    rating: "misleading",
    label: "MISLEADING",
    summary: "Police were there, but the command said the tear gas went off by accident. Calling it a planned disruption is misleading.",
    outlet: CDD,
    date: "2026-08-15",
    url: "https://cddfactcheck.org/2026/08/15/fact-check-did-police-invade-and-tear-gas-modakeke-rac-to-disrupt-distribution-of-election-materials/",
  }),
  // cand-25
  pub({
    id: "pub-cdd-ex-staff-rigging-plans",
    claim: "A former INEC staff member exposed rigging plans for 2027, including the January election date and dotted ballot papers.",
    variants: [
      ["en", "Ex-INEC staff exposes 2027 rigging plan with dotted ballot papers"],
      ["en", "Former INEC worker reveals how January election date and dotted ballots will be used to rig"],
    ],
    rating: "missing-context",
    label: "NO EVIDENCE",
    summary: "The January date is in INEC's revised timetable. The law does not say dotted ballots must be rejected. The speaker's past work at INEC was not proven.",
    outlet: CDD,
    date: "2026-11-30",
    url: "https://cddfactcheck.org/2026/11/30/fact-check-did-ex-inec-staff-expose-two-alleged-rigging-strategies-ahead-of-2027-elections/",
  }),
  // cand-26
  pub({
    id: "pub-cdd-video-cdd-accuses-inec",
    claim: "A video shows CDD accusing INEC of rigging the 2024 Edo governorship election.",
    variants: [
      ["en", "CDD says INEC rigged the Edo governorship election, watch video"],
      ["en", "Video: Centre for Democracy and Development accuses INEC of rigging Edo"],
    ],
    rating: "false",
    label: "FALSE",
    summary: "The video is a CDD briefing about differences between result figures. CDD did not accuse INEC of rigging. Note: CDD is both the checker and the group named in the claim.",
    outlet: CDD,
    date: "2024-09-28",
    url: "https://cddfactcheck.org/2024/09/28/fact-check-does-video-show-cdd-accusing-inec-of-using-tactics-to-rig-the-edo-governorship-election/",
  }),
  // cand-27
  pub({
    id: "pub-cdd-edo-premium-times-results",
    claim: "Premium Times published collated 2024 Edo governorship results for all local government areas.",
    variants: [
      ["en", "Premium Times releases Edo election results for all LGAs"],
      ["en", "Edo governorship collated results published by Premium Times"],
    ],
    rating: "false",
    label: "FALSE",
    summary: "No such results were on the Premium Times site, and Premium Times said the image was not theirs.",
    outlet: CDD,
    date: "2024-09-22",
    url: "https://cddfactcheck.org/2024/09/22/fact-check-how-true-are-these-edo-election-results-allegedly-published-by-premium-times/",
  }),
  // cand-29
  pub({
    id: "pub-dubawa-online-registration-june-2022",
    claim: "INEC extended online voter registration to 30 June 2022.",
    variants: [
      ["en", "Online voter registration has been extended to June 30"],
      ["en", "INEC extends online pre-registration till end of June 2022"],
    ],
    rating: "false",
    label: "FALSE",
    summary: "Online pre-registration had already ended. Only in-person registration was still going on.",
    outlet: DUBAWA,
    date: "2022-06-07",
    url: "https://dubawa.org/dir/false-inec-did-not-extend-online-voter-registration/",
  }),
  // cand-30
  pub({
    id: "pub-dubawa-voter-printout",
    claim: "If you never got your PVC, you can vote with your printed voter information slip.",
    variants: [
      ["en", "Print your voter information from the INEC website and use it to vote"],
      ["en", "A voter information printout can be used to vote if you have no PVC"],
      ["pcm", "If you no collect PVC, print your voter information carry am go vote"],
    ],
    rating: "false",
    label: "FALSE",
    summary: "This is false. INEC accepts only the PVC for accreditation. A printout of your voter details is not enough.",
    outlet: DUBAWA,
    date: "2023-02-24",
    url: "https://dubawa.org/false-voter-information-printouts-can-not-be-used-to-vote-on-election-day/",
  }),
  // cand-31
  pub({
    id: "pub-fch-vote-without-pvc",
    claim: "Registered voters can vote even without a PVC.",
    variants: [
      ["en", "You don't need your PVC to vote if you are registered"],
      ["en", "Registered voters without PVC will be allowed to vote"],
      ["pcm", "If you register, you fit vote even if you no get PVC"],
    ],
    rating: "false",
    label: "FALSE",
    summary: "This is false. Citing the Electoral Act 2022, the INEC chairman said only registered voters who have been issued a PVC can vote.",
    outlet: "The FactCheckHub (republished by DUBAWA)",
    date: "2022-12-07",
    url: "https://dubawa.org/no-you-cannot-vote-without-permanent-voters-card/",
  }),
  // cand-32
  pub({
    id: "pub-dubawa-recruit-266-link",
    claim: "INEC is recruiting 266 ad-hoc staff through a link shared on WhatsApp.",
    variants: [
      ["en", "INEC recruitment: 266 ad-hoc staff needed, apply with this link"],
      ["pcm", "INEC dey find 266 ad-hoc staff, click this link apply"],
    ],
    rating: "false",
    label: "False",
    summary: "INEC said the message and link are not genuine. It recruits only through its official portal.",
    outlet: DUBAWA,
    date: "2026-02-20",
    url: "https://dubawa.org/viral-inec-recruitment-message-false/",
  }),
  // cand-33
  pub({
    id: "pub-dubawa-adhoc-2023-phishing",
    claim: "INEC is still recruiting ad-hoc staff for the 2023 elections, apply through the link.",
    variants: [
      ["en", "INEC ad-hoc staff recruitment for 2023 is still open, register here"],
      ["en", "Apply now for INEC ad hoc job before the 2023 election"],
    ],
    rating: "false",
    label: "False",
    summary: "Recruitment had closed. The link led to a fake page that copied INEC's portal to steal details.",
    outlet: DUBAWA,
    date: "2023-01-12",
    url: "https://dubawa.org/is-inec-still-recruiting-ad-hoc-staff-ahead-of-2023-elections/",
  }),
  // cand-34
  pub({
    id: "pub-dubawa-extended-16-states",
    claim: "INEC extended voting in the 2023 elections in 16 states.",
    variants: [
      ["en", "INEC extends election in 16 states"],
      ["en", "Voting has been extended to Sunday in sixteen states"],
      ["pcm", "INEC don extend voting for 16 states"],
    ],
    rating: "false",
    label: "INCORRECT",
    summary: "INEC said the report did not come from it and called it fake.",
    outlet: DUBAWA,
    date: "2023-02-26",
    url: "https://dubawa.org/inec-did-not-extend-elections-in-16-states/",
  }),
  // cand-35
  pub({
    id: "pub-dubawa-moving-polling-units",
    claim: "INEC is moving voters to other polling units to stop them from voting.",
    variants: [
      ["en", "INEC has secretly moved your polling unit so you cannot vote"],
      ["en", "Check now, INEC changed polling units to disenfranchise voters"],
      ["pcm", "INEC don move people polling unit make dem no fit vote"],
    ],
    rating: "false",
    label: "FALSE",
    summary: "Some voters were moved to new units nearby to reduce crowding. The check link going round was INEC's own.",
    outlet: DUBAWA,
    date: "2023-02-21",
    url: "https://dubawa.org/how-true-is-allegation-inec-disenfranchise-eligible-voters-by-moving-their-polling-units/",
  }),
  // cand-39
  pub({
    id: "pub-dubawa-last-finger",
    claim: "You must thumbprint your ballot with your last finger only.",
    variants: [
      ["en", "Use only your small finger to vote or your vote will be void"],
      ["en", "Your ballot is invalid if you don't use the last finger"],
      ["pcm", "Na only your last finger you go take thumbprint ballot"],
    ],
    rating: "misleading",
    label: "MISLEADING",
    summary: "In 2019 an INEC commissioner said any finger can be used, as long as the ink mark stays inside one box.",
    outlet: DUBAWA,
    date: "2019-02-22",
    url: "https://dubawa.org/debunking-false-voters-information/",
  }),
  // cand-40
  pub({
    id: "pub-dubawa-ihiala-no-sheets",
    claim: "No result sheets were provided in Ihiala Amuma ward during the 2025 Anambra governorship election.",
    variants: [
      ["en", "Ihiala Amuma ward has no result sheets"],
      ["en", "INEC did not bring result sheets to Ihiala in Anambra"],
    ],
    rating: "false",
    label: "Incorrect",
    summary: "The result sheets came late, but they were there. IReV shows the unit's results.",
    outlet: DUBAWA,
    date: "2025-11-10",
    url: "https://dubawa.org/anambradecides2025-x-claim-no-result-sheet-provided-ihiala-amuma-ward-false/",
  }),
  // cand-41
  pub({
    id: "pub-dubawa-chair-apology",
    claim: "The INEC chairman apologised for manipulating the 2023 election.",
    variants: [
      ["en", "INEC chairman finally apologises to Nigerians for rigging 2023"],
      ["en", "INEC boss says sorry for manipulating the 2023 presidential election"],
    ],
    rating: "false",
    label: "FALSE",
    summary: "No credible news outlet reported this. The website that spread it showed signs of clickbait.",
    outlet: DUBAWA,
    date: "2025-05-06",
    url: "https://dubawa.org/viral-whatsapp-message-claiming-inec-chairperson-apologised-for-election-manipulation-clickbait/",
  }),
  // cand-43
  pub({
    id: "pub-dubawa-efcc-nomination-forms",
    claim: "The new EFCC chairman told INEC not to sell nomination forms to aspirants under investigation.",
    variants: [
      ["en", "EFCC directs INEC to stop selling nomination forms to aspirants under investigation"],
      ["en", "Aspirants being probed by EFCC cannot buy nomination forms, EFCC tells INEC"],
    ],
    rating: "false",
    label: "False",
    summary: "The EFCC denied it. Only the courts can disqualify a candidate.",
    outlet: DUBAWA,
    date: "2021-04-01",
    url: "https://dubawa.org/dir/new-efcc-boss-did-not-direct-inec-to-stop-selling-nomination-forms-to-aspirants-under-investigation/",
  }),
  // cand-44
  pub({
    id: "pub-dubawa-cvr-portal-aug-2026",
    claim: "INEC opened a new online voter registration portal for 2026 that stays open until 17 August.",
    variants: [
      ["en", "INEC extends CVR, register online with this new link before August 17"],
      ["en", "New INEC registration portal open till 17 August 2026"],
      ["pcm", "INEC don open new link for voter registration till August 17"],
    ],
    rating: "false",
    label: "False",
    summary: "The website is not INEC's and looks like a scam to collect personal details. Registration had already ended.",
    outlet: DUBAWA,
    date: "2026-07-29",
    url: "https://dubawa.org/false-inec-has-not-extended-cvr-or-provided-new-registration-link/",
  }),
  // cand-47
  pub({
    id: "pub-dubawa-fct-movement-pvc",
    claim: "During the movement restriction for the 2026 FCT area council election, voters can drive to polling units if they show their PVC.",
    variants: [
      ["en", "You can drive during the FCT movement restriction if you show your PVC"],
      ["en", "Police will let voters with PVC move around on election day in Abuja"],
      ["pcm", "If you show PVC, police go allow you drive for Abuja on election day"],
    ],
    rating: "false",
    label: "False",
    summary: "Police set a movement restriction for the whole day, with no exception for people showing a PVC.",
    outlet: DUBAWA,
    date: "2026-02-21",
    url: "https://dubawa.org/dir/live-fact-checks-fct-area-council-election-saturday-february-21-2026/",
  }),
];

/**
 * The public fact-checks Tabbat loads: none unless the switch is on, and then
 * only outlets with recorded permission. Today this is always empty.
 */
export function loadedPublicFactChecks(env: Record<string, string | undefined> = process.env): FactCheck[] {
  return publicSwitchOn(env) ? ALL_PUBLIC_FACTCHECKS.filter(licenceAllows) : [];
}
