/**
 * Issuers from the command line: the registry operator's side of onboarding.
 * Run it where the server's data folder is, with the same TABBAT_DATA_DIR and
 * TABBAT_KEY_ENCRYPTION_KEY as the server. Stop Tabbat first (or restart it
 * after): a running server does not see the change.
 *
 *   npm run issuer -- sandbox [--issuer sandbox-newsroom]   (no data touched: the 8-step walk-through)
 *   npm run issuer -- add --id okan-room --name "Okan Civic Situation Room" --short "Okan Room" \
 *        --role observer --aliases "Okan Room,Okan CSR"
 *   npm run issuer -- rotate --id okan-room                 (scheduled key change)
 *   npm run issuer -- revoke-key --id okan-room             (key lost or stolen: revoke and replace)
 *   npm run issuer -- list
 *
 * Only add an organisation after checking who it is by phone or in person.
 * Roles: electoral-body, observer, newsroom. Parties, candidates and campaigns cannot sign.
 * Then give its staff a signing account:
 *   npm run staff -- add --username okan1 --name "..." --roles issuer --issuer okan-room
 */
const [cmd, ...rest] = process.argv.slice(2);

function flag(name: string): string | undefined {
  const i = rest.indexOf(`--${name}`);
  return i >= 0 ? rest[i + 1] : undefined;
}

function fail(message: string): never {
  console.error(message);
  process.exit(1);
}

async function sandbox() {
  const { runSandbox, SANDBOX_ISSUERS } = await import("../src/lib/onboarding");
  const id = flag("issuer") ?? SANDBOX_ISSUERS[0].id;
  const r = runSandbox(id);
  console.log(`Sandbox onboarding for ${r.issuer.name}. Nothing is saved.\n`);
  r.steps.forEach((s, i) => {
    console.log(`${i + 1}. ${s.title}  [${s.who}]  chain ${s.chainOk ? "intact" : "BROKEN"}`);
    for (const f of s.facts) console.log(`     ${f.label}: ${f.value}`);
  });
  console.log(`\n${r.chain.checked} entries, chain ${r.chain.ok ? "verified" : "FAILED"}; fake with the stolen key ${r.forgery.ok ? "ACCEPTED (bug)" : "refused"}. ${r.ms} ms.`);
  if (!r.chain.ok || r.forgery.ok) process.exit(1);
}

async function main() {
  if (cmd === "sandbox") return sandbox();
  const T = await import("../src/lib/tabbat");
  if (cmd === "list") {
    for (const i of T.issuersPublic()) console.log(`${i.id.padEnd(24)} ${i.name}`);
    return;
  }
  const id = flag("id") ?? fail("Give --id.");
  if (cmd === "add") {
    const r = T.registerIssuer({
      id,
      name: flag("name") ?? fail('Give --name, for example --name "Okan Civic Situation Room".'),
      shortName: flag("short"),
      role: flag("role") ?? fail(`Give --role, one of: ${T.ISSUER_ROLES.join(", ")}`),
      aliases: (flag("aliases") ?? "").split(","),
    }, "cli");
    console.log(`Added ${r.issuerId}. Key ${r.keyId}, public key ${r.publicKey}.`);
    console.log(`Next: npm run staff -- add --username <name> --name "<full name>" --roles issuer --issuer ${r.issuerId}`);
  } else if (cmd === "rotate") {
    console.log(`New key for ${id}: ${T.rotateKey(id, false, "cli").keyId}. Notices signed before stay valid.`);
  } else if (cmd === "revoke-key") {
    console.log(`Old key revoked; new key for ${id}: ${T.rotateKey(id, true, "cli").keyId}. Everything signed with the old key now shows as revoked.`);
  } else fail("Use: npm run issuer -- sandbox | add | rotate | revoke-key | list   (see scripts/issuer.mts)");
}

try {
  await main();
} catch (e) {
  fail(`Not saved: ${(e as Error).message}`);
}
process.exit(0);
