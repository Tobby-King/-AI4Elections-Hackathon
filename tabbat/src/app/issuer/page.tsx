import type { Metadata } from "next";
import { closedInPublicDemo } from "@/lib/staff-page";
import { IssuerClient } from "./IssuerClient";

export const metadata: Metadata = { title: "Issuer Console" };
export const dynamic = "force-dynamic";

export default function Page() {
  closedInPublicDemo();
  return <IssuerClient />;
}
