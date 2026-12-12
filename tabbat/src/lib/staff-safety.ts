/**
 * Which staff safety rules this server runs with, for the transparency page.
 * Read-only: it names settings, never accounts, and opens no staff tool.
 */
import { publicDemo } from "./llm";
import { twoPersonRule } from "./two-person";
import { twoStepRequired } from "./two-step";

export function staffSafety() {
  return { twoPersonRule: twoPersonRule(), twoStepRequired: twoStepRequired(), staffSignIn: !publicDemo() };
}
