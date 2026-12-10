import type { Metadata } from "next";
import { TransparencyClient } from "./TransparencyClient";

export const metadata: Metadata = { title: "Transparency" };
export default function Page() {
  return <TransparencyClient />;
}
