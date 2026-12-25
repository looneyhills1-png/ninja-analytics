export interface CommercialGroup {
  currency: string;
  rows: number;
  clicks: number;
  spend: number;
  promotedUnits: number;
  haloUnits: number;
  noPromotedUnitsSpend: number;
  accountCount: number;
  terms: CommercialTerm[];
}

export interface CommercialTerm {
  term: string;
  clicks: number;
  spend: number;
  promotedUnits: number;
  haloUnits: number;
}

export interface CommercialReport {
  rowCount: number;
  groups: CommercialGroup[];
  periods: string[];
}

const MAX_CHARS = 5_000_000;
const REQUIRED = [
  "Budget currency",
  "Date range",
  "Advertiser account ID",
  "Campaign ID",
  "Ad group ID",
  "Target ID",
  "Search term",
  "Matched target",
  "Clicks",
  "Total cost",
  "Units sold (promoted)",
  "Units sold (halo)",
] as const;

// Parse the CSV export as data only. Quoted fields may contain commas, quotes or newlines.
function parseCsv(source: string): string[][] {
  if (source.length > MAX_CHARS)
    throw new Error("Report exceeds the 5 MB limit.");
  const rows: string[][] = [];
  let row: string[] = [],
    value = "",
    quoted = false,
    closed = false;
  const pushField = () => {
    row.push(value);
    value = "";
    closed = false;
  };
  const pushRow = () => {
    pushField();
    if (row.some((field) => field !== "")) rows.push(row);
    row = [];
    if (rows.length > 50_001)
      throw new Error("Report exceeds the 50,000 row limit.");
  };
  const input = source.replace(/^\uFEFF/, "");
  for (let i = 0; i < input.length; i++) {
    const c = input[i];
    if (quoted) {
      if (c === '"') {
        if (input[i + 1] === '"') {
          value += '"';
          i++;
        } else {
          quoted = false;
          closed = true;
        }
      } else value += c;
    } else if (c === ",") pushField();
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && input[i + 1] === "\n") i++;
      pushRow();
    } else if (closed)
      throw new Error("Malformed CSV: text after closing quote.");
    else if (c === '"') {
      if (value !== "") throw new Error("Malformed CSV quote.");
      quoted = true;
    } else value += c;
  }
  if (quoted) throw new Error("Malformed CSV: unclosed quote.");
  if (row.length || value || closed) pushRow();
  return rows;
}

function numeric(value: string, label: string, integer: boolean): number {
  if (!/^\d+(?:\.\d{1,6})?$/.test(value))
    throw new Error(
      "Missing or unsupported " + label + "; no totals were calculated.",
    );
  const n = Number(value);
  if (!Number.isFinite(n) || n > 1e12 || (integer && !Number.isSafeInteger(n)))
    throw new Error("Invalid " + label + ".");
  return n;
}

interface Accumulator {
  currency: string;
  rows: number;
  clicks: number;
  spendMicros: number;
  promotedUnits: number;
  haloUnits: number;
  accounts: Set<string>;
  terms: Map<
    string,
    {
      clicks: number;
      spendMicros: number;
      promotedUnits: number;
      haloUnits: number;
    }
  >;
}

/**
 * One Amazon Ads Search Terms export at a time. Never merge separate snapshots:
 * the same account/campaign/ad group/target/term identity might overlap in time.
 * Promoted units are attributed, not actual KDP royalties. Halo kept separate.
 */
export function analyseSearchTermExport(source: string): CommercialReport {
  const [header = [], ...data] = parseCsv(source);
  if (!data.length) throw new Error("The report has no data rows.");
  if (
    new Set(header).size !== header.length ||
    REQUIRED.some((h) => !header.includes(h))
  )
    throw new Error(
      "Use an Amazon Ads Search Terms CSV with promoted and halo unit columns.",
    );
  const find = Object.fromEntries(
    REQUIRED.map((name) => [name, header.indexOf(name)]),
  );
  const seen = new Set<string>(),
    periods = new Set<string>();
  const groups = new Map<string, Accumulator>();
  for (const row of data) {
    if (row.length !== header.length) throw new Error("Incomplete CSV row.");
    const get = (key: (typeof REQUIRED)[number]) => row[find[key]].trim();
    const currency = get("Budget currency");
    if (!/^[A-Z]{3}$/.test(currency))
      throw new Error("Missing or invalid currency.");
    const period = get("Date range");
    const account = get("Advertiser account ID");
    const identity = REQUIRED.slice(2, 8).map(get);
    if (!period || identity.slice(0, 4).some((x) => !x))
      throw new Error("Missing report period or identity.");
    const key = JSON.stringify([currency, ...identity]);
    if (seen.has(key))
      throw new Error(
        "Duplicate or overlapping report rows. Select one non-overlapping export.",
      );
    seen.add(key);
    periods.add(period);
    const clicks = numeric(get("Clicks"), "clicks", true);
    const spendMicros = Math.round(
      numeric(get("Total cost"), "spend", false) * 1e6,
    );
    const promotedUnits = numeric(
      get("Units sold (promoted)"),
      "promoted units",
      true,
    );
    const haloUnits = numeric(get("Units sold (halo)"), "halo units", true);
    let group = groups.get(currency);
    if (!group) {
      group = {
        currency,
        rows: 0,
        clicks: 0,
        spendMicros: 0,
        promotedUnits: 0,
        haloUnits: 0,
        accounts: new Set(),
        terms: new Map(),
      };
      groups.set(currency, group);
    }
    group.rows++;
    group.accounts.add(account);
    group.clicks += clicks;
    group.spendMicros += spendMicros;
    group.promotedUnits += promotedUnits;
    group.haloUnits += haloUnits;
    const term = get("Search term");
    const t = group.terms.get(term) ?? {
      clicks: 0,
      spendMicros: 0,
      promotedUnits: 0,
      haloUnits: 0,
    };
    t.clicks += clicks;
    t.spendMicros += spendMicros;
    t.promotedUnits += promotedUnits;
    t.haloUnits += haloUnits;
    group.terms.set(term, t);
    if (
      !Number.isSafeInteger(group.spendMicros) ||
      !Number.isSafeInteger(group.clicks) ||
      !Number.isSafeInteger(group.promotedUnits) ||
      !Number.isSafeInteger(group.haloUnits)
    )
      throw new Error("Report totals exceed safe numeric precision.");
  }
  return {
    rowCount: data.length,
    periods: [...periods].sort(),
    groups: [...groups.values()]
      .map((g) => {
        const terms = [...g.terms.entries()]
          .map(([term, t]) => ({
            term,
            clicks: t.clicks,
            spend: t.spendMicros / 1e6,
            promotedUnits: t.promotedUnits,
            haloUnits: t.haloUnits,
          }))
          .sort((a, b) => b.spend - a.spend);
        return {
          currency: g.currency,
          rows: g.rows,
          clicks: g.clicks,
          spend: g.spendMicros / 1e6,
          promotedUnits: g.promotedUnits,
          haloUnits: g.haloUnits,
          noPromotedUnitsSpend:
            terms
              .filter((t) => t.promotedUnits === 0)
              .reduce((sum, t) => sum + Math.round(t.spend * 1e6), 0) / 1e6,
          accountCount: g.accounts.size,
          terms,
        };
      })
      .sort((a, b) => a.currency.localeCompare(b.currency)),
  };
}

export function estimateContribution(
  group: CommercialGroup,
  royalty: number | null,
): number | null {
  if (
    royalty === null ||
    !Number.isFinite(royalty) ||
    royalty < 0 ||
    royalty > 1e6
  )
    return null;
  return Math.round((group.promotedUnits * royalty - group.spend) * 100) / 100;
}
