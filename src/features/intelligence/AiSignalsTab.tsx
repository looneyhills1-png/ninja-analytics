import { useMemo } from "react";
import { summarizeChatAnswers } from "@/lib/ai-answer-monitoring";
import { usePrivacyMode } from "@/lib/privacy";
import { ExternalLink, RefreshCw } from "lucide-react";
import { relativeTime } from "@/lib/dates";
import { formatNumber } from "@/lib/format";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Link } from "react-router-dom";
import {
  useAiReferrals,
  useCollectorStates,
  useLatestReadiness,
  useNeuronAnalyses,
  useRunIntel,
} from "./intel-api";
import { ProvenanceBadge } from "./Provenance";
import type { AiVisibilityObservation } from "@/types/database";

/** Verified and measured signals, kept visibly apart from sampled spot checks. */
export function AiSignalsTab({
  siteId,
  observations,
}: {
  siteId: string;
  observations: AiVisibilityObservation[];
}) {
  const privacy = usePrivacyMode();
  const chat = useMemo(
    () => summarizeChatAnswers(observations),
    [observations],
  );
  const referrals = useAiReferrals(siteId, 28);
  const collectors = useCollectorStates();
  const neuron = useNeuronAnalyses(siteId);
  const readiness = useLatestReadiness(siteId);
  const sync = useRunIntel("ai-referrals-sync");
  const ga4State = (collectors.data ?? []).find(
    (c) => c.provider === "ga4-ai-referrals",
  );

  const sampled = useMemo(() => {
    const byMethod = new Map<string, number>();
    let mentioned = 0;
    for (const o of observations) {
      byMethod.set(
        o.collection_method,
        (byMethod.get(o.collection_method) ?? 0) + 1,
      );
      if (o.brand_mentioned) mentioned += 1;
    }
    return {
      total: observations.length,
      mentioned,
      byMethod: [...byMethod.entries()],
    };
  }, [observations]);

  return (
    <div className="space-y-6">
      <section className="space-y-3">
        <h2 className="text-sm font-semibold">
          Platform reports (first-party)
        </h2>
        <div className="grid gap-3 md:grid-cols-2">
          <Card className="space-y-2 p-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-medium">
                Google AI Overviews and AI Mode
              </h3>
              <ProvenanceBadge kind="unsupported" />
            </div>
            <p className="text-sm text-muted-foreground">
              Search Console has a Search Generative AI performance report
              (impressions, pages, countries, devices; AI Overviews and AI Mode
              combined). As far as can be established it is not exposed through
              the Search Console API, so nothing is imported automatically.
            </p>
            <a
              className="inline-flex items-center gap-1 text-sm text-primary underline-offset-2 hover:underline"
              href="https://search.google.com/search-console"
              target="_blank"
              rel="noreferrer"
            >
              Open Search Console{" "}
              <ExternalLink className="h-3 w-3" aria-hidden />
            </a>
          </Card>
          <Card className="space-y-2 p-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-medium">
                Bing AI Performance (Copilot citations)
              </h3>
              <ProvenanceBadge kind="manual" />
            </div>
            <p className="text-sm text-muted-foreground">
              Bing Webmaster Tools shows citations in its portal, but Microsoft
              has published no API for it. Record a snapshot by hand from the
              portal; see the Coverage tab. Nothing here is collected
              automatically.
            </p>
            <a
              className="inline-flex items-center gap-1 text-sm text-primary underline-offset-2 hover:underline"
              href="https://www.bing.com/webmasters"
              target="_blank"
              rel="noreferrer"
            >
              Open Bing Webmaster Tools{" "}
              <ExternalLink className="h-3 w-3" aria-hidden />
            </a>
          </Card>
        </div>
      </section>

      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <h2 className="text-sm font-semibold">
              AI assistant referral traffic, last 28 days
            </h2>
            <ProvenanceBadge kind="measured" />
          </div>
          <Button
            help="Pulls AI referral sessions from Google Analytics (read-only) and saves them here."
            effect="data"
            variant="secondary"
            size="sm"
            disabled={sync.isPending}
            onClick={() => sync.mutate({})}
          >
            <RefreshCw
              className={sync.isPending ? "h-4 w-4 animate-spin" : "h-4 w-4"}
              aria-hidden
            />
            Refresh from GA4
          </Button>
        </div>
        <p className="text-xs text-muted-foreground">
          Real visits recorded by GA4 whose source is an AI assistant (ChatGPT,
          Perplexity, Gemini, Copilot, Claude and similar). These are sessions,
          not impressions or citations, and assistants that send no referrer are
          not counted.
        </p>
        {typeof sync.data?.failed === "string" && (
          <p role="alert" className="text-sm text-critical">
            GA4 collection failed ({String(sync.data.failed)}). If Google access
            has expired, re-authorise Google; existing data below is unchanged.
          </p>
        )}
        {ga4State?.last_error_code && (
          <p className="text-xs text-warning">
            Last collection attempt{" "}
            {ga4State.last_attempt_at
              ? relativeTime(ga4State.last_attempt_at)
              : ""}{" "}
            failed ({ga4State.last_error_code}).
            {ga4State.last_success_at
              ? ` Last success ${relativeTime(ga4State.last_success_at)}.`
              : " It has never succeeded."}
          </p>
        )}
        {referrals.isLoading ? (
          <Skeleton className="h-24" />
        ) : (referrals.data?.totals ?? []).length === 0 ? (
          <Card className="p-4 text-sm text-muted-foreground">
            No AI-referral sessions recorded for this site in the period. That
            is either genuinely zero or not yet collected.
            {ga4State?.last_success_at
              ? ` Last successful collection ${relativeTime(ga4State.last_success_at)}.`
              : " Collection has not completed successfully yet."}
          </Card>
        ) : (
          <Card className="overflow-x-auto p-0">
            <table className="w-full text-sm">
              <thead className="text-left text-xs text-muted-foreground">
                <tr>
                  <th className="px-4 py-2 font-medium">Assistant</th>
                  <th className="px-4 py-2 text-right font-medium">Sessions</th>
                  <th className="px-4 py-2 text-right font-medium">Users</th>
                  <th className="px-4 py-2 text-right font-medium">
                    Page views
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {referrals.data!.totals.map((t) => (
                  <tr key={t.provider}>
                    <td className="px-4 py-2">{t.provider}</td>
                    <td className="px-4 py-2 text-right">
                      {formatNumber(t.sessions)}
                    </td>
                    <td className="px-4 py-2 text-right">
                      {formatNumber(t.users)}
                    </td>
                    <td className="px-4 py-2 text-right">
                      {formatNumber(t.pageViews)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
        )}
      </section>

      <section className="space-y-3">
        <div className="flex items-center gap-2">
          <h2 className="text-sm font-semibold">
            AI crawler access and indexing readiness
          </h2>
          <ProvenanceBadge kind="verified" />
        </div>
        <Card className="space-y-1 p-4 text-sm">
          {readiness.isLoading ? (
            <Skeleton className="h-10" />
          ) : !readiness.data?.run ? (
            <p className="text-muted-foreground">
              No audit has run for this site yet.{" "}
              <Link className="text-primary hover:underline" to="/ai-readiness">
                Run one on the AI Readiness page.
              </Link>
            </p>
          ) : (
            (() => {
              const f = readiness.data.findings;
              const crawlers = f.filter((x) =>
                x.check_key.startsWith("crawler_"),
              );
              const search = crawlers.filter(
                (x) => (x.evidence as { role?: string })?.role === "search",
              );
              const blockedSearch = search.filter(
                (x) => x.severity === "error",
              );
              const issues = f.filter(
                (x) =>
                  !x.check_key.startsWith("crawler_") &&
                  (x.severity === "error" || x.severity === "warning"),
              );
              return (
                <>
                  <p>
                    {search.length - blockedSearch.length} of {search.length}{" "}
                    search and answer crawlers can reach the site
                    {blockedSearch.length > 0 && (
                      <span className="text-critical">
                        {" "}
                        (blocked:{" "}
                        {blockedSearch
                          .map((x) =>
                            String(
                              (x.evidence as { crawler?: string })?.crawler,
                            ),
                          )
                          .join(", ")}
                        )
                      </span>
                    )}
                    . {issues.length} indexing or technical issue(s) at warning
                    or error level in the sampled pages.
                  </p>
                  <p className="text-xs text-muted-foreground">
                    Audited {relativeTime(readiness.data.run.started_at)} ·{" "}
                    {readiness.data.run.pages_checked} pages · bounded checks of
                    your own site, not a measure of citations.{" "}
                    <Link
                      className="text-primary hover:underline"
                      to="/ai-readiness"
                    >
                      Details
                    </Link>
                  </p>
                </>
              );
            })()
          )}
        </Card>
      </section>

      <section className="space-y-3">
        <div className="flex items-center gap-2">
          <h2 className="text-sm font-semibold">
            NEURONwriter content analyses
          </h2>
          <ProvenanceBadge kind="verified" />
        </div>
        <Card className="space-y-1 p-4 text-sm">
          {neuron.isLoading ? (
            <Skeleton className="h-10" />
          ) : (neuron.data ?? []).length === 0 ? (
            <p className="text-muted-foreground">
              No existing NEURONwriter analyses are stored for this site.
              NEURONwriter documents no AI Visibility API, so none of its AI
              Visibility data is imported.
            </p>
          ) : (
            <>
              <p>
                {neuron.data!.length} existing analyses with{" "}
                {formatNumber(
                  neuron.data!.reduce(
                    (n, a) => n + ((a.questions as unknown[])?.length ?? 0),
                    0,
                  ),
                )}{" "}
                suggested questions, fetched read-only. These are content
                research inputs, not AI citations or rankings.
              </p>
              <p className="text-xs text-muted-foreground">
                Last fetched {relativeTime(neuron.data![0].fetched_at)} ·{" "}
                <Link className="text-primary hover:underline" to="/content">
                  Content Intelligence
                </Link>{" "}
                ·{" "}
                <Link
                  className="text-primary hover:underline"
                  to="/opportunities"
                >
                  Validated opportunities
                </Link>
              </p>
            </>
          )}
        </Card>
      </section>

      <section className="space-y-3">
        <div className="flex items-center gap-2">
          <h2 className="text-sm font-semibold">AI answer monitoring</h2>
          <ProvenanceBadge kind="sampled" />
        </div>
        <p className="text-xs text-muted-foreground">
          Recorded manual chat answers only. Search-result checks, webmaster
          exports and unknown collection methods are excluded. These rates
          describe the loaded samples, not platform-wide visibility or verified
          organic recommendations. The legacy Gemini source is shown only for
          chat-UI checks; no AI Overview impressions are counted here.
        </p>
        <div className="grid gap-3 md:grid-cols-3">
          {chat.providers.map((p) => (
            <Card key={p.provider} className="space-y-2 p-4">
              <h3 className="text-sm font-semibold">
                {answerProviderLabel(p.provider)}
              </h3>
              <p className="text-xs text-muted-foreground">
                {formatNumber(p.count)} recorded answers ·{" "}
                {formatNumber(p.prompts)} distinct prompts
              </p>
              <dl className="space-y-1 text-sm">
                <div className="flex justify-between gap-2">
                  <dt>Recorded brand mentions</dt>
                  <dd className="tabular-nums">
                    {answerRateLabel(p.mentionRate, p.mentionKnown)}
                  </dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt>Recorded citation rate</dt>
                  <dd className="tabular-nums">
                    {answerRateLabel(p.citationRate, p.citationKnown)}
                  </dd>
                </div>
              </dl>
              <p className="text-xs text-muted-foreground">
                Last recorded:{" "}
                {p.latest
                  ? privacy.enabled
                    ? "Hidden"
                    : relativeTime(p.latest)
                  : "Never"}
              </p>
              <p className="break-words text-xs">
                Cited domains:{" "}
                {p.domains.length
                  ? p.domains
                      .map((d) => privacy.maskText(d, "ai-domain:" + d))
                      .join(", ")
                  : "None recorded"}
              </p>
              <p className="break-words text-xs">
                Competitor domains:{" "}
                {p.competitors.length
                  ? p.competitors
                      .map((d) => privacy.maskText(d, "ai-competitor:" + d))
                      .join(", ")
                  : "None recorded"}
              </p>
            </Card>
          ))}
        </div>
        <Card className="overflow-x-auto p-0">
          <div className="space-y-1 p-4">
            <h3 className="text-sm font-semibold">Weekly sample history</h3>
            <p className="text-xs text-muted-foreground">
              Grouped by UTC week, provider and recorded country. Changing
              prompt cohorts can change rates; do not interpret these as
              matched-sample trends. No automatic collector is configured by
              this view.
            </p>
          </div>
          {chat.history.length === 0 ? (
            <p className="px-4 pb-4 text-sm text-muted-foreground">
              Not measured: no qualifying chat answers loaded.
            </p>
          ) : (
            <table className="w-full text-sm">
              <thead className="text-left text-xs text-muted-foreground">
                <tr>
                  <th className="px-4 py-2 font-medium">Week of</th>
                  <th className="px-2 py-2 font-medium">Provider</th>
                  <th className="px-2 py-2 font-medium">Country</th>
                  <th className="px-2 py-2 text-right font-medium">Answers</th>
                  <th className="px-2 py-2 text-right font-medium">Prompts</th>
                  <th className="px-2 py-2 text-right font-medium">
                    Mentioned
                  </th>
                  <th className="px-2 py-2 text-right font-medium">Cited</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {chat.history.slice(0, 24).map((row) => (
                  <tr
                    key={JSON.stringify([row.week, row.provider, row.country])}
                  >
                    <td className="px-4 py-2">
                      {privacy.enabled ? "Hidden" : row.week}
                    </td>
                    <td className="px-2 py-2">
                      {answerProviderLabel(row.provider)}
                    </td>
                    <td className="px-2 py-2">{row.country ?? "Unknown"}</td>
                    <td className="px-2 py-2 text-right">{row.count}</td>
                    <td className="px-2 py-2 text-right">{row.prompts}</td>
                    <td className="px-2 py-2 text-right">
                      {answerRateLabel(row.mentionRate, row.mentionKnown)}
                    </td>
                    <td className="px-2 py-2 text-right">
                      {answerRateLabel(row.citationRate, row.citationKnown)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Card>
      </section>

      <section className="space-y-3">
        <div className="flex items-center gap-2">
          <h2 className="text-sm font-semibold">
            Sampled observations (ChatGPT, Perplexity and others)
          </h2>
          <ProvenanceBadge kind="sampled" />
        </div>
        <Card className="space-y-1 p-4 text-sm">
          <p>
            {sampled.total === 0
              ? "No spot checks recorded yet."
              : `${sampled.total} spot check(s) recorded; the brand was mentioned in ${sampled.mentioned}.`}
          </p>
          {sampled.byMethod.length > 0 && (
            <p className="text-xs text-muted-foreground">
              Collection methods:{" "}
              {sampled.byMethod.map(([m, n]) => `${m} (${n})`).join(", ")}
            </p>
          )}
          <p className="text-xs text-muted-foreground">
            These are individual queries someone asked and recorded. They say
            nothing about platform-wide impressions, ranking or share of voice.
            Record them from the Observations tab; there is no automated
            querying of any assistant.
          </p>
        </Card>
      </section>
    </div>
  );
}

function answerProviderLabel(provider: "chatgpt" | "claude" | "gemini") {
  return { chatgpt: "ChatGPT", claude: "Claude", gemini: "Gemini (chat UI)" }[
    provider
  ];
}

function answerRateLabel(rate: number | null, known: number): string {
  return rate == null
    ? "Not measured"
    : `${Math.round(rate * 100)}% (n=${known})`;
}
