import type { Metadata } from "next";
import { PhoneClient } from "./PhoneClient";
import * as T from "@/lib/tabbat";

export const metadata: Metadata = { title: "Basic Phone" };
export const dynamic = "force-dynamic";

export default function Page() {
  const idx = T.index();
  const codes = [...idx.messages.values()].slice(-6).map((m) => ({ code: m.checkCode, title: m.title }));
  return <PhoneClient codes={codes} />;
}
