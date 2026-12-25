import { readFileSync } from "node:fs";
import {
  analyseSearchTermExport,
  estimateContribution,
} from "../src/lib/commercial-report.js";

const [filename, currency, royaltyString] = process.argv.slice(2);
if (!filename) {
  console.error(
    "Usage: npm run commercial:report -- <search-terms.csv> [currency assumed-royalty]",
  );
  process.exit(2);
}
try {
  const report = analyseSearchTermExport(readFileSync(filename, "utf8"));
  const royalty = royaltyString === undefined ? null : Number(royaltyString);
  if (
    (currency && !/^[A-Z]{3}$/.test(currency)) ||
    (royaltyString !== undefined &&
      (!/^\d+(?:\.\d{1,4})?$/.test(royaltyString) || !Number.isFinite(royalty)))
  ) {
    throw new Error("Invalid royalty assumption.");
  }
  const groups = report.groups.map(({ terms: _terms, ...group }) => ({
    ...group,
    estimatedContribution:
      group.currency === currency
        ? estimateContribution({ ...group, terms: [] }, royalty)
        : null,
  }));
  console.log(
    JSON.stringify(
      {
        source: "one Amazon Ads search-term export",
        reportRows: report.rowCount,
        distinctPeriodLabels: report.periods.length,
        groups,
        caveat:
          "Attributed units and assumed royalty only; not verified KDP earnings.",
      },
      null,
      2,
    ),
  );
} catch (e) {
  console.error(e instanceof Error ? e.message : "Report failed.");
  process.exit(1);
}
