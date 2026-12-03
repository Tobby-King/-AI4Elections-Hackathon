import type { Metadata } from "next";
import { IssuerClient } from "./IssuerClient";

export const metadata: Metadata = { title: "Issuer Console" };
export default function Page() {
  return <IssuerClient />;
}
