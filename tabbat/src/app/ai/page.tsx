import type { Metadata } from "next";
import { AiExperience } from "./AiExperience";

export const metadata: Metadata = { title: "Ask Tabbat" };

export default function Page() {
  return <AiExperience />;
}
