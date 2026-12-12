"use strict";
(() => {
  // ../src/lib/normalize.ts
  var MONTHS = {
    jan: 1,
    january: 1,
    feb: 2,
    february: 2,
    mar: 3,
    march: 3,
    apr: 4,
    april: 4,
    may: 5,
    jun: 6,
    june: 6,
    jul: 7,
    july: 7,
    aug: 8,
    august: 8,
    sep: 9,
    sept: 9,
    september: 9,
    oct: 10,
    october: 10,
    nov: 11,
    november: 11,
    dec: 12,
    december: 12
  };
  var WEEKDAYS = /\b(?:mon|tues?|wed(?:nes)?|thu(?:rs?)?|fri|sat(?:ur)?|sun)(?:day)?\b,?/gi;
  var CHECK_CODE_RE = /\bTB[-\s]?([0-9A-HJKMNP-TV-Z]{4})\b/i;
  var QUOTE_MARKER = /^[ \t]*>+[ \t]?/gm;
  var LINE_END = /[\n\r\u2028\u2029]/;
  var PLAIN_SIGN = /[^\p{L}\p{N}\n]/u;
  function dropBanners(s) {
    const units = [...s];
    const at = [];
    units.forEach((c, i) => {
      for (let k = 0; k < c.length; k++) at.push(i);
    });
    let out = "", from = 0;
    for (const m of s.matchAll(/forwarded message|forwarded(?: many times)?|fwd?/gi)) {
      const i0 = at[m.index];
      if (i0 < from) continue;
      let l = i0, r = i0 + m[0].length;
      if (/message$/i.test(m[0])) {
        while (l > from && /\s/.test(units[l - 1])) l--;
        while (r < units.length && /\s/.test(units[r])) r++;
        if (units[l - 1] !== "-" || l <= from || units[r] !== "-") continue;
      }
      while (l > from && PLAIN_SIGN.test(units[l - 1])) l--;
      while (r < units.length && PLAIN_SIGN.test(units[r])) r++;
      const dash = /message$/i.test(m[0]);
      if (l > 0 && !LINE_END.test(units[l - 1])) {
        while (l < i0 && !LINE_END.test(units[l])) l++;
        if (l >= i0) continue;
        l++;
      }
      if (r < units.length && units[r] !== "\n") {
        while (r > i0 + m[0].length && !LINE_END.test(units[r - 1])) r--;
        if (r <= i0 + m[0].length) continue;
        r--;
      }
      if (dash && (!units.slice(l, i0).includes("-") || !units.slice(i0 + m[0].length, r).includes("-"))) continue;
      out += units.slice(from, l).join("");
      from = r;
    }
    return out + units.slice(from).join("");
  }
  function dropFooters(s) {
    if (!/TB[-\s]?[0-9A-Z]{4}/i.test(s)) return s;
    const code = /TB[-\s]?[0-9A-Z]{4}/iy;
    const skip = (i) => {
      while (i < s.length && /\s/.test(s[i])) i++;
      return i;
    };
    const codeAt = (i) => {
      code.lastIndex = i;
      return code.test(s);
    };
    let out = "", from = 0;
    for (const m of s.matchAll(/(?:verify|check)(?: code)?/gi)) {
      if (m.index < from) continue;
      let w = m.index;
      while (w > from && /\s/.test(s[w - 1])) w--;
      let start = -1;
      if (w === 0) start = 0;
      else {
        const nl = s.indexOf("\n", w);
        if (nl >= 0 && nl < m.index) start = nl;
      }
      if (start < 0) continue;
      let end = -1;
      for (const len of / code$/i.test(m[0]) ? [m[0].length, m[0].length - 5] : [m[0].length]) {
        const i = skip(m.index + len);
        if (/^at /i.test(s.slice(i, i + 3))) {
          let e = i + 3;
          while (e < s.length && s[e] !== "\n" && s[e] !== ":") e++;
          if (e > i + 3) {
            const j = skip(s[e] === ":" ? e + 1 : e);
            if (codeAt(j)) end = j;
            else for (const c of s.slice(i + 4, e + 8).matchAll(/TB[-\s]?[0-9A-Z]{4}/gi)) if (i + 4 + c.index <= e) end = i + 4 + c.index;
          }
        }
        if (end < 0) {
          const j = skip(s[i] === ":" ? i + 1 : i);
          if (codeAt(j)) end = j;
        }
        if (end >= 0) break;
      }
      if (end < 0) continue;
      code.lastIndex = end;
      code.test(s);
      let stop = code.lastIndex;
      while (stop < s.length && s[stop] !== "\n") stop++;
      out += `${s.slice(from, start)}
`;
      from = stop;
    }
    return out + s.slice(from);
  }
  function dropMarks(s) {
    return s.replace(/[*_~]+/g, (run, i) => {
      const next = s[i + run.length];
      return i === 0 || /\s/.test(s[i - 1]) || next === void 0 || /[\s.,;:!?]/.test(next) ? "" : run;
    });
  }
  function pad(n) {
    return n < 10 ? `0${n}` : String(n);
  }
  function canonicalYear(y) {
    const n = parseInt(y, 10);
    return y.length === 2 ? 2e3 + n : n;
  }
  function isoDate(y, m, d) {
    if (m < 1 || m > 12 || d < 1 || d > 31 || y < 1990 || y > 2100) return null;
    return `${y}-${pad(m)}-${pad(d)}`;
  }
  function canonicaliseDates(s) {
    return datesToIso(s.replace(WEEKDAYS, " "));
  }
  function datesToIso(s) {
    const month = "(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)";
    const ord = "(\\d{1,2})(?:st|nd|rd|th)?";
    let out = s;
    out = out.replace(
      new RegExp(`\\b${ord}\\s+(?:of\\s+)?${month}\\.?,?\\s+(\\d{4})\\b`, "gi"),
      (m, d, mo, y) => isoDate(canonicalYear(y), MONTHS[mo.toLowerCase()], parseInt(d, 10)) ?? m
    );
    out = out.replace(
      new RegExp(`\\b${month}\\.?\\s+${ord},?\\s+(\\d{4})\\b`, "gi"),
      (m, mo, d, y) => isoDate(canonicalYear(y), MONTHS[mo.toLowerCase()], parseInt(d, 10)) ?? m
    );
    out = out.replace(
      /\b(\d{1,2})[/.\-](\d{1,2})[/.\-](\d{4}|\d{2})\b/g,
      (m, d, mo, y) => isoDate(canonicalYear(y), parseInt(mo, 10), parseInt(d, 10)) ?? m
    );
    out = out.replace(
      /\b(\d{4})-(\d{1,2})-(\d{1,2})\b/g,
      (m, y, mo, d) => isoDate(parseInt(y, 10), parseInt(mo, 10), parseInt(d, 10)) ?? m
    );
    return out;
  }
  function canonicaliseTimes(s) {
    return s.replace(/\b(\d{1,2})[:.](\d{2})\s*([ap])\.?\s*m\b\.?/gi, (_m, h, mi, ap) => {
      let hh = parseInt(h, 10) % 12;
      if (ap.toLowerCase() === "p") hh += 12;
      return `${pad(hh)}:${mi}`;
    }).replace(/\b(\d{1,2})\s*([ap])\.?\s*m\b\.?/gi, (_m, h, ap) => {
      let hh = parseInt(h, 10) % 12;
      if (ap.toLowerCase() === "p") hh += 12;
      return `${pad(hh)}:00`;
    }).replace(/\b(\d{1,2}):(\d{2})\b/g, (_m, h, mi) => `${pad(parseInt(h, 10))}:${mi}`);
  }
  function stripArtefacts(raw) {
    let s = raw.normalize("NFKC");
    s = s.replace(/[\u200B-\u200D\u2060\uFEFF\uFE0E\uFE0F]/g, "").replace(new RegExp("\\p{Extended_Pictographic}", "gu"), " ").replace(/[\u{1F1E6}-\u{1F1FF}\u{1F3FB}-\u{1F3FF}]/gu, " ").replace(/[‘’‚‛′]/g, "'").replace(/[“”„‟″]/g, '"').replace(/[‐‑‒–—―]/g, "-").replace(/`{1,3}/g, "");
    s = s.replace(QUOTE_MARKER, "");
    s = dropMarks(dropFooters(dropBanners(s)));
    return s.replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n").trim();
  }
  function normalize(raw) {
    let s = stripArtefacts(raw).toLowerCase();
    s = canonicaliseDates(s);
    s = canonicaliseTimes(s);
    s = s.replace(/(\d),(\d{3})\b/g, "$1$2");
    s = s.replace(/\bno\.\s*(\d)/g, "number $1").replace(/\bpu\b/g, "polling unit");
    s = s.replace(/[^\p{L}\p{M}\p{N}:\-\s]+/gu, " ").replace(/(?<!\d)-|-(?!\d)/g, " ");
    return s.replace(/\s+/g, " ").trim();
  }
  var HIDDEN = /[\u00AD\u061C\u200B-\u200F\u202A-\u202E\u2060-\u2069\uFE00-\uFE0F\uFEFF]/g;
  var showCode = (raw) => raw.normalize("NFKC").replace(HIDDEN, "").replace(/[\u2010-\u2015\u2212\u2043\uFE58]/g, "-");
  function codeOnly(raw) {
    if (raw.length > 5e3) return "";
    const s = showCode(raw).replace(/["'“”‘’«»`*_~()[\]{}<>.,;:!?#|/\\]/g, " ").replace(/\s+/g, " ").trim();
    return s.length > 60 ? "" : s.replace(/^(?:please )?(?:(?:check|verify) )?(?:(?:this|the|my) )?(?:check )?(?:code )?(?:is )?(?=TB)/i, "");
  }
  function bareCode(raw) {
    const m = codeOnly(raw).match(/^TB( ?- ?| ?)([0-9A-HJKMNP-TV-Z]{4})$/i);
    return m && (m[1].includes("-") || /\d/.test(m[2])) ? `TB-${m[2].toUpperCase()}` : null;
  }
  function extractCheckCode(raw) {
    const bare = bareCode(raw);
    if (bare) return bare;
    for (const m of showCode(raw).matchAll(new RegExp(CHECK_CODE_RE.source, "gi")))
      if (/^TB-/i.test(m[0]) || /\d/.test(m[1])) return `TB-${m[1].toUpperCase()}`;
    return null;
  }
  function isBareCheckCode(raw) {
    return bareCode(raw) !== null;
  }
  function tokenize(raw) {
    const cleaned = cleanCopy(raw);
    return cleaned.split(/\s+/).filter(Boolean).map((text) => ({ text, key: text.normalize("NFKC").toLowerCase().replace(new RegExp("[^\\p{L}\\p{M}\\p{N}\\p{S}\\p{Cf}%?@#.,/]+|[.,/]+(?!\\p{N})|(?<!\\p{N})[.,/]+", "gu"), "") })).filter((t) => t.key.length > 0);
  }
  var WEEKDAY = "(mon|tues?|wed(?:nes)?|thu(?:rs?)?|fri|sat(?:ur)?|sun)(?:day)?";
  var DAY_INDEX = { sun: 0, mon: 1, tue: 2, wed: 3, thu: 4, fri: 5, sat: 6 };
  var COPY_BANNER = /^(?:forwarded(?: many times)?|fwd?|fw|-{1,40} ?forwarded message ?-{1,40}):?$/i;
  var OWN_FOOTER = /^(?:verify|check)(?: code)?(?: at tabbat\.ng)? ?:? ?TB[- ]?[0-9A-HJKMNP-TV-Z]{4}(?: at tabbat\.ng(?: or sms it to 32082)?)? ?\.?$/i;
  function dropAddedLines(s) {
    return s.split("\n").filter((l) => {
      if (l.length > 200) return true;
      const t = l.trim().replace(/[ \t]+/g, " ");
      const bare = t.replace(/^[*_ -]{1,3}(?=[fF])/, "").replace(/[*_ -]{1,3}$/, "");
      return !(t && (COPY_BANNER.test(t) || COPY_BANNER.test(bare) || OWN_FOOTER.test(t)));
    }).join("\n");
  }
  function dropQuoteMarks(s) {
    return s.split("\n").map((l) => {
      const t = l.trimStart();
      let i = 0;
      while (t[i] === ">" || i && t[i] === " " && t[i + 1] === ">") i++;
      if (!i) return l;
      const rest = t.slice(i).trimStart();
      return /^[\d₦]/.test(rest) ? l : rest;
    }).join("\n");
  }
  var DECORATION = /(?:🇳🇬|[🚨📢📣🔔🔊🔉🗣🗳📌📍📝📄📰📋📃👉👇👆👈☝🙏🤲🤝👍👏💪💚💙💛🧡💜❤🤍✅✔☑🟢🔴⚠❗❕‼⭐🌟✨➡↪🔥🎉😀😃😄😊🙂⏰⏱⌚🕐-🕧📅📆🗓☎📞📱🏛🏢🏫🏬🏤🏦💯][\u{1F3FB}-\u{1F3FF}]?)/gu;
  var emojiName = (e) => e.replace(/[\u{1F3FB}-\u{1F3FF}]/gu, "");
  function dropCorrectWeekday(s) {
    s = s.replace(new RegExp(`\\b${WEEKDAY}\\b\\.?\\s?,?\\s+(?:the\\s+)?(?=(\\d{4})-(\\d{2})-(\\d{2})\\b)`, "gi"), (m, day, y, mo, d) => {
      const t = new Date(Date.UTC(+y, +mo - 1, +d));
      return t.getUTCDate() === +d && DAY_INDEX[day.slice(0, 3).toLowerCase()] === t.getUTCDay() ? "" : m;
    });
    return s.normalize("NFD").replace(new RegExp(`(?<![\\p{L}\\p{M}])(${OTHER_DAY.source})(?![\\p{L}\\p{M}])\\s?,?\\s+(?=(\\d{4})-(\\d{2})-(\\d{2})\\b)`, "giu"), (m, day, y, mo, d) => {
      const t = new Date(Date.UTC(+y, +mo - 1, +d));
      return t.getUTCDate() === +d && otherDayIndex(day) === t.getUTCDay() ? "" : m;
    }).normalize("NFC");
  }
  var OTHER_DAYS = [
    ["lahadi", "aiku", "sonde"],
    ["litinin", "aje", "monde"],
    ["talata", "isegun", "tiuzdee"],
    ["laraba", "ojoru", "wenezdee"],
    ["alhamis", "ojobo", "tozdee"],
    ["juma'a", "jumma'a", "eti", "fraidee"],
    ["asabar", "abameta", "satodee"]
  ];
  var loose = (w) => [...w].map((c) => `${c === "'" ? "['\u2019]" : c}\\p{M}*`).join("");
  var OTHER_DAY = new RegExp(`(?:${loose("ojo")}\\s+)?(?:${OTHER_DAYS.flat().map(loose).join("|")})`, "iu");
  function otherDayIndex(day) {
    const bare = day.normalize("NFD").replace(new RegExp("\\p{M}", "gu"), "").toLowerCase().replace(/’/g, "'").replace(/^ojo\s+/, "");
    return OTHER_DAYS.findIndex((names) => names.includes(bare));
  }
  function dayCount(text) {
    const t = text.normalize("NFD");
    return (t.match(WEEKDAYS)?.length ?? 0) + (t.match(new RegExp(`(?<![\\p{L}\\p{M}])(?:${OTHER_DAY.source})(?![\\p{L}\\p{M}])`, "giu"))?.length ?? 0);
  }
  var SHORT_DAY = { mon: "monday", tue: "tuesday", tues: "tuesday", wed: "wednesday", thu: "thursday", thur: "thursday", thurs: "thursday", fri: "friday", sat: "saturday", sun: "sunday" };
  var longDayNames = (s) => s.replace(/\b(mon|tues?|wed|thu(?:rs?)?|fri|sat|sun)\.?(?=\s?,)|\b(mon|tues?|wed|thu(?:rs?)?|fri|sat|sun)\.(?=\s(?:\d|to\b|-|–))/g, (_m, a, b) => SHORT_DAY[a ?? b]);
  var HA_MONTHS = ["janairu", "fabrairu", "maris", "afrilu", "mayu", "yuni", "yuli", "agusta", "satumba", "oktoba", "nuwamba", "disamba"];
  var hausaDates = (s) => s.replace(new RegExp(`\\b(\\d{1,2}) ga (${HA_MONTHS.join("|")}),? (\\d{4})\\b`, "g"), (m, d, mo, y) => isoDate(+y, HA_MONTHS.indexOf(mo) + 1, +d) ?? m);
  var phoneNumbers = (s) => s.replace(/(?<![\d+])(?:\+?234[\s-]?\(?0?|\(?0)([789][01]\d)\)?[\s-]?(\d{3,4})[\s-]?(\d{3,4})(?![\d])/g, (m, a, b, c) => b.length + c.length === 7 ? `0${a}${b}${c}` : m);
  var nairaAmounts = (s) => s.replace(/(?<![\p{L}\p{N}])(?:₦|NGN|N)\s?(\d{1,3}(?:,\d{3})+|\d+)(?:\.00)?(?![\d,.]\d)/gu, (_m, a) => `\u20A6${a.replace(/,/g, "")}`);
  var FOLDS = {
    tone: { find: /[̀́̂̄̌]/g, put: "" },
    dot: { find: /[̣̩̇]/g, put: "" },
    k: { find: /[ƙƘ]/g, put: "k" },
    b: { find: /[ɓƁ]/g, put: "b" },
    d: { find: /[ɗƊ]/g, put: "d" },
    y: { find: /[ƴƳ]/g, put: "y" }
  };
  var foldMarks = (s, fold) => {
    if (!fold.size) return s;
    let t = s.normalize("NFD");
    for (const k of fold) t = t.replace(FOLDS[k].find, (c) => FOLDS[k].put && c === c.toUpperCase() && c !== c.toLowerCase() ? FOLDS[k].put.toUpperCase() : FOLDS[k].put);
    return t.normalize("NFC");
  };
  function marksToFold(a, b) {
    const na = a.normalize("NFD"), nb = b.normalize("NFD");
    const count = (t, re) => t.match(new RegExp(re.source, "g"))?.length ?? 0;
    return new Set(Object.keys(FOLDS).filter((k) => count(na, FOLDS[k].find) === 0 !== (count(nb, FOLDS[k].find) === 0)));
  }
  function exactTimes(s) {
    const to24 = (h, mi, ap, m) => {
      const n = parseInt(h, 10), pm = ap.toLowerCase() === "p";
      if (n < 1 || n > 12 || parseInt(mi, 10) > 59) return m;
      const hour = n % 12 + (pm ? 12 : 0);
      return `${pad(hour)}:${mi}${hour >= 10 && hour <= 12 ? "clock" : ""}`;
    };
    return s.replace(/(?<![\d:.])(\d{1,2})[:.](\d{2})\s?([ap])\.?\s?m\b\.?/gi, (m, h, mi, ap) => to24(h, mi, ap, m)).replace(/(?<![\d:.])(\d{1,2})\s?([ap])\.?\s?m\b\.?/gi, (m, h, ap) => to24(h, "00", ap, m));
  }
  function setLinksAside(s, links) {
    return s.split(/(\s+)/).map((t) => {
      if (t.length < 4 || t.length > 300 || !/[@./]/.test(t)) return t;
      let i = 0, j = t.length;
      while (i < j && `"'([{<`.includes(t[i])) i++;
      while (j > i && `"')]}>.,;:!?`.includes(t[j - 1])) j--;
      if (j - i > 2 && t[i] === "*" && t[j - 1] === "*") {
        i++;
        j--;
      }
      const core = t.slice(i, j);
      const isLink = /^https?:\/\//i.test(core) || /^www\./i.test(core) || /@[\p{L}\p{N}_*'.~-]/u.test(core) || /[\p{L}\p{N}-]\.[\p{L}]{2,}\//u.test(core) || /^[\p{L}\p{N}][\p{L}\p{N}-]*(?:\.[\p{L}\p{N}-]{2,}){1,4}$/u.test(core) && !new RegExp("\\p{Ll}\\.\\p{Lu}", "u").test(core) && new RegExp("\\.\\p{L}{2,}$", "u").test(core);
      if (!isLink) return t;
      links.push(core);
      return `${t.slice(0, i)} \uF8EA${links.length - 1}\uF8EB ${t.slice(j)}`;
    }).join("");
  }
  function cleanCopy(raw, keepEmoji = () => false, links = []) {
    let s = raw.replace(/[⁰¹²³⁴-⁹₀-₉]+/g, (m) => `^${m}`).replace(/\u203C\uFE0F?/g, " ").normalize("NFKC");
    s = s.replace(/[\u00AD\u200B-\u200E\u2060\uFEFF\uFE0E\uFE0F\uE000-\uF8FF]/g, "").replace(/\r\n?/g, "\n");
    s = dropSafeDirectionMarks(s).replace(DECORATION, (e) => keepEmoji(emojiName(e)) ? ` ${emojiName(e)} ` : " ").replace(/[‘’‚‛′]/g, "'").replace(/[“”„‟″]/g, '"').replace(/[‐‑‒–—―]/g, "-").replace(/```/g, "");
    s = dropAddedLines(dropQuoteMarks(s));
    s = setLinksAside(s, links);
    s = s.replace(/~(?=[^\s~])([^~\n]+)~/g, "[crossed out] $1");
    s = s.replace(/(?<![\p{L}\p{N}*])(\*{1,3}) ?(?=[^\s*])([^*]+)(?<=\S)\1(?![\p{L}\p{N}*])/gu, "$2");
    s = s.replace(/(?<![\p{L}\p{N}_])(_{1,3})(?=[^\s_])([^_]+)(?<=\S)\1(?![\p{L}\p{N}_])/gu, "$2");
    s = s.replace(/(?<![\p{L}\p{N}`])`(?=[^\s`])([^`\n]+)(?<=\S)`(?![\p{L}\p{N}`])/gu, "$1");
    return s.replace(/[ \t]+/g, " ").replace(/ ?\n[ \n]*/g, "\n").trim();
  }
  function exactForm(raw, like) {
    const links = [];
    let s = foldMarks(cleanCopy(raw, (e) => !like || like.emoji.has(e), links), like?.fold ?? /* @__PURE__ */ new Set());
    s = phoneNumbers(nairaAmounts(s));
    s = s.replace(/\n/g, like && !like.lines ? " " : " \uF8F2 ");
    s = s.replace(new RegExp("(\\p{Ll})\\.(\\p{Lu})", "gu"), "$1. $2").toLowerCase();
    s = dropCorrectWeekday(datesToIso(hausaDates(longDayNames(s))));
    s = exactTimes(s);
    s = s.replace(/(?<![\d.,])\d{1,3}(?:,\d{3})+(?![\d,])/g, (m) => m[0] === "0" ? m : m.replace(/,/g, ""));
    s = s.replace(/\bno\.\s?(\d)/g, "number $1").replace(/\bpu\b/g, "polling unit");
    s = s.replace(/(?<=[\p{L}\p{M}\p{N}])[./_\-'](?=[\p{L}\p{N}])|(?<=\d)[:,](?=\d)/gu, (c) => String.fromCharCode(57344 + c.charCodeAt(0)));
    s = s.replace(/(?<![.!…])[.!…]+(?=[\s"')\]]|$)/g, " \uF8F0 ").replace(/(\d{2}[:\ue03a]\d{2}) \uf8f0/g, "$1").replace(/[,;]/g, " \uF8F1 ");
    s = s.replace(/(?<=[\p{L}\p{N})]\s?):-?(?=\s)/gu, ":");
    s = s.replace(/(?<=\s)-{1,3}(?=\s)/g, " ").replace(/(?<=[\p{L}\p{N}):]):(?=\s|$)/gu, " ").replace(/(?<=[\p{L}\p{N})] ):(?=\s)/gu, " ");
    let end = s.length;
    while (end > 0 && /[\s\uf8f0\uf8f1\uf8f2]/.test(s[end - 1])) end--;
    s = s.slice(0, end);
    s = s.replace(/([^\p{L}\p{M}\p{N}\s\ue000-\uf8ff])/gu, " $1 ");
    s = s.replace(/[\ue000-\ue0ff]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 57344));
    s = s.replace(/\uf8ea(\d+)\uf8eb/g, (_m, i) => `\uF8EA${links[+i]}\uF8EB`);
    return s.replace(/\s+/g, " ").trim();
  }
  function allCheckCodes(raw) {
    return [...showCode(raw).matchAll(new RegExp(CHECK_CODE_RE.source, "gi"))].map((m) => `TB-${m[1].toUpperCase()}`);
  }
  function isHarmlessCopy(signed, raw, checkCode) {
    const own = allCheckCodes(signed);
    const a = forwardedCore(signed), b = forwardedCore(raw);
    const like = { emoji: new Set([...a.normalize("NFKC").matchAll(DECORATION)].map((m) => emojiName(m[0]))), lines: cleanCopy(a).includes("\n"), fold: marksToFold(a, b) };
    const days = (t) => dayCount(cleanCopy(t));
    return days(b) <= days(a) && exactForm(a, like) === exactForm(b, like) && allCheckCodes(raw).every((c) => c === checkCode || own.includes(c));
  }
  var NOT_A_NAME = /(?<![\p{L}\p{N}])(?:fake|false|hoax|lies?|liar|scam|fraud|wrong|old|outdated|expired|cancell?ed|postponed|not|no|never|ignore|beware|warning|rumou?rs?|untrue|debunk(?:ed)?|joke|satire|parody|propaganda|breaking|urgent|correction|ƙarya|karya|iro|ugha|ụgha)(?![\p{L}\p{N}])/iu;
  var isName = (n) => n.length <= 40 && /^[\p{L}\p{M}\p{N}\s+.'’()-]+$/u.test(n) && n.trim().split(/\s+/).length <= 5 && !NOT_A_NAME.test(n);
  var bareLine = (l) => l.normalize("NFKC").replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, "").replace(/\s+/g, " ").toLowerCase();
  var APP_LINE = /^(?:as received|forwarded as received|forwarded(?: message| many times)?|original message|fwd?|fw)$/;
  var isAppLine = (l) => APP_LINE.test(l) || /^forwarded from /.test(l) && isName(l.slice(15));
  var isMailTrailer = (l) => /^get outlook for (?:android|ios|iphone)$/.test(l) || /^sent (?:from|via) /.test(l) && isName(l.replace(/^sent (?:from|via) (?:my )?/, ""));
  var CHAT_TIME = "\\d{1,2}[:.]\\d{2}(?:[:.]\\d{2})?(?:\\s?[ap]\\.?m\\.?)?";
  var CHAT_DATE = "\\d{1,2}[/.-]\\d{1,2}[/.-]\\d{2,4}";
  var CHAT_PREFIX = new RegExp(`^(?:\\[(?:${CHAT_TIME},\\s?${CHAT_DATE}|${CHAT_DATE},?\\s${CHAT_TIME})\\]|${CHAT_DATE},?\\s${CHAT_TIME}\\s[-\u2013])\\s([^:\\n]{1,40}):\\s+`, "i");
  var QUOTE_PAIRS = { '"': '"', "\u201C": "\u201D", "\xAB": "\xBB", "\u2018": "\u2019" };
  function dropSafeDirectionMarks(s) {
    if (!/[\u200F\u061C]/.test(s)) return s;
    const chars = [...s];
    const side = (i, step) => {
      for (let j = i + step; j >= 0 && j < chars.length; j += step) {
        if (new RegExp("\\p{N}", "u").test(chars[j])) return "digit";
        if (new RegExp("\\p{L}", "u").test(chars[j])) return "letter";
      }
      return "end";
    };
    return chars.filter((c, i) => !(/[\u200F\u061C]/.test(c) && side(i, -1) !== "digit" && side(i, 1) !== "digit")).join("");
  }
  function forwardedCore(raw) {
    let s = dropSafeDirectionMarks(raw.replace(/[\u00AD\u200B-\u200E\u2060\uFEFF]/g, "")).replace(/\r\n?/g, "\n").trim();
    for (let k = 0; k < 8; k++) {
      const before = s;
      const close = QUOTE_PAIRS[s[0]];
      if (close && s.length > 2 && s.endsWith(close) && !s.slice(1, -1).includes(s[0]) && !s.slice(1, -1).includes(close)) s = s.slice(1, -1).trim();
      const lines = s.split("\n");
      while (lines.length > 1 && (!lines[0].trim() || isAppLine(bareLine(lines[0])))) lines.shift();
      while (lines.length > 1 && (!lines[lines.length - 1].trim() || isMailTrailer(bareLine(lines[lines.length - 1])) || lines.length > 2 && OWN_FOOTER.test(lines[lines.length - 1].trim()))) lines.pop();
      s = lines.join("\n").trim();
      const chat = s.match(CHAT_PREFIX);
      if (chat && isName(chat[1].trim())) s = s.slice(chat[0].length).trim();
      s = s.replace(/^(?:fwd?|fw|forwarded)\s?:\s+(?=\S)/i, "");
      if (s === before) break;
    }
    return s;
  }

  // ../src/lib/similarity.ts
  var NUM_HASHES = 128;
  var BANDS = 32;
  var ROWS = NUM_HASHES / BANDS;
  var SHINGLE = 5;
  function shingles(normalized, k = SHINGLE) {
    const s = ` ${normalized} `;
    const out = /* @__PURE__ */ new Set();
    if (s.length <= k) {
      out.add(s);
      return out;
    }
    for (let i = 0; i <= s.length - k; i++) out.add(s.slice(i, i + k));
    return out;
  }
  function jaccard(a, b) {
    let inter = 0;
    for (const x of a) if (b.has(x)) inter++;
    const union = a.size + b.size - inter;
    return union === 0 ? 0 : inter / union;
  }
  function containment(a, b) {
    if (a.size === 0) return 0;
    let inter = 0;
    for (const x of a) if (b.has(x)) inter++;
    return inter / a.size;
  }
  function wordDiff(original, forwarded) {
    const changed = (d) => d.some((x) => x.op !== "same");
    const byWord = diffTokens(tokenize(original), tokenize(forwarded));
    if (changed(byWord)) return byWord;
    const asWritten = (s, lower) => s.normalize("NFC").replace(/\r\n?/g, "\n").replace(/\s*\n\s*/g, " \u21B5 ").trim().split(/\s+/).filter(Boolean).map((text) => ({ text, key: lower ? text.toLowerCase() : text }));
    const byMark = diffTokens(asWritten(original, true), asWritten(forwarded, true));
    return changed(byMark) ? byMark : diffTokens(asWritten(original, false), asWritten(forwarded, false));
  }
  function diffTokens(a, b) {
    const n = a.length;
    const m = b.length;
    const dp = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(0));
    for (let i2 = n - 1; i2 >= 0; i2--)
      for (let j2 = m - 1; j2 >= 0; j2--)
        dp[i2][j2] = a[i2].key === b[j2].key ? dp[i2 + 1][j2 + 1] + 1 : Math.max(dp[i2 + 1][j2], dp[i2][j2 + 1]);
    const ops = [];
    let i = 0;
    let j = 0;
    while (i < n && j < m) {
      if (a[i].key === b[j].key) {
        ops.push({ op: "same", text: b[j].text });
        i++;
        j++;
      } else if (dp[i + 1][j] >= dp[i][j + 1]) {
        ops.push({ op: "removed", text: a[i].text });
        i++;
      } else {
        ops.push({ op: "added", text: b[j].text });
        j++;
      }
    }
    while (i < n) ops.push({ op: "removed", text: a[i++].text });
    while (j < m) ops.push({ op: "added", text: b[j++].text });
    const merged = [];
    for (const o of ops) {
      const last = merged[merged.length - 1];
      if (last && last.op === o.op) last.text += ` ${o.text}`;
      else merged.push({ ...o });
    }
    return merged;
  }

  // tools/phone-rules.mjs
  function canonical(v) {
    if (v === null || typeof v !== "object") return JSON.stringify(v);
    if (Array.isArray(v)) return `[${v.map(canonical).join(",")}]`;
    return `{${Object.keys(v).filter((k) => v[k] !== void 0).sort().map((k) => `${JSON.stringify(k)}:${canonical(v[k])}`).join(",")}}`;
  }
  globalThis.prepareRegistry = (json) => JSON.stringify(
    JSON.parse(json).entries.map((e) => {
      const { seq, ts, type, actor, keyId, body, prevHash, sig, hash } = e;
      const text = (k) => typeof body[k] === "string" ? body[k] : void 0;
      const fields = {};
      for (const k of Object.keys(body)) if (typeof body[k] === "string") fields[k] = body[k];
      return { seq, ts, type, actor, keyId, prevHash, sig, hash, fields, bytes: canonical({ seq, ts, type, actor, keyId, body, prevHash }), normalized: type === "message.sign" ? normalize(text("text") ?? "") : void 0 };
    })
  );
  globalThis.harmlessCopy = (signed, raw, code) => isHarmlessCopy(signed, raw, code);
  globalThis.bareCode = (raw) => isBareCheckCode(raw) ? extractCheckCode(raw) : null;
  globalThis.normalizeText = (raw) => normalize(forwardedCore(raw));
  globalThis.findCode = (raw) => extractCheckCode(raw);
  globalThis.nearest = (query, listJSON, threshold) => {
    const sh = shingles(query);
    let best = -1, top = -1;
    JSON.parse(listJSON).forEach((t, i) => {
      const c = shingles(t);
      const score = Math.max(jaccard(sh, c), sh.size >= 40 ? containment(sh, c) * 0.95 : 0);
      if (score >= threshold && score > top) {
        best = i;
        top = score;
      }
    });
    return best;
  };
  globalThis.diffWords = (signed, received) => JSON.stringify(wordDiff(signed, received));
})();
