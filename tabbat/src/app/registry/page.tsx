import type { Metadata } from "next";
import { RegistryClient } from "./RegistryClient";

export const metadata: Metadata = { title: "Registry" };
export default function Page() {
  return <RegistryClient />;
}
