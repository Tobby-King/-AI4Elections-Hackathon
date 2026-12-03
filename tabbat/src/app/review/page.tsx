import type { Metadata } from "next";
import { ReviewClient } from "./ReviewClient";

export const metadata: Metadata = { title: "Fact-Checkers" };
export default function Page() {
  return <ReviewClient />;
}
