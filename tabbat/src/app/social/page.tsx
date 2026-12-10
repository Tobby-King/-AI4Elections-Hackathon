import type { Metadata } from "next";
import { SocialClient } from "./SocialClient";

export const metadata: Metadata = { title: "Social Feed" };
export default function Page() {
  return <SocialClient />;
}
