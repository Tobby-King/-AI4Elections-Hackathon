import { redirect } from "next/navigation";
import { publicDemo } from "./llm";

/** Staff screens. In the public demo they are closed to everyone, signed in or not. */
export const STAFF_PAGES = ["/issuer", "/review", "/monitor", "/staff", "/account"] as const;

/** Call at the top of a staff page. In the public demo it sends the visitor to /staff-closed. */
export function closedInPublicDemo(): void {
  if (publicDemo()) redirect("/staff-closed");
}
