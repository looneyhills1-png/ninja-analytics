import { describe, expect, it } from "vitest";
import {
  analyseSearchTermExport,
  estimateContribution,
} from "./commercial-report";

const header =
  "Budget currency,Date range,Advertiser account ID,Campaign ID,Ad group ID,Target ID,Search term,Matched target,Clicks,Total cost,Units sold (promoted),Units sold (halo)";
const a =
  'GBP,"Nov 1, 2026 - Nov 2, 2026",1,2,3,4,"tinned, food",broad,4,0.80000,2,1';
const b = "USD,period,5,6,7,8,pantry,exact,3,1.10,0,2";
describe("commercial search-term evidence", () => {
  it("handles quoted CSV and keeps currencies and halo separate", () => {
    const r = analyseSearchTermExport(
      "\uFEFF" + header + "\r\n" + a + "\r\n" + b,
    );
    expect(r.rowCount).toBe(2);
    expect(
      r.groups.map((g) => [g.currency, g.spend, g.promotedUnits, g.haloUnits]),
    ).toEqual([
      ["GBP", 0.8, 2, 1],
      ["USD", 1.1, 0, 2],
    ]);
    expect(r.groups[0].terms[0].term).toBe("tinned, food");
    expect(estimateContribution(r.groups[0], 2.22)).toBe(3.64);
    expect(estimateContribution(r.groups[1], null)).toBeNull();
    expect(r.groups[1].noPromotedUnitsSpend).toBe(1.1);
  });
  it("rejects duplicate or overlapping identities", () => {
    expect(() => analyseSearchTermExport([header, a, a].join("\n"))).toThrow(
      /duplicate/i,
    );
    expect(() =>
      analyseSearchTermExport(
        [header, a, a.replace("Nov 2", "Nov 3")].join("\n"),
      ),
    ).toThrow(/duplicate/i);
  });
  it("rejects missing fields, malformed rows and unsupported values", () => {
    expect(() =>
      analyseSearchTermExport(header + "\n" + a.replace(",0.80000,", ",,")),
    ).toThrow(/spend/i);
    expect(() =>
      analyseSearchTermExport(header + "\n" + a.replace(",2,1", ",unknown,1")),
    ).toThrow(/promoted/i);
    expect(() =>
      analyseSearchTermExport(header + "\n" + a.slice(0, -2)),
    ).toThrow(/Incomplete/);
    expect(() => analyseSearchTermExport(header + "\n" + a + '"')).toThrow(
      /CSV/,
    );
  });
  it("groups spend for identical terms without labelling converted terms as zero-sale", () => {
    const r = analyseSearchTermExport(
      [header, a, a.replace(",3,4,", ",3,9,").replace(",2,1", ",0,0")].join(
        "\n",
      ),
    );
    expect(r.groups[0].spend).toBe(1.6);
    expect(r.groups[0].noPromotedUnitsSpend).toBe(0);
    expect(estimateContribution(r.groups[0], -1)).toBeNull();
  });
});
