import type { Metadata } from "next";
import "@/styles/onboard.css";
import { OnboardClient } from "./OnboardClient";

export const metadata: Metadata = { title: "Become an Issuer" };

/** Open to everyone, also in the public demo: the sandbox saves nothing. */
export default function Page() {
  return <OnboardClient />;
}
