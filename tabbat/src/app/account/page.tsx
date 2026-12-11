import type { Metadata } from "next";
import { AccountClient } from "./AccountClient";
import { closedInPublicDemo } from "@/lib/staff-page";

export const metadata: Metadata = { title: "Your account" };
export const dynamic = "force-dynamic";
export default function Page() {
  closedInPublicDemo();
  return <AccountClient />;
}
