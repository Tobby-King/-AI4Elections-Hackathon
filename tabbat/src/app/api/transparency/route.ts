import * as T from "@/lib/tabbat";
import { route } from "@/lib/http";
import { readFileSync, existsSync } from "node:fs";
import path from "node:path";

export const dynamic = "force-dynamic";
export const GET = route(async () => {
  const f = path.join(process.cwd(), "docs", "evaluation.json");
  return { ...T.transparency(), evaluation: existsSync(f) ? JSON.parse(readFileSync(f, "utf8")) : null };
});
