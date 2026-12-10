import type { Metadata } from "next";
import { closedInPublicDemo } from "@/lib/staff-page";
import { ReviewClient } from "./ReviewClient";

export const metadata: Metadata = { title: "Fact-Checkers" };
export const dynamic = "force-dynamic";

export default function Page() {
  closedInPublicDemo();
  return <ReviewClient />;
}
