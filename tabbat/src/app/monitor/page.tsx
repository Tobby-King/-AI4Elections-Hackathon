import type { Metadata } from "next";
import { MonitorClient } from "./MonitorClient";

export const metadata: Metadata = { title: "Monitoring · Tabbat" };

export default function Page() {
  return <MonitorClient />;
}
