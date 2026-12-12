/**
 * Rules that let harmless forwarding artefacts through (sprint-altered, 12 Dec 2026),
 * and the changes they must still catch.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { forwardedCore, isHarmlessCopy, looseKey, normalize } from "../src/lib/normalize";

const EN = "INEC Lagos: Ad-hoc staff for the 2027 elections will receive a training allowance of ₦15,000 by 30 January 2027. Report any unpaid allowance on 0700 222 3333 or at www.inec-adhoc.example/claims. Do not pay anyone to be selected.";
const HA = "Sanarwar INEC: Za a gudanar da zaɓen Shugaban Ƙasa da na Majalisar Tarayya a ranar Asabar, 20 ga Fabrairu 2027. Rumfunan zaɓe za su buɗe da ƙarfe 8:30 na safe. Ku zo da katin zaɓenku (PVC).";
const YO = "Ìkéde INEC: Ìdìbò Ààrẹ yóò wáyé ní ọjọ́ Àbámẹ́ta, 20 February 2027. Àwọn ibùdó ìdìbò yóò ṣí ní agogo 8:30am.";
const ok = (signed: string, raw: string) => assert.ok(isHarmlessCopy(signed, raw, "TB-AAAA"), raw);
const no = (signed: string, raw: string) => assert.ok(!isHarmlessCopy(signed, raw, "TB-AAAA"), raw);

test("normalize() is unchanged for signed texts, so stored fingerprints still match", () => {
  assert.equal(normalize(EN), "inec lagos: ad hoc staff for the 2027 elections will receive a training allowance of 15000 by 2027-01-30 report any unpaid allowance on 0700 222 3333 or at www inec adhoc example claims do not pay anyone to be selected");
});

test("lines and prefixes that apps add are set aside", () => {
  for (const w of ["Fwd: X", "FW: X", "As received\n\nX", "*Forwarded as received*\nX", "Forwarded from Ward 4 Youth Forum\nX", "-----Original Message-----\nX", "[12:30, 03/12/2026] Ade: X", "12/3/26, 9:04 PM - +234 803 555 0101: X", "X\n\nSent from my iPhone", "X\nGet Outlook for Android", "“X”"])
    assert.equal(forwardedCore(w), "X", w);
});

test("a name or channel that comments on the notice is not set aside", () => {
  for (const w of ["[12:30, 03/12/2026] FAKE NEWS: X", "Forwarded from Old notice\nX", "[12:30, 03/12/2026] Ade said this is not true: X", "Please read:\nX", "X\nSent from my iPhone. Polls cancelled"])
    assert.notEqual(forwardedCore(w), "X", w);
});

test("harmless forwarding artefacts are official", () => {
  ok(EN, `[3/12/26, 9:04 PM] Mama Bisi: ${EN}\n\nSent from Yahoo Mail on Android`);
  ok(EN, EN.replace("0700 222 3333", "+234 700 222 3333"));
  ok(EN, EN.replace("0700 222 3333", "07002223333"));
  ok(EN, EN.replace("₦15,000", "N15,000"));
  ok(EN, EN.replace("₦15,000", "NGN 15000"));
  ok(EN, EN.replace("unpaid", "`unpaid`"));
  ok(EN, `⏰📅 ${EN} 💯`);
  ok(EN, EN.replace("INEC Lagos:", "INEC Lagos :"));
  ok(EN, EN.replace("pay", "pa­y"));
  ok(HA, HA.replace("20 ga Fabrairu 2027", "20/02/2027"));
  ok(HA, HA.replace("Asabar, ", ""));
  ok(HA, HA.replace(/ƙ/g, "k").replace(/Ƙ/g, "K"));
  ok(YO, YO.normalize("NFD").replace(/\p{M}/gu, ""));
  ok(YO, YO.replace("ọjọ́ Àbámẹ́ta, ", ""));
});

test("real changes are still caught", () => {
  no(EN, EN.replace("0700 222 3333", "0700 222 3334"));
  no(EN, EN.replace("0700 222 3333", "+234 700 222 3334"));
  no(EN, EN.replace("0700 222 3333", "0700 222 333"));
  no(EN, EN.replace("₦15,000", "N1,500"));
  no(EN, EN.replace("₦15,000", "$15,000"));
  no(EN, EN.replace("Do not pay", "Do pay"));
  no(EN, EN.replace("claims", "claim"));
  no(EN, `Fwd: ${EN.replace("30 January", "31 January")}`);
  no(EN, `[12:30, 03/12/2026] FAKE: ${EN}`);
  no(EN, `${EN} ❌`);
  no(HA, HA.replace("20 ga Fabrairu 2027", "21/02/2027"));
  no(HA, HA.replace("Asabar", "Lahadi"));
  no(HA, HA.replace("Asabar, 20", "Lahadi, 20"));
  no(YO, YO.replace("Àbámẹ́ta", "Àìkú"));
  // Leaving out every tone mark is harmless; changing one tone mark when the rest are typed is not.
  no(YO, YO.replace("ṣí", "ṣì"));
  // A right-to-left mark between digits can show "2027" as "2720", so it stays a change.
  no(EN, EN.replace("2027 elections", "20‏27 elections"));
  // A day name may be dropped beside a full date, never added.
  no(HA.replace("Asabar, ", ""), HA);
});

test("the rough key only finds candidates; a different text with the same letters is not official", () => {
  assert.equal(looseKey(EN), looseKey(EN.replace("₦15,000", "N15,000").replace(/ /g, "  ")));
  const swapped = EN.replace("Do not pay anyone to be selected.", "Do not pay, anyone to be selected.");
  assert.equal(looseKey(swapped), looseKey(EN));
  no(EN, swapped);
});
