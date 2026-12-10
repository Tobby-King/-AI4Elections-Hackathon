/**
 * Hides small groups in the counts of checked messages.
 *
 * A group of 1 to 4 is never shown. That is not enough on its own: when the
 * total and every other group are shown, a subtraction gives the hidden
 * number. So one fixed set of numbers is chosen for every view (headline
 * numbers, charts and tables, with or without filters). A number is shown only
 * when all the shown numbers together still do not give away a hidden one.
 * Totals are chosen first, then single groups, then combinations.
 *
 * Numbers another page already shows (the transparency page) are passed in
 * as `public`, so the choice here is made around them: two pages that each
 * hide a different larger group would together give a small one away.
 */
export const ANY = "*";

/** Keys of `metrics` are "outcome|channel|lang". Use ANY for "all of them". */
export type SafeCounts = (outcome: string, channel: string, lang: string) => number | null;

const EPS = 1e-9;
let memo: { key: string; shown: SafeCounts } | undefined;

export function safeCounts(metrics: Record<string, number>, min: number, shownElsewhere: string[][] = []): SafeCounts {
  const base = Object.entries(metrics).filter(([, n]) => n > 0).sort(([a], [b]) => (a < b ? -1 : 1));
  const elsewhere = [...new Set(shownElsewhere.map((p) => p.join("|")))].sort();
  const key = `${min}:${JSON.stringify(base)}:${elsewhere.join(",")}`;
  if (memo?.key !== key) memo = { key, shown: choose(base, min, elsewhere) };
  return memo.shown;
}

interface Cell {
  key: string;
  parts: string[];
  n: number;
  level: number;
  row: Float64Array;
  shown: boolean;
}

function choose(base: [string, number][], min: number, elsewhere: string[]): SafeCounts {
  // Every group that can be asked for, as a sum of the smallest groups.
  const cells = new Map<string, Cell>();
  base.forEach(([k, n], i) => {
    const p = k.split("|");
    for (let mask = 0; mask < 8; mask++) {
      const parts = p.map((x, d) => (mask & (1 << d) ? x : ANY));
      const id = parts.join("|");
      let c = cells.get(id);
      if (!c) cells.set(id, (c = { key: id, parts, n: 0, level: parts.filter((x) => x !== ANY).length, row: new Float64Array(base.length), shown: false }));
      c.n += n;
      c.row[i] = 1;
    }
  });
  // A family is a group and the groups it splits into, for example all channels and each channel.
  const families = new Map<string, { parent: Cell; children: Cell[] }>();
  for (const c of cells.values())
    c.parts.forEach((x, d) => {
      if (x === ANY) return;
      const parent = cells.get(c.parts.map((y, i) => (i === d ? ANY : y)).join("|"))!;
      const f = families.get(`${parent.key}#${d}`) ?? { parent, children: [] };
      f.children.push(c);
      families.set(`${parent.key}#${d}`, f);
    });
  const familiesOf = new Map<Cell, { parent: Cell; children: Cell[] }[]>();
  for (const f of families.values()) for (const c of [f.parent, ...f.children]) familiesOf.set(c, [...(familiesOf.get(c) ?? []), f]);

  const small = (c: Cell) => c.n < min;
  // What is left when the shown parts are taken off a shown whole must not be, or contain, one guessable small group.
  const familyOk = (f: { parent: Cell; children: Cell[] }) => {
    if (!f.parent.shown) return true;
    const hidden = f.children.filter((c) => !c.shown);
    if (!hidden.some(small)) return true;
    const left = hidden.reduce((a, c) => a + c.n, 0);
    // Two hidden groups adding to 2, or two under 5 adding to 8, leave only one answer.
    const onlyOneAnswer = left === hidden.length || (hidden.every(small) && left >= hidden.length * (min - 1));
    return hidden.length >= 2 && left >= min && !onlyOneAnswer;
  };

  // Rows of numbers already shown, reduced so each has its own leading column.
  const basis: { pivot: number; row: Float64Array }[] = [];
  const reduce = (row: Float64Array, by: { pivot: number; row: Float64Array }) => {
    const f = row[by.pivot];
    if (Math.abs(f) < EPS) return;
    for (let i = 0; i < row.length; i++) row[i] -= f * by.row[i];
    row[by.pivot] = 0;
  };
  // Each small group, with everything the shown numbers explain taken away. Zero would mean it can be worked out.
  const secrets = [...cells.values()].filter(small).map((c) => Float64Array.from(c.row));

  const add = (row: Float64Array) => {
    let pivot = -1;
    for (let i = 0; i < row.length; i++) if (Math.abs(row[i]) > EPS && (pivot < 0 || Math.abs(row[i]) > Math.abs(row[pivot]))) pivot = i;
    if (pivot < 0) return;
    const lead = row[pivot];
    for (let i = 0; i < row.length; i++) row[i] /= lead;
    const next = { pivot, row };
    for (const b of basis) reduce(b.row, next);
    for (const s of secrets) reduce(s, next);
    basis.push(next);
  };
  // Already public: counted as shown before anything else is chosen.
  for (const id of elsewhere) {
    const c = cells.get(id);
    if (!c || c.shown) continue;
    c.shown = true;
    const row = Float64Array.from(c.row);
    for (const b of basis) reduce(row, b);
    add(row);
  }

  const candidates = [...cells.values()].filter((c) => !c.shown).filter((c) => !small(c)).sort((a, b) => a.level - b.level || b.n - a.n || (a.key < b.key ? -1 : 1));
  for (const c of candidates) {
    const row = Float64Array.from(c.row);
    for (const b of basis) reduce(row, b);
    let pivot = -1;
    for (let i = 0; i < row.length; i++) if (Math.abs(row[i]) > EPS && (pivot < 0 || Math.abs(row[i]) > Math.abs(row[pivot]))) pivot = i;
    if (pivot >= 0) {
      const lead = row[pivot];
      for (let i = 0; i < row.length; i++) row[i] /= lead;
      if (secrets.some((s) => Math.abs(s[pivot]) > EPS && row.every((x, i) => Math.abs(s[i] - s[pivot] * x) < 1e-6))) continue;
    }
    c.shown = true;
    if (!familiesOf.get(c)!.every(familyOk)) {
      c.shown = false;
      continue;
    }
    if (pivot < 0) continue;
    for (const b of basis) reduce(b.row, { pivot, row });
    for (const s of secrets) reduce(s, { pivot, row });
    basis.push({ pivot, row });
  }
  return (outcome, channel, lang) => {
    const c = cells.get(`${outcome}|${channel}|${lang}`);
    return c ? (c.shown ? c.n : null) : 0;
  };
}
