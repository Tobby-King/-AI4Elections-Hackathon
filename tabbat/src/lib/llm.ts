/**
 * Tabbat's own model: any server that speaks the OpenAI-compatible chat API
 * (llama.cpp `llama-server`, vLLM, Ollama). In production this is the
 * `llm` service in docker-compose.yml running an open-weight Qwen 3 model.
 *
 *   TABBAT_LLM_URL     e.g. http://llm:8080/v1   (unset = no model; rule-based fallbacks)
 *   TABBAT_LLM_MODEL   name the server expects (llama-server accepts any)
 *   TABBAT_LLM_API_KEY shared secret; llama-server checks it with --api-key
 *
 * Output is constrained to a JSON schema by the server (grammar-constrained
 * decoding) and validated again here. Every call has a timeout and returns
 * null on any failure, so callers always have a non-AI fallback.
 */

/**
 * Public demo mode: TABBAT_PUBLIC_DEMO=true. Strangers can check messages but
 * cannot sign in, sign, publish, see staff data or spend AI or voice credit.
 * Off by default for local work; on by default in the Docker image. Any value
 * other than false, 0, no, off or empty turns it on, so a typo fails safe.
 */
export function publicDemo(): boolean {
  return !["", "false", "0", "no", "off"].includes((process.env.TABBAT_PUBLIC_DEMO ?? "").trim().toLowerCase());
}

/** Tabbat's own self-hosted model and voices: no per-use bill, no outside company. */
const OWN_AI = ["TABBAT_LLM_URL", "TABBAT_TTS_URL", "TABBAT_EMBEDDINGS_URL"];

/** Settings that let the app spend money or reach other services, including the keys that send WhatsApp and X replies. */
const PAID = [
  "ANTHROPIC_API_KEY", "ANTHROPIC_AUTH_TOKEN", ...OWN_AI,
  "X_LIVE_ENABLED", "X_API_KEY", "X_API_SECRET", "X_ACCESS_TOKEN", "X_ACCESS_TOKEN_SECRET",
  "WHATSAPP_TOKEN", "MONITOR_LIVE_SEARCH", "MONITOR_WORKER_SECRET",
];

/**
 * TABBAT_DEMO_OWN_AI=true keeps Tabbat's own self-hosted model and voices in
 * the public demo. Claude, X, WhatsApp and live search stay off whatever it says.
 */
export function demoOwnAi(): boolean {
  return publicDemo() && ["true", "1", "yes", "on"].includes((process.env.TABBAT_DEMO_OWN_AI ?? "").trim().toLowerCase());
}

/** In the public demo these are removed from the process, so no code path can use them. */
export function dropPaidServices(): void {
  if (!publicDemo()) return;
  const keep = demoOwnAi() ? OWN_AI : [];
  for (const k of PAID) if (!keep.includes(k)) delete process.env[k];
}
dropPaidServices();

export interface LlmConfig {
  url?: string;
  model: string;
  ready: boolean;
}

export function llmConfig(): LlmConfig {
  dropPaidServices();
  const url = process.env.TABBAT_LLM_URL?.replace(/\/$/, "");
  return { url, model: process.env.TABBAT_LLM_MODEL ?? "qwen3-4b", ready: Boolean(url) };
}

// ---------------------------------------------------------------------------
// Reliability: a circuit breaker so a slow or failing model never stalls the app.
// After 3 failures in a row the model is skipped for 60 seconds and callers
// use their non-AI fallback; one success closes the breaker again.

const breaker = { failures: 0, openUntil: 0, lastMs: 0, lastError: "" };

export function modelAvailable(): boolean {
  return llmConfig().ready && Date.now() >= breaker.openUntil;
}

function recordFailure(err: string) {
  breaker.failures++;
  breaker.lastError = err.slice(0, 200);
  if (breaker.failures >= 3) breaker.openUntil = Date.now() + 60_000;
}

function recordSuccess(ms: number) {
  breaker.failures = 0;
  breaker.openUntil = 0;
  breaker.lastMs = ms;
}

export function breakerState() {
  return { open: Date.now() < breaker.openUntil, failures: breaker.failures, lastMs: breaker.lastMs, lastError: breaker.lastError };
}

const DEFAULT_TIMEOUT = Number(process.env.TABBAT_LLM_TIMEOUT_MS ?? 20_000);

function requestBody(cfg: LlmConfig, call: JsonCall, stream: boolean) {
  return JSON.stringify({
    model: cfg.model,
    temperature: 0,
    top_k: 1,
    seed: 7,
    stream,
    // llama-server: keep the shared system-prompt prefix in the KV cache between calls.
    cache_prompt: true,
    max_tokens: call.maxTokens ?? 600,
    messages: [
      // "/no_think" turns off Qwen 3's long reasoning mode: the schema does the structuring.
      { role: "system", content: `${call.system}\n/no_think` },
      { role: "user", content: call.user },
    ],
    response_format: { type: "json_schema", json_schema: { name: call.schemaName, strict: true, schema: call.schema } },
  });
}

function headers(): Record<string, string> {
  return {
    "content-type": "application/json",
    ...(process.env.TABBAT_LLM_API_KEY ? { authorization: `Bearer ${process.env.TABBAT_LLM_API_KEY}` } : {}),
  };
}

export interface JsonCall {
  system: string;
  user: string;
  schemaName: string;
  schema: Record<string, unknown>;
  maxTokens?: number;
  timeoutMs?: number;
}

/** Returns parsed JSON that matched the schema at generation time, or null. */
export async function llmJson<T>(call: JsonCall): Promise<{ data: T; model: string; ms: number } | null> {
  const cfg = llmConfig();
  if (!cfg.url || !modelAvailable()) return null;
  const started = Date.now();
  try {
    const res = await fetch(`${cfg.url}/chat/completions`, {
      method: "POST",
      headers: headers(),
      body: requestBody(cfg, call, false),
      signal: AbortSignal.timeout(call.timeoutMs ?? DEFAULT_TIMEOUT),
    });
    if (!res.ok) {
      recordFailure(`HTTP ${res.status}`);
      return null;
    }
    const body = (await res.json()) as { choices?: { message?: { content?: string } }[]; model?: string };
    const text = body.choices?.[0]?.message?.content ?? "";
    const json = text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1);
    if (!json) {
      recordFailure("empty response");
      return null;
    }
    const data = JSON.parse(json) as T;
    recordSuccess(Date.now() - started);
    return { data, model: body.model ?? cfg.model, ms: Date.now() - started };
  } catch (e) {
    recordFailure((e as Error).message);
    return null;
  }
}

/** Liveness for the dashboard's Connections panel. */
export async function llmHealth(): Promise<{ ready: boolean; model?: string; error?: string }> {
  const cfg = llmConfig();
  if (!cfg.url) return { ready: false, error: "TABBAT_LLM_URL not set" };
  try {
    let res = await fetch(`${cfg.url.replace(/\/v1$/, "")}/health`, { signal: AbortSignal.timeout(3000) });
    // Ollama has no /health; its OpenAI-style model list answers instead.
    if (res.status === 404) res = await fetch(`${cfg.url}/models`, { headers: headers(), signal: AbortSignal.timeout(3000) });
    return res.ok ? { ready: true, model: cfg.model } : { ready: false, error: `health ${res.status}` };
  } catch (e) {
    return { ready: false, error: (e as Error).message };
  }
}

/**
 * Streaming variant: calls `onText` with the growing JSON text as tokens
 * arrive (OpenAI-compatible SSE). Returns the final parsed JSON or null.
 */
export async function llmJsonStream<T>(call: JsonCall, onText: (soFar: string) => void): Promise<{ data: T; model: string; ms: number } | null> {
  const cfg = llmConfig();
  if (!cfg.url || !modelAvailable()) return null;
  const started = Date.now();
  try {
    const res = await fetch(`${cfg.url}/chat/completions`, {
      method: "POST",
      headers: headers(),
      body: requestBody(cfg, call, true),
      signal: AbortSignal.timeout(call.timeoutMs ?? DEFAULT_TIMEOUT),
    });
    if (!res.ok || !res.body) {
      recordFailure(`HTTP ${res.status}`);
      return null;
    }
    const ct = res.headers.get("content-type") ?? "";
    let text = "";
    let model = cfg.model;
    if (!ct.includes("text/event-stream")) {
      // Server ignored stream:true; treat as a normal response.
      const body = (await res.json()) as { choices?: { message?: { content?: string } }[]; model?: string };
      text = body.choices?.[0]?.message?.content ?? "";
      model = body.model ?? model;
      onText(text);
    } else {
      const reader = res.body.getReader();
      const dec = new TextDecoder();
      let buf = "";
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        buf += dec.decode(value, { stream: true });
        let nl: number;
        while ((nl = buf.indexOf("\n")) >= 0) {
          const line = buf.slice(0, nl).trim();
          buf = buf.slice(nl + 1);
          if (!line.startsWith("data:")) continue;
          const payload = line.slice(5).trim();
          if (payload === "[DONE]") continue;
          try {
            const j = JSON.parse(payload) as { choices?: { delta?: { content?: string } }[]; model?: string };
            const piece = j.choices?.[0]?.delta?.content ?? "";
            if (j.model) model = j.model;
            if (piece) {
              text += piece;
              onText(text);
            }
          } catch {
            /* keep-alive or partial line */
          }
        }
      }
    }
    const json = text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1);
    if (!json) {
      recordFailure("empty response");
      return null;
    }
    const data = JSON.parse(json) as T;
    recordSuccess(Date.now() - started);
    return { data, model, ms: Date.now() - started };
  } catch (e) {
    recordFailure((e as Error).message);
    return null;
  }
}

/** Pulls each complete object out of a partially streamed JSON array named `key`. */
export function completedArrayItems(partial: string, key: string): string[] {
  const at = partial.indexOf(`"${key}"`);
  if (at < 0) return [];
  const start = partial.indexOf("[", at);
  if (start < 0) return [];
  const items: string[] = [];
  let depth = 0;
  let inStr = false;
  let esc = false;
  let objStart = -1;
  for (let i = start + 1; i < partial.length; i++) {
    const c = partial[i];
    if (inStr) {
      if (esc) esc = false;
      else if (c === "\\") esc = true;
      else if (c === '"') inStr = false;
      continue;
    }
    if (c === '"') inStr = true;
    else if (c === "{") {
      if (depth === 0) objStart = i;
      depth++;
    } else if (c === "}") {
      depth--;
      if (depth === 0 && objStart >= 0) {
        items.push(partial.slice(objStart, i + 1));
        objStart = -1;
      }
    } else if (c === "]" && depth === 0) break;
  }
  return items;
}

/** Reads a top-level string field once it is complete in partially streamed JSON. */
export function completedString(partial: string, key: string): string | null {
  const m = partial.match(new RegExp(`"${key}"\\s*:\\s*"((?:[^"\\\\]|\\\\.)*)"`));
  if (!m) return null;
  try {
    return JSON.parse(`"${m[1]}"`) as string;
  } catch {
    return null;
  }
}
