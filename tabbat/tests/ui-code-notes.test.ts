import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { STRINGS } from "../src/lib/i18n";
import { LANGS } from "../src/lib/types";

process.env.TABBAT_DATA_DIR = mkdtempSync(join(tmpdir(), "tabbat-ui-"));

test("USSD and SMS keep the compare line for a code, in every language", async () => {
  const { smsReply, ussdReply } = await import("../src/lib/channels");
  for (const code of ["TB-K4Z3", "TB-BR1W"])
    for (const [i, lang] of LANGS.entries()) {
      const line = STRINGS[lang].codeOnly.split("{text}")[0];
      const ussd = await ussdReply(`3*${i + 1}*1*${code.slice(3)}`);
      assert.ok(ussd.includes(line), `${lang} ${code}: ${ussd}`);
      assert.ok(ussd.length <= 4 + 175, `${ussd.length}: ${ussd}`);
      const sms = await smsReply(code, lang);
      assert.ok(sms.includes(line) && sms.length <= 459, sms);
    }
});

test("live X says when the answer is not about the code in the question", async () => {
  const { codeNote } = await import("../src/lib/x-live");
  const post = "INEC says voting ends at noon.";
  assert.match(codeNote(post, "@TabbatCheck TB-K4Z3 true?"), /post above, not code TB-K4Z3/);
  assert.match(codeNote("TB-K4Z3", "@TabbatCheck"), /only the original notice/);
  assert.equal(codeNote(`${post} TB-K4Z3`, "@TabbatCheck TB-K4Z3"), "");
  assert.equal(codeNote(post, "@TabbatCheck is this true?"), "");
});

test("the simulated feed adds the same notes", async () => {
  const { codeNotes } = await import("../src/app/social/SocialClient");
  const post = { text: "INEC says voting ends at noon." };
  assert.deepEqual(codeNotes([{ text: "@TabbatCheck TB-K4Z3" }, post]), { askedCode: "TB-K4Z3" });
  assert.deepEqual(codeNotes([{ text: "@TabbatCheck is this true?" }, post]), {});
  assert.deepEqual(codeNotes([{ text: "@TabbatCheck is this true?" }, { text: "TB-K4Z3" }]), { bareCode: true });
  // Asking again under Tabbat's own reply still means the first post.
  assert.deepEqual(codeNotes([{ text: "@TabbatCheck TB-K4Z3" }, { text: "reply", bot: true }, { text: "@TabbatCheck is this true?" }, post]), { askedCode: "TB-K4Z3" });
});
