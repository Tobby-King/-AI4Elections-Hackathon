import type { Metadata } from "next";
import { StaffClient } from "./StaffClient";
import { closedInPublicDemo } from "@/lib/staff-page";

export const metadata: Metadata = { title: "Staff Accounts" };
export const dynamic = "force-dynamic";
export default function Page() {
  closedInPublicDemo();
  return <StaffClient />;
}
