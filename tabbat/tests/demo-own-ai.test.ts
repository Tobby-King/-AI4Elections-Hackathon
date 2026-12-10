/** Public demo: only Tabbat's own self-hosted model and voices may stay on, and only when asked. */
import { test, afterEach } from "node:test";
import assert from "node:assert/strict";
import { dropPaidServices } from "../src/lib/llm";

const KEYS = ["TABBAT_PUBLIC_DEMO", "TABBAT_DEMO_OWN_AI", "TABBAT_LLM_URL", "TABBAT_TTS_URL", "ANTHROPIC_API_KEY", "WHATSAPP_TOKEN", "X_API_KEY"];
afterEach(() => { for (const k of KEYS) delete process.env[k]; });

function setAll(extra: Record<string, string>) {
  Object.assign(process.env, {
    TABBAT_LLM_URL: "http://ollama:11434/v1",
    TABBAT_TTS_URL: "http://kokoro:8880/v1",
    ANTHROPIC_API_KEY: "sk-test",
    WHATSAPP_TOKEN: "wa-test",
    X_API_KEY: "x-test",
    ...extra,
  });
}

test("the public demo removes own AI too unless TABBAT_DEMO_OWN_AI is on", () => {
  setAll({ TABBAT_PUBLIC_DEMO: "true" });
  dropPaidServices();
  for (const k of ["TABBAT_LLM_URL", "TABBAT_TTS_URL", "ANTHROPIC_API_KEY", "WHATSAPP_TOKEN", "X_API_KEY"]) assert.equal(process.env[k], undefined, k);
});

test("TABBAT_DEMO_OWN_AI keeps own model and voices, never paid services", () => {
  setAll({ TABBAT_PUBLIC_DEMO: "true", TABBAT_DEMO_OWN_AI: "true" });
  dropPaidServices();
  assert.equal(process.env.TABBAT_LLM_URL, "http://ollama:11434/v1");
  assert.equal(process.env.TABBAT_TTS_URL, "http://kokoro:8880/v1");
  for (const k of ["ANTHROPIC_API_KEY", "WHATSAPP_TOKEN", "X_API_KEY"]) assert.equal(process.env[k], undefined, k);
});

test("a typo in TABBAT_DEMO_OWN_AI keeps own AI off", () => {
  setAll({ TABBAT_PUBLIC_DEMO: "true", TABBAT_DEMO_OWN_AI: "ture" });
  dropPaidServices();
  assert.equal(process.env.TABBAT_LLM_URL, undefined);
});

test("outside the public demo nothing is removed", () => {
  setAll({});
  dropPaidServices();
  assert.equal(process.env.ANTHROPIC_API_KEY, "sk-test");
  assert.equal(process.env.TABBAT_LLM_URL, "http://ollama:11434/v1");
});

test("Ask Tabbat plans with the built-in rules unless TABBAT_PLANNER=model", async () => {
  const { plannerUsesModel } = await import("../src/lib/insights");
  delete process.env.TABBAT_PLANNER;
  assert.equal(plannerUsesModel(), false);
  process.env.TABBAT_PLANNER = " Model ";
  assert.equal(plannerUsesModel(), true);
  process.env.TABBAT_PLANNER = "rules";
  assert.equal(plannerUsesModel(), false);
  delete process.env.TABBAT_PLANNER;
});
