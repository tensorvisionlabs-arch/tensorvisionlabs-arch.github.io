// Money math for TEKS 3.4C. JavaScript port of visuallearning/math/core/money.py.
// Amounts are whole cents. A "collection" is an object {cents: count}, e.g. {500: 1, 25: 2}.

export const DENOMS = {
  2000: ["$20 bill", "$20 bills"],
  1000: ["$10 bill", "$10 bills"],
  500: ["$5 bill", "$5 bills"],
  100: ["$1 bill", "$1 bills"],
  25: ["quarter", "quarters"],
  10: ["dime", "dimes"],
  5: ["nickel", "nickels"],
  1: ["penny", "pennies"],
};
export const BILLS = [2000, 1000, 500, 100];
export const COINS = [25, 10, 5, 1];

const NAME_TO_CENTS = {};
for (const [c, [s, p]] of Object.entries(DENOMS)) {
  NAME_TO_CENTS[s] = +c;
  NAME_TO_CENTS[p] = +c;
}
export { NAME_TO_CENTS };

const escRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const NAME_RE = Object.keys(NAME_TO_CENTS).sort((a, b) => b.length - a.length).map(escRe).join("|");

/** Sorted [[cents, count], ...], biggest first, zero counts dropped. */
export const pairs = (counts) =>
  Object.entries(counts || {}).map(([c, k]) => [+c, +k]).filter(([, k]) => k).sort((a, b) => b[0] - a[0]);

export const denomName = (cents, count = 1) => DENOMS[cents][count === 1 ? 0 : 1];

/** '1 $5 bill, 2 quarters, 3 pennies' -> {500: 1, 25: 2, 1: 3} */
export function parseCollection(text) {
  const counts = {};
  const re = new RegExp(`(\\d+)\\s+(${NAME_RE})(?![A-Za-z0-9_])`, "gi");
  for (const m of String(text).matchAll(re)) {
    const c = NAME_TO_CENTS[m[2].toLowerCase()];
    counts[c] = (counts[c] || 0) + parseInt(m[1], 10);
  }
  return counts;
}

export const totalCents = (counts) => pairs(counts).reduce((s, [c, k]) => s + c * k, 0);

export const fmtMoney = (cents) => `$${Math.floor(cents / 100)}.${String(cents % 100).padStart(2, "0")}`;

export function describeCounts(counts) {
  const parts = pairs(counts).map(([c, k]) => `${k} ${denomName(c, k)}`);
  return parts.length ? parts.join(", ") : "nothing";
}

/**
 * Parse a typed amount. Returns [cents, how]: how is 'dollars' ($ or decimal point), 'cents' (¢ / cents),
 * 'bare' (plain whole number) or 'none' (cents is null).
 */
export function parseMoney(text) {
  let t = String(text).trim().toLowerCase().replace(/,/g, "").replace(/ /g, "");
  t = t.replace(/^(i think|it's|its|is it|the answer is)/, "");
  t = t.replace(/[?!.]+$/, "");
  let m = /^(\d+)(?:¢|c|cents?)$/.exec(t);
  if (m) return [parseInt(m[1], 10), "cents"];
  m = /^\$?(\d*)\.(\d{1,2})$/.exec(t);
  if (m) return [parseInt(m[1] || "0", 10) * 100 + parseInt(m[2].padEnd(2, "0"), 10), "dollars"];
  m = /^\$(\d+)$/.exec(t);
  if (m) return [parseInt(m[1], 10) * 100, "dollars"];
  m = /^\$?(\d+)dollars?$/.exec(t);
  if (m) return [parseInt(m[1], 10) * 100, "dollars"];
  m = /^(\d+)$/.exec(t);
  if (m) return [parseInt(m[1], 10), "bare"];
  return [null, "none"];
}

/** Greedy fewest bills and coins (exact for US denominations, with or without quarters). */
export function fewestBreakdown(cents, allowed) {
  const out = {};
  for (const d of [...allowed].sort((a, b) => b - a)) {
    const k = Math.floor(cents / d);
    cents -= k * d;
    if (k) out[d] = k;
  }
  if (cents) throw new Error("amount cannot be made with the allowed bills and coins");
  return out;
}

export const sameCounts = (a, b) => JSON.stringify(pairs(a)) === JSON.stringify(pairs(b));
