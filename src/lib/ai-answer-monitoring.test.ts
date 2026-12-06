import { describe, expect, it } from "vitest";
import { summarizeChatAnswers } from "./ai-answer-monitoring";

type Observation = Parameters<typeof summarizeChatAnswers>[0][number];

function observation(overrides: Partial<Observation> = {}): Observation {
  return {
    source: "chatgpt",
    collection_method: "manual_chat_ui",
    observed_at: "2026-12-06T12:00:00Z",
    prompt_text: "Which guide should I use?",
    country: "GB",
    brand_mentioned: false,
    is_cited: false,
    cited_url: null,
    cited_urls: [],
    competitor_domain: null,
    ...overrides,
  };
}

describe("summarizeChatAnswers", () => {
  it("distinguishes no data from a recorded negative answer", () => {
    const empty = summarizeChatAnswers([]);
    expect(empty.providers[0].mentionRate).toBeNull();
    expect(empty.providers[0].citationRate).toBeNull();
    const actual = summarizeChatAnswers([observation()]);
    expect(actual.providers[0].mentionRate).toBe(0);
    expect(actual.providers[0].mentionKnown).toBe(1);
    expect(actual.providers[1].mentionRate).toBeNull();
  });

  it("excludes unknown flags and non-chat evidence from rates", () => {
    const result = summarizeChatAnswers([
      observation({ brand_mentioned: true, is_cited: true }),
      observation({ brand_mentioned: null, is_cited: null }),
      observation({ collection_method: "manual_search_ui" }),
      observation({ collection_method: "webmaster_export" }),
      observation({ observed_at: "invalid" }),
    ]);
    expect(result.providers[0].count).toBe(2);
    expect(result.providers[0].mentionKnown).toBe(1);
    expect(result.providers[0].mentionRate).toBe(1);
    expect(result.providers[0].citationRate).toBe(1);
  });

  it("separates weekly samples by provider and country", () => {
    const result = summarizeChatAnswers([
      observation(),
      observation({ source: "claude" }),
      observation({ country: "US" }),
      observation({ observed_at: "2026-12-07T00:00:00Z" }),
    ]);
    expect(result.history).toHaveLength(4);
    expect(result.history[0].week).toBe("2026-12-07");
    expect(result.history[0].provider).toBe("chatgpt");
    expect(result.history[1].week).toBe("2026-11-30");
  });

  it("deduplicates cited domains and retains recorded competitor domains", () => {
    const result = summarizeChatAnswers([
      observation({
        cited_url: "https://www.example.com/a",
        cited_urls: [
          "https://example.com/b",
          "https://example.org/c",
          "javascript:alert(1)",
          "not a URL",
        ],
        competitor_domain: "rival.example",
      }),
    ]);
    expect(result.providers[0].domains).toEqual([
      "example.com",
      "example.org",
    ]);
    expect(result.providers[0].competitors).toEqual(["rival.example"]);
  });
});
