import { useRef, useState } from "react";
import { Card } from "@/components/ui/card";
import { usePrivacyMode } from "@/lib/privacy";
import {
  analyseSearchTermExport,
  estimateContribution,
  type CommercialReport,
} from "@/lib/commercial-report";

export function CommercialEvidenceCard() {
  const [report, setReport] = useState<CommercialReport | null>(null);
  const [error, setError] = useState("");
  const [royalty, setRoyalty] = useState<Record<string, string>>({});
  const request = useRef(0);
  const privacy = usePrivacyMode();
  const number = (value: number) =>
    privacy.enabled ? "•••" : value.toLocaleString();
  const money = (value: number, currency: string) =>
    privacy.enabled
      ? "•••"
      : new Intl.NumberFormat(undefined, {
          style: "currency",
          currency,
        }).format(value);

  async function read(file: File | undefined) {
    const id = ++request.current;
    setReport(null);
    setError("");
    setRoyalty({});
    if (!file) return;
    try {
      if (file.size > 5_000_000)
        throw new Error("Please use a CSV smaller than 5 MB.");
      const next = analyseSearchTermExport(await file.text());
      if (id === request.current) setReport(next);
    } catch (e) {
      if (id === request.current)
        setError(e instanceof Error ? e.message : "Report could not be read.");
    }
  }

  return (
    <Card className="space-y-3 p-4">
      <div>
        <h2 className="text-sm font-semibold">
          Book advertising contribution — evidence
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Review one existing Amazon Ads Search Terms export privately. No
          uploads to a server, account changes, scheduling or AI calls.
        </p>
      </div>
      <label className="block text-sm font-medium">
        Search Terms CSV
        <input
          type="file"
          accept=".csv,text/csv"
          className="mt-1 block w-full text-sm"
          onChange={(e) => {
            void read(e.target.files?.[0]);
          }}
        />
      </label>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      {!report && !error && (
        <p className="text-sm text-muted-foreground">
          No report loaded. Advertising API and actual KDP royalties are not
          connected here.
        </p>
      )}
      {report && (
        <>
          <p className="text-sm text-muted-foreground">
            {number(report.rowCount)} rows, {number(report.periods.length)}{" "}
            reported date ranges. One export only. Promoted units are
            ad-attributed; halo units are excluded from the estimate. Do not use
            retail sales as author income.
          </p>
          {report.groups.map((g) => {
            const raw = royalty[g.currency] ?? "";
            const value = /^\d+(?:\.\d{1,4})?$/.test(raw) ? Number(raw) : null;
            const contribution = estimateContribution(g, value);
            return (
              <section
                key={g.currency}
                className="space-y-2 rounded-md border p-3"
              >
                <h3 className="text-sm font-semibold">
                  {g.currency} · {number(g.accountCount)} advertising account(s)
                </h3>
                <div className="grid grid-cols-2 gap-2 text-sm sm:grid-cols-4">
                  <div>
                    Spend{" "}
                    <strong className="block">
                      {money(g.spend, g.currency)}
                    </strong>
                  </div>
                  <div>
                    Clicks <strong className="block">{number(g.clicks)}</strong>
                  </div>
                  <div>
                    Promoted units{" "}
                    <strong className="block">{number(g.promotedUnits)}</strong>
                  </div>
                  <div>
                    Halo units{" "}
                    <strong className="block">{number(g.haloUnits)}</strong>
                  </div>
                </div>
                <p className="text-sm">
                  Spend on search terms with zero promoted units:{" "}
                  <strong>{money(g.noPromotedUnitsSpend, g.currency)}</strong>.
                  Review these; zero attributed units may reflect timing or
                  small samples.
                </p>
                <label className="block text-sm">
                  Assumed royalty per promoted unit ({g.currency}, optional)
                  {privacy.enabled ? (
                    <span className="block text-muted-foreground">
                      Hidden in privacy mode
                    </span>
                  ) : (
                    <input
                      type="text"
                      inputMode="decimal"
                      value={raw}
                      onChange={(e) =>
                        setRoyalty((old) => ({
                          ...old,
                          [g.currency]: e.target.value,
                        }))
                      }
                      placeholder="Enter verified estimate"
                      className="mt-1 block w-full max-w-xs rounded-md border bg-background p-2 text-sm"
                    />
                  )}
                </label>
                <p className="text-sm">
                  Estimated contribution:{" "}
                  <strong>
                    {contribution === null
                      ? "Unknown"
                      : money(contribution, g.currency)}
                  </strong>
                </p>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr>
                        <th scope="col">Highest spend terms</th>
                        <th scope="col">Spend</th>
                        <th scope="col">Promoted units</th>
                      </tr>
                    </thead>
                    <tbody>
                      {g.terms
                        .filter((t) => t.spend > 0)
                        .slice(0, 5)
                        .map((t) => (
                          <tr key={t.term}>
                            <td className="max-w-48 break-words py-1">
                              {privacy.enabled
                                ? "•••"
                                : t.term || "(not reported)"}
                            </td>
                            <td>{money(t.spend, g.currency)}</td>
                            <td>{number(t.promotedUnits)}</td>
                          </tr>
                        ))}
                    </tbody>
                  </table>
                </div>
                <p className="text-xs text-muted-foreground">
                  An estimate only, assuming each promoted unit earns that
                  royalty. Excludes halo, Kindle Unlimited, other fees and
                  actual KDP payment timing. Different currencies are never
                  added together.
                </p>
              </section>
            );
          })}
        </>
      )}
    </Card>
  );
}
