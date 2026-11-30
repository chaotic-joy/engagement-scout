import type { SearchHit } from "./interpret";

export interface SearchProvider {
  readonly id: "tavily" | "brave";
  readonly name: string;
  search(query: string, apiKey: string, limit: number): Promise<SearchHit[]>;
}

const tavilyProvider: SearchProvider = {
  id: "tavily",
  name: "Tavily",
  async search(query, apiKey, limit) {
    const response = await fetch("https://api.tavily.com/search", {
      method: "POST",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        query,
        search_depth: "basic",
        topic: "general",
        max_results: limit,
        include_answer: false,
        include_raw_content: false,
      }),
    });
    if (!response.ok) throw new Error(await providerError("Tavily", response, apiKey));
    const body = (await response.json()) as { results?: Array<{ title?: string; url?: string; content?: string }> };
    return (body.results ?? [])
      .map((result) => ({
        title: result.title?.trim() ?? "",
        url: result.url?.trim() ?? "",
        snippet: result.content?.trim() ?? "",
      }))
      .filter((result) => result.title && result.url);
  },
};

const braveProvider: SearchProvider = {
  id: "brave",
  name: "Brave Search",
  async search(query, apiKey, limit) {
    const url = new URL("https://api.search.brave.com/res/v1/web/search");
    url.searchParams.set("q", query);
    url.searchParams.set("count", String(limit));
    url.searchParams.set("search_lang", "en");
    url.searchParams.set("country", "CA");
    const response = await fetch(url, {
      headers: {
        Accept: "application/json",
        "X-Subscription-Token": apiKey,
      },
    });
    if (!response.ok) throw new Error(await providerError("Brave Search", response, apiKey));
    const body = (await response.json()) as {
      web?: { results?: Array<{ title?: string; url?: string; description?: string }> };
    };
    return (body.web?.results ?? [])
      .map((result) => ({
        title: result.title?.trim() ?? "",
        url: result.url?.trim() ?? "",
        snippet: result.description?.trim() ?? "",
      }))
      .filter((result) => result.title && result.url);
  },
};

export function resolveSearchProvider(value: string | undefined): SearchProvider {
  return value?.trim().toLowerCase() === "brave" ? braveProvider : tavilyProvider;
}

export function searchKey(value: string | undefined): string | null {
  const key = value?.trim();
  return key ? key : null;
}

async function providerError(name: string, response: Response, secret: string): Promise<string> {
  const body = (await response.text()).replaceAll(secret, "[redacted]").slice(0, 180);
  return body ? `${name} returned ${response.status}: ${body}` : `${name} returned ${response.status}`;
}
