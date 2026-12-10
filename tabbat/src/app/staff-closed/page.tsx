import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Staff tools are off" };

/** Where staff pages send visitors in the public demo. */
export default function Page() {
  return (
    <section className="tile">
      <h1 className="large-title">Staff tools are off</h1>
      <p>This is a public demo. Signing, publishing, fact-checker review and monitoring are switched off here.</p>
      <p>You can still check a message, look up a check code, and read the registry.</p>
      <p>The demo uses made-up notices. It is not an INEC service.</p>
      <p><Link href="/check">Check a message</Link> · <Link href="/registry">Read the registry</Link></p>
    </section>
  );
}
