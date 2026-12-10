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
  var FORWARD_BANNER = /^[^\p{L}\p{N}\n]*(?:forwarded(?: many times)?|fwd?|fw|-+\s*forwarded message\s*-+)[^\p{L}\p{N}\n]*$/gimu;
  var CHECK_FOOTER = /(?:^|\n)\s*(?:verify|check)(?: code)?\s*(?:at [^\n:]+)?:?\s*TB[-\s]?[0-9A-Z]{4}[^\n]*/gi;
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
    s = s.replace(FORWARD_BANNER, "");
    s = s.replace(CHECK_FOOTER, "\n");
    s = s.replace(/(^|\s)[*_~]+|[*_~]+(?=\s|$|[.,;:!?])/g, "$1");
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
  function extractCheckCode(raw) {
    const m = raw.normalize("NFKC").match(CHECK_CODE_RE);
    return m ? `TB-${m[1].toUpperCase()}` : null;
  }
  function isBareCheckCode(raw) {
    return /^\s*TB[-\s]?[0-9A-HJKMNP-TV-Z]{4}\s*$/i.test(raw.normalize("NFKC"));
  }
  var WEEKDAY = "(mon|tues?|wed(?:nes)?|thu(?:rs?)?|fri|sat(?:ur)?|sun)(?:day)?";
  var DAY_INDEX = { sun: 0, mon: 1, tue: 2, wed: 3, thu: 4, fri: 5, sat: 6 };
  var COPY_QUOTE = /^[ \t]*>+[ \t]?(?![\s>]*[\d₦])/gm;
  var COPY_BANNER = /^[ \t*_-]*(?:forwarded(?: many times)?|fwd?|fw|-+\s*forwarded message\s*-+)[ \t*_:-]*$/gim;
  var OWN_FOOTER = /^[ \t]*(?:verify|check)(?: code)?(?: at tabbat\.ng)?[ \t]*:?[ \t]*TB[-\s]?[0-9A-HJKMNP-TV-Z]{4}(?: at tabbat\.ng(?: or sms it to 32082)?)?[ \t]*\.?[ \t]*$/gim;
  var DECORATION = /(?:🇳🇬|[🚨📢📣🔔🗳📌📍📝📄📰👉👇👆🙏🤝👍👏💪💚❤🤍✅✔☑🟢🔴⚠❗⭐🌟✨➡🔥🎉😀😃😄😊🙂][\u{1F3FB}-\u{1F3FF}]?)/gu;
  function dropCorrectWeekday(s) {
    return s.replace(new RegExp(`\\b${WEEKDAY}\\b\\.?,?\\s+(?:the\\s+)?(?=(\\d{4})-(\\d{2})-(\\d{2})\\b)`, "gi"), (m, day, y, mo, d) => {
      const t = new Date(Date.UTC(+y, +mo - 1, +d));
      return t.getUTCDate() === +d && DAY_INDEX[day.slice(0, 3).toLowerCase()] === t.getUTCDay() ? "" : m;
    });
  }
  function exactTimes(s) {
    const to24 = (h, mi, ap, m) => {
      const n = parseInt(h, 10);
      if (n < 1 || n > 12 || parseInt(mi, 10) > 59) return m;
      return `${pad(n % 12 + (ap.toLowerCase() === "p" ? 12 : 0))}:${mi}`;
    };
    return s.replace(/(?<![\d:.])(\d{1,2})[:.](\d{2})\s*([ap])\.?\s*m\b\.?/gi, (m, h, mi, ap) => to24(h, mi, ap, m)).replace(/(?<![\d:.])(\d{1,2})\s*([ap])\.?\s*m\b\.?/gi, (m, h, ap) => to24(h, "00", ap, m)).replace(/(?<![\d:])(\d):(\d{2})(?![\d:]|\s*[ap]\.?\s*m\b)/g, "0$1:$2");
  }
  function cleanCopy(raw) {
    let s = raw.replace(/[⁰¹²³⁴-⁹₀-₉]+/g, (m) => `^${m}`).normalize("NFKC");
    s = s.replace(/[­​-‎⁠﻿︎️]/g, "").replace(DECORATION, " ").replace(/[‘’‚‛′]/g, "'").replace(/[“”„‟″]/g, '"').replace(/[‐‑‒–—―]/g, "-").replace(/`{1,3}/g, "");
    s = s.replace(COPY_QUOTE, "");
    s = s.replace(/~+(?=\S)([^~\n]*[^~\s])~+/g, "[crossed out] $1");
    s = s.replace(/(^|[^\p{L}\p{N}])[*_~]+(?=[\p{L}\p{N}"'(*_~])/gmu, "$1").replace(/([\p{L}\p{N}.,;:!?"')])[*_~]+(?![\p{L}\p{N}])/gu, "$1");
    s = s.replace(COPY_BANNER, "").replace(OWN_FOOTER, "");
    return s.replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n").trim();
  }
  function exactForm(raw) {
    let s = cleanCopy(raw);
    s = s.replace(new RegExp("(\\p{Ll})\\.(\\p{Lu})", "gu"), "$1. $2").toLowerCase();
    s = dropCorrectWeekday(datesToIso(s));
    s = exactTimes(s);
    s = s.replace(/(?<![\d.,])\d{1,3}(?:,\d{3})+(?![\d,])/g, (m) => m[0] === "0" ? m : m.replace(/,/g, ""));
    s = s.replace(/\bno\.\s*(\d)/g, "number $1").replace(/\bpu\b/g, "polling unit");
    s = s.replace(/(?<=[\p{L}\p{M}\p{N}])[./_\-](?=[\p{L}\p{N}])|(?<=\d)[:,](?=\d)/gu, (c) => String.fromCharCode(57344 + c.charCodeAt(0)));
    s = s.replace(/[.!…]+(?=[\s"')\]]|$)/g, " \uF8F0 ").replace(/(\d{2}[:\ue03a]\d{2}) \uf8f0/g, "$1").replace(/[,;]/g, " \uF8F1 ").replace(/[\s\uf8f0\uf8f1"')\]]+$/u, "");
    s = s.replace(/\?/g, " ? ").replace(/[\p{Zs}\p{Zl}\p{Zp}\s]+/gu, " ");
    s = s.replace(/[!"'(),.:;*_\-/\[\]{}…·•«»]/g, " ");
    s = s.replace(/[]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 57344));
    return s.replace(/\s+/g, " ").trim();
  }
  function allCheckCodes(raw) {
    return [...raw.normalize("NFKC").matchAll(new RegExp(CHECK_CODE_RE.source, "gi"))].map((m) => `TB-${m[1].toUpperCase()}`);
  }
  function isHarmlessCopy(signed, raw, checkCode) {
    const own = allCheckCodes(signed);
    const days = (t) => cleanCopy(t).match(WEEKDAYS)?.length ?? 0;
    return days(raw) <= days(signed) && exactForm(signed) === exactForm(raw) && allCheckCodes(raw).every((c) => c === checkCode || own.includes(c));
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
})();
