import type { AiVisibilityObservation } from "@/types/database";

const PROVIDERS = ["chatgpt", "claude", "gemini"] as const;
type Provider = (typeof PROVIDERS)[number];

type Observation = Pick<
  AiVisibilityObservation,
  | "source"
  | "collection_method"
  | "observed_at"
  | "prompt_text"
  | "country"
  | "brand_mentioned"
  | "is_cited"
  | "cited_url"
  | "cited_urls"
  | "competitor_domain"
>;

function rate(values: (boolean | null)[]): number | null {
  const known = values.filter((v) => v === true || v === false);
  return known.length
    ? known.filter((v) => v === true).length / known.length
    : null;
}

function domain(value: string): string | null {
  try {
    const url = new URL(value);
    if (!["http:", "https:"].includes(url.protocol)) return null;
    return url.hostname.toLowerCase().replace(/^www\./, "");
  } catch {
    return null;
  }
}

function weekStart(value: string): string | null {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return null;
  date.setUTCDate(date.getUTCDate() - ((date.getUTCDay() + 6) % 7));
  return date.toISOString().slice(0, 10);
}

function summarize(rows: Observation[]) {
  const mentions = rows.map((r) => r.brand_mentioned);
  const citations = rows.map((r) => r.is_cited);
  const domains = new Set<string>();
  const competitors = new Set<string>();
  for (const row of rows) {
    for (const url of [
      ...(row.cited_urls ?? []),
      ...(row.cited_url ? [row.cited_url] : []),
    ]) {
      const host = domain(url);
      if (host) domains.add(host);
    }
    if (row.competitor_domain?.trim()) {
      competitors.add(row.competitor_domain.trim());
    }
  }
  return {
    count: rows.length,
    prompts: new Set(rows.map((r) => r.prompt_text)).size,
    mentionKnown: mentions.filter((v) => v != null).length,
    citationKnown: citations.filter((v) => v != null).length,
    mentionRate: rate(mentions),
    citationRate: rate(citations),
    domains: [...domains].sort(),
    competitors: [...competitors].sort(),
    latest:
      rows
        .map((r) => r.observed_at)
        .sort()
        .at(-1) ?? null,
  };
}

/**
 * Summaries of recorded manual chat answers, not independent population
 * estimates. Search UI checks, webmaster exports and unknown methods are
 * excluded. The legacy Gemini source is retained as stored; no AI Overview
 * search result is promoted into a Gemini chat observation.
 */
export function summarizeChatAnswers(observations: Observation[]) {
  const rows = observations.filter(
    (o) =>
      o.collection_method === "manual_chat_ui" &&
      PROVIDERS.some((p) => p === o.source) &&
      weekStart(o.observed_at) !== null,
  );
  const providers = PROVIDERS.map((provider) => ({
    provider,
    ...summarize(rows.filter((r) => r.source === provider)),
  }));
  const weeks = new Map<string, Observation[]>();
  for (const row of rows) {
    const week = weekStart(row.observed_at)!;
    const key = JSON.stringify([week, row.source, row.country ?? null]);
    weeks.set(key, [...(weeks.get(key) ?? []), row]);
  }
  const history = [...weeks.entries()]
    .map(([key, sample]) => {
      const [week, provider, country] = JSON.parse(key) as [
        string,
        Provider,
        string | null,
      ];
      return { week, provider, country, ...summarize(sample) };
    })
    .sort((a, b) => b.week.localeCompare(a.week));
  return { providers, history };
}
