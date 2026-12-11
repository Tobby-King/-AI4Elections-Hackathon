/**
 * Removes people's names from free text before it is stored.
 *
 * This is a list check, not a model. It catches:
 * - common Nigerian first names and surnames (Yorùbá, Igbo, Hausa and Fulani,
 *   Edo, Efik and Ibibio, Ijaw, Tiv, Urhobo, Kanuri and Nupe) when written with
 *   a capital letter, with or without tone marks ("Adébáyọ̀" = "Adebayo");
 * - the next capitalised word after a listed name, which is usually a surname
 *   ("Chinedu Smith" → "[name]"), unless it is a place word like "Street";
 * - up to three capitalised words after a title such as Mr, Mrs, Alhaji,
 *   Chief or Mallam ("Alhaji Dantata" → "Alhaji [name]").
 *
 * It keeps public figures that rumours are about (candidates, the INEC
 * chairman, see PUBLIC_FIGURES), because removing them would hide the claim
 * itself. It skips names that are also everyday words in a Nigerian language
 * (for example Ọjọ́ "day", Ọba "king", Eze "king", Obi "heart", Sani "know").
 *
 * Known misses and wrong removals are listed in docs/name-redaction.md.
 */

const YORUBA_FIRST = `Abimbola Abiodun Adebola Adekunle Ademola Adeola Adesuwa Adetokunbo Adewale Adeyemi Adunni Akinola Akinwale Akintunde
  Ayodele Ayodeji Ayomide Babatunde Bamidele Bisi Bolanle Bukola Damilola Dayo Ebun Enitan Femi Folake Folasade Funke Funmilayo
  Gbenga Ibukun Idowu Iyabo Jumoke Kehinde Kemi Kunle Lanre Modupe Morenike Niyi Olabisi Oladele Olamide Olanrewaju Olatunde
  Olayinka Olumide Oluwadamilare Oluwafemi Oluwaseun Oluwatobi Opeyemi Oyinkansola Remi Sade Segun Seun Shola Simisola Sola
  Taiwo Tayo Temitope Titilayo Tobi Tobiloba Tolu Tolulope Toyin Tunde Wale Wunmi Yemi Yetunde`;
const IGBO_FIRST = `Adaeze Adanna Amaka Amarachi Chiamaka Chibuzor Chidi Chidinma Chiedu Chigozie Chika Chikwado Chinedu Chinonso Chinwe
  Chinwendu Chioma Chisom Chukwudi Chukwuemeka Ebere Ebuka Ejike Ekene Emeka Ifeanyi Ifeoma Ijeoma Ikenna Kelechi Kenechukwu
  Kosisochukwu Ngozi Nkechi Nkiruka Nnamdi Nneka Nneoma Nonso Obiageli Obinna Obiora Ogechi Oluchi Onyeka Onyinye Ozioma
  Somtochukwu Tochukwu Uchenna Ugochukwu Uzoma`;
const HAUSA_FIRST = `Abdullahi Abdulrahman Aisha Aliyu Amina Aminu Asabe Auwal Balarabe Bashir Bilkisu Binta Danjuma Dauda Fatima Fatimah
  Habiba Hadiza Halima Hamza Haruna Hassan Hauwa Hussaini Ibrahim Idris Ismaila Jamila Jibril Kabiru Khadija Lami Mairo Maryam
  Mohammed Muhammad Muhammadu Murtala Musa Mustapha Nasiru Rabiu Rakiya Ramatu Sabo Sadiq Safiya Saidu Salisu Shehu Sule Suleiman
  Tanko Umar Usman Yahaya Yakubu Yusuf Zainab Zubairu Zuwaira`;
const OTHER_FIRST = `Aniekan Aondona Doosuur Ebiere Ebimobowei Edidiong Efosa Eghosa Ejiro Ekaette Iveren Ivie Msughter Ndagi Ndako
  Oghenekaro Oghenetega Onome Osagie Osaro Ovie Tamuno Terver Tonye Ubong Bukar Modu`;
const SURNAMES = `Adebayo Adekunle Adeniyi Adesina Adewale Adeyemi Afolabi Ajayi Akande Akinola Alabi Babalola Balogun Bankole Durojaiye
  Ogunbiyi Ogundipe Ogunleye Ogunlesi Oladipo Olaniyan Olatunji Oyebanji Oyelaran Oyewole Odunsi
  Amadi Anyanwu Ekwueme Ezeh Ibe Iwu Mbah Nnadi Nwabueze Nwachukwu Nwafor Nwankwo Nwosu Okafor Okeke Okoli Okonkwo Okoro Okoye
  Onuoha Onwuka Onyekachi Udeh Ugwu Uzor
  Abubakar Bello Danladi Gambo Garba Inuwa Kabir Lawal Maikano Tukur Bala
  Akpan Bassey Edet Effiong Ekpo Etim Inyang Okon Udoh Ufot Ighodaro Igbinedion Omoregie Akaa Iorliam Tarka Briggs Dokubo`;

const fold = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").replace(/[’']/g, "'").toLowerCase();
const words = (...lists: string[]) => new Set(lists.join(" ").split(/\s+/).filter(Boolean).map(fold));

export const NAME_LIST = words(YORUBA_FIRST, IGBO_FIRST, HAUSA_FIRST, OTHER_FIRST, SURNAMES);

/**
 * Names left out of the list on purpose, because they are also everyday
 * words or places. Kept here so a test can check that none slips back in.
 */
export const NOT_NAMES = words(`Ade Ayo Ola Ojo Oba Oye Ife Oluwa Olorun Bola Chi Chukwu Obi Eze Igwe Agu Uche Ike Nwa Sani Ali
  Blessing Joy Peace Faith Grace Hope Gift Mercy Favour Precious Patience Goodluck Sunday Monday Friday Esther Allah`);

/** Titles before a name. Office titles (Prof, Hon, Gov, Sen, President) are left out: they usually name public officials. */
const TITLES = words(`Mr Mrs Ms Miss Dr Chief Alhaji Alhaja Hajia Hajiya Mallam Malam Pastor Rev Evangelist Imam Engr Barr Comrade
  Oga Madam Aunty Mama Baba Iya Prince Princess`);

/** Capitalised words that follow a name but are not part of it. */
const NOT_SURNAME = words(`Street St Road Rd Close Avenue Crescent Way Estate Junction Market Ward Unit Polling Area Local Government LGA State
  Primary Secondary School College University Hospital Clinic Mosque Church Hall Centre Center Office Park Stadium Village Town
  INEC APC PDP LP NNPP ADC APGA And Or The Is Was Has Said Says Told From In On At Of To For With`);

/**
 * People the public talks about by name: candidates, the INEC chairman and a
 * few others. A name inside one of these is kept. Matched without case or tone marks.
 */
export const PUBLIC_FIGURES = [
  "Bola Ahmed Tinubu", "Bola Tinubu", "Tinubu", "Atiku Abubakar", "Atiku", "Peter Obi", "Rabiu Musa Kwankwaso", "Rabiu Kwankwaso",
  "Musa Kwankwaso", "Kwankwaso", "Kashim Shettima", "Shettima", "Mahmood Yakubu", "Joash Amupitan", "Amupitan", "Muhammadu Buhari",
  "Buhari", "Yemi Osinbajo", "Osinbajo", "Goodluck Jonathan", "Nnamdi Azikiwe", "Nnamdi Kanu", "Ngozi Okonjo-Iweala", "Aliko Dangote",
  "Dangote", "Nyesom Wike", "Seyi Makinde", "Babajide Sanwo-Olu", "Ademola Adeleke", "Nuhu Ribadu", "Festus Keyamo",
  "Prophet Muhammad", "Annabi Muhammad", "Annabi Muhammadu",
];
const FIGURES = PUBLIC_FIGURES.map((p) => fold(p).split(/\s+/));

/** A capitalised word, with tone marks and inner hyphens or apostrophes ("Sanwo-Olu", "Adébáyọ̀"). */
const WORD = /\p{Lu}[\p{L}\p{M}]*(?:[-'’]\p{L}[\p{L}\p{M}]*)*/gu;

interface Tok { start: number; end: number; text: string; key: string; gapBefore: string }

/** Returns the text with names replaced by "[name]", and the names it removed. */
export function redactNames(text: string): { text: string; names: string[] } {
  const toks: Tok[] = [];
  for (const m of text.matchAll(WORD)) {
    const start = m.index!;
    // Only whole words: not the capital in the middle of "McDonald" or after a digit.
    if (start > 0 && /[\p{L}\p{M}\p{N}]/u.test(text[start - 1])) continue;
    const prev = toks[toks.length - 1];
    toks.push({ start, end: start + m[0].length, text: m[0], key: fold(m[0]).replace(/'s$/, ""), gapBefore: text.slice(prev ? prev.end : 0, start) });
  }
  // A "run" is capitalised words joined by single spaces.
  const joined = (i: number) => i > 0 && /^[ \t]$/.test(toks[i].gapBefore);
  const hide = new Array<boolean>(toks.length).fill(false);
  const keep = new Array<boolean>(toks.length).fill(false);
  // Public figures first: their words are never hidden.
  for (let i = 0; i < toks.length; i++) {
    for (const f of FIGURES) {
      if (i + f.length > toks.length) continue;
      if (f.every((w, j) => toks[i + j].key === w && (j === 0 || joined(i + j)))) for (let j = 0; j < f.length; j++) keep[i + j] = true;
    }
  }
  const isName = (t: Tok) => NAME_LIST.has(t.key) && !NOT_NAMES.has(t.key);
  // Words left out of the list ("Eze") are still surnames right after a listed name or a title.
  const surnameLike = (t: Tok) => !NOT_SURNAME.has(t.key) && !TITLES.has(t.key) && t.text !== t.text.toUpperCase();
  for (let i = 0; i < toks.length; i++) {
    if (keep[i]) continue;
    if (isName(toks[i])) {
      hide[i] = true;
      // One more capitalised word right after is usually the surname.
      if (toks[i + 1] && joined(i + 1) && !keep[i + 1] && surnameLike(toks[i + 1])) hide[i + 1] = true;
    } else if (TITLES.has(toks[i].key)) {
      // "Alhaji Dantata", "Mrs. Ngozi Eze": up to three words after a title.
      for (let j = i + 1; j <= i + 3 && j < toks.length && !keep[j]; j++) {
        const sep = toks[j].gapBefore;
        if (!(j === i + 1 ? /^\.?[ \t]$/.test(sep) : /^[ \t]$/.test(sep)) || !(surnameLike(toks[j]) || isName(toks[j]))) break;
        hide[j] = true;
      }
    }
  }
  let out = "";
  let at = 0;
  const names: string[] = [];
  for (let i = 0; i < toks.length; i++) {
    if (!hide[i]) continue;
    // Next to another hidden word: one "[name]" for the whole name.
    if (i > 0 && hide[i - 1] && joined(i) && !/[’']s$/.test(toks[i - 1].text)) {
      names[names.length - 1] += ` ${toks[i].key}`;
      at = toks[i].end;
      const s = /[’']s$/.exec(toks[i].text);
      if (s) out += s[0];
      continue;
    }
    out += text.slice(at, toks[i].start) + "[name]";
    names.push(toks[i].key);
    at = toks[i].end;
    // Keep a possessive ending: "Kabiru's shop" → "[name]'s shop".
    const s = /[’']s$/.exec(toks[i].text);
    if (s) out += s[0];
  }
  if (!names.length) return { text, names };
  out += text.slice(at);
  return { text: out, names };
}
