import { describe, expect, test } from "bun:test";
import { countIndependentSources, type EchoLike, mainLabel, participantOf } from "./index.ts";

const echo = (groupId: string, participant: string): EchoLike => ({
  id: `${groupId}-${participant}`,
  groupId,
  participant,
  firstSeenAt: 0,
  heat: 0,
});

describe("participants (invariant 3, #658)", () => {
  test("the same outlet through tech_media, bluesky and google_news is one", () => {
    const keys = [
      participantOf(
        { groupId: "tech_media", url: "https://www.theverge.com/ai/123/story", title: "Story" },
        "domain",
      ),
      participantOf(
        {
          groupId: "bluesky",
          url: "https://bsky.app/profile/theverge.com/post/3abc",
          title: "Story",
        },
        "bluesky",
      ),
      participantOf(
        {
          groupId: "google_news",
          url: "https://news.google.com/rss/articles/CBMi",
          title: "Story - The Verge",
        },
        "outlet",
      ),
    ];
    expect(keys).toEqual(["theverge", "theverge", "theverge"]);
    expect(
      countIndependentSources(keys.map((k, i) => echo(["tm", "bs", "gn"][i] as string, k))),
    ).toBe(1);
  });

  test("Hacker News, Lobsters and DEV are three: each community is one", () => {
    const keys = [
      participantOf(
        { groupId: "hackernews", url: "https://example.com/post", title: "Post" },
        "community",
      ),
      participantOf(
        { groupId: "lobsters", url: "https://example.com/post", title: "Post" },
        "community",
      ),
      participantOf({ groupId: "devto", url: "https://dev.to/a/post", title: "Post" }, "community"),
    ];
    expect(keys).toEqual(["group:hackernews", "group:lobsters", "group:devto"]);
    expect(countIndependentSources(keys.map((k) => echo("g", k)))).toBe(3);
  });

  test("two OpenAI posts in official_blogs are one; Google's blogs are one Google", () => {
    const blog = (url: string) =>
      participantOf({ groupId: "official_blogs", url, title: "Post" }, "owner");
    expect(blog("https://openai.com/index/one")).toBe("openai");
    expect(blog("https://openai.com/index/two")).toBe("openai");
    expect(blog("https://deepmind.google/discover/blog/x")).toBe("google");
    expect(blog("https://blog.google/technology/ai/x")).toBe("google");
    expect(blog("https://github.blog/changelog/x")).toBe("github");
    expect(blog("https://aws.amazon.com/blogs/machine-learning/x")).toBe("amazon");
  });

  test("a Bluesky handle under bsky.social is the account; a custom domain its main label", () => {
    const sky = (handle: string) =>
      participantOf(
        { groupId: "bluesky", url: `https://bsky.app/profile/${handle}/post/1`, title: "x" },
        "bluesky",
      );
    expect(sky("karpathy.bsky.social")).toBe("karpathy");
    expect(sky("simonwillison.net")).toBe("simonwillison");
  });

  test("a hyphen or a leading 'The' does not keep an outlet apart from its domain", () => {
    expect(
      participantOf(
        { groupId: "tech_media", url: "https://the-decoder.com/x", title: "x" },
        "domain",
      ),
    ).toBe("thedecoder");
    expect(
      participantOf(
        { groupId: "google_news", url: "https://news.google.com/x", title: "x - The Decoder" },
        "outlet",
      ),
    ).toBe("thedecoder");
  });

  test("a key that cannot be read falls back to the group, never a new participant", () => {
    expect(
      participantOf(
        { groupId: "google_news", url: "https://news.google.com/x", title: "No outlet" },
        "outlet",
      ),
    ).toBe("group:google_news");
    expect(participantOf({ groupId: "g", url: "not a url", title: "x" })).toBe("group:g");
    // Hosts reserved for examples and tests name no publisher.
    expect(participantOf({ groupId: "g", url: "https://example.com/1", title: "x" })).toBe(
      "group:g",
    );
    expect(participantOf({ groupId: "g", url: "https://x.test/1", title: "x" })).toBe("group:g");
    expect(
      participantOf(
        { groupId: "bluesky", url: "https://bsky.app/profile/did:plc:abc/post/1", title: "x" },
        "bluesky",
      ),
    ).toBe("group:bluesky");
  });

  test("main labels: country second levels and brand domains", () => {
    expect(mainLabel("www.bbc.co.uk")).toBe("bbc");
    expect(mainLabel("news.ycombinator.com")).toBe("ycombinator");
    expect(mainLabel("research.google")).toBe("google");
    expect(mainLabel("example.de")).toBe("example");
    expect(mainLabel("localhost")).toBe("localhost");
  });

  test("an echo with no participant counts for its group, as before", () => {
    const plain = (groupId: string): EchoLike => ({
      id: groupId,
      groupId,
      firstSeenAt: 0,
      heat: 0,
    });
    expect(countIndependentSources([plain("a"), plain("a"), plain("b")])).toBe(2);
  });
});
