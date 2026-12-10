import type { Metadata } from "next";
import { closedInPublicDemo } from "@/lib/staff-page";
import { MonitorClient } from "./MonitorClient";

export const metadata: Metadata = { title: "Monitoring · Tabbat" };

export const dynamic = "force-dynamic";

export default function Page() {
  closedInPublicDemo();
  return <MonitorClient />;
}
