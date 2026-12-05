import { CheckClient, type Sample } from "../CheckClient";
import * as T from "@/lib/tabbat";

export const dynamic = "force-dynamic";
export const metadata = { title: "Check a Message" };

export default function Page() {
  const idx = T.index();
  const msgs = [...idx.messages.values()];
  const find = (title: string) => msgs.find((m) => m.title.startsWith(title));
  const election = find("Date of the 2027")!;
  const pu = find("Relocation of a polling unit")!;
  const pvcOld = find("PVC collection in Lagos")!;
  const samples: Sample[] = [
    { label: "Genuine notice", dot: "var(--green)", text: `Forwarded\n🇳🇬 *${election.text.replace("Saturday, 20 February 2027", "Saturday, 20/02/2027")}*\n\nCheck: ${election.checkCode}` },
    { label: "Date changed", dot: "var(--red)", text: `Forwarded many times\n${election.text.replace("20 February 2027", "27 February 2027")} Please share to warn others.` },
    { label: "Polling unit moved", dot: "var(--red)", text: pu.text.replace("Kofar Kudu Model Primary School, 300 metres away", "Sabon Gari Market, 3 kilometres away") },
    { label: "Old notice reshared", dot: "var(--orange)", text: `🚨 ${pvcOld.text}` },
    { label: "Pidgin rumour", dot: "var(--label)", text: "Abeg una hear? INEC don shift presidential election go next week o. Make una no comot house this Saturday. Share am!!" },
    { label: "Hausa rumour", dot: "var(--label)", text: "Hukumar zabe ta ce an dage zaben shugaban kasa zuwa mako mai zuwa. Kada ku fita ranar Asabar." },
    { label: "New rumour", dot: "var(--gray)", text: "URGENT!!! INEC says all polling units in Surulere have been moved to the LGA secretariat for Saturday. Forward to everyone before it is deleted" },
    { label: "Just a code", dot: "var(--green)", text: election.checkCode },
  ];
  return <CheckClient samples={samples} />;
}
