import { describe, expect, test } from "bun:test";
import {
  GroupLabelsSchema,
  LanguageSchema,
  SettingsSchema,
  SourceCategorySchema,
} from "@bd/contracts";
import { ADAPTERS } from "./adapters/index.ts";
import { LAUNCH_GROUPS, type ListedGroup } from "./launch-groups.ts";

/** 2026-11-23 00:30 UTC: `github` and `wikipedia` put a date in their URL. */
const NOW = Date.UTC(2026, 10, 23, 0, 30);

const LANGUAGES = LanguageSchema.options;
const memberCount = (group: ListedGroup) => group.members?.length ?? 1;
/** Every run of digits, ASCII or full-width. */
const numbersIn = (text: string) =>
  (text.normalize("NFKC").match(/\d+/g) ?? []).map((digits) => Number(digits));

describe("the facts the site shows", () => {
  test("there are 20 groups, each with its own id", () => {
    expect(LAUNCH_GROUPS).toHaveLength(20);
    expect(new Set(LAUNCH_GROUPS.map((g) => g.id)).size).toBe(20);
  });

  for (const group of LAUNCH_GROUPS) {
    describe(group.id, () => {
      test("has a category of SourceCategorySchema", () => {
        expect(SourceCategorySchema.safeParse(group.category).success).toBe(true);
      });

      test("has a description in every language, none blank", () => {
        expect(Object.keys(group.description).sort()).toEqual([...LANGUAGES].sort());
        for (const lang of LANGUAGES) expect(group.description[lang].trim()).not.toBe("");
      });

      test("every number in a description is its member count", () => {
        for (const lang of LANGUAGES) {
          for (const n of numbersIn(group.description[lang])) expect(n).toBe(memberCount(group));
        }
      });

      test("member names are not blank and are unique in the group", () => {
        const names = (group.members ?? []).map((m) => m.name);
        for (const name of names) expect(name.trim()).not.toBe("");
        expect(new Set(names.map((n) => n.trim())).size).toBe(names.length);
        if (group.members) expect(names.length).toBeGreaterThan(0);
      });
    });
  }

  test("google_news has no members: it is one search, itself", () => {
    const group = LAUNCH_GROUPS.find((g) => g.id === "google_news");
    expect(group).toBeDefined();
    expect(group?.members).toBeUndefined();
  });

  test("the number check reads ASCII and full-width digits", () => {
    expect(numbersIn("17 feeds, counted as one")).toEqual([17]);
    expect(numbersIn("１６ 媒体")).toEqual([16]);
    expect(numbersIn("cs.AI")).toEqual([]);
  });
});

describe("what is fetched", () => {
  test("every group's URLs are the committed ones", () => {
    const urls = Object.fromEntries(
      LAUNCH_GROUPS.map((group) => {
        const adapter = ADAPTERS[group.id];
        if (!adapter) throw new Error(`no adapter for ${group.id}`);
        return [group.id, adapter.urls(group, NOW)];
      }),
    );
    expect(Object.keys(urls)).toHaveLength(20);
    expect(urls).toMatchSnapshot();
  });
});

describe("radar's labels (ADR 0038)", () => {
  const roles = SettingsSchema.parse({}).groupRoles;

  for (const group of LAUNCH_GROUPS) {
    describe(group.id, () => {
      test("has a tier, a kind and a role of GroupLabelsSchema", () => {
        expect(GroupLabelsSchema.parse(group.radar)).toEqual(group.radar);
      });

      test("a first-hand group is source tier; a relaying one is not", () => {
        expect(group.radar.tier === "source").toBe(group.tier === "first_hand");
      });

      test("is a hub exactly when its date is not a publication date (#655)", () => {
        expect(group.radar.kind === "hub").toBe(group.datedByPublication === false);
      });

      test("its role is the groupRoles default, editorial when that names none", () => {
        expect(group.radar.role).toBe(roles[group.id] ?? "editorial");
      });
    });
  }

  test("only Google News is mainstream: lead time L2 counts general outlets", () => {
    expect(LAUNCH_GROUPS.filter((g) => g.radar.tier === "mainstream").map((g) => g.id)).toEqual([
      "google_news",
    ]);
  });

  test("the table in ADR 0038", () => {
    expect(
      Object.fromEntries(
        LAUNCH_GROUPS.map((g) => [g.id, `${g.radar.tier} ${g.radar.kind} ${g.radar.role}`]),
      ),
    ).toEqual({
      official_blogs: "source official editorial",
      github: "source hub editorial",
      hackernews: "source community editorial",
      huggingface: "source hub editorial",
      hf_spaces: "source hub editorial",
      openrouter: "source hub editorial",
      arxiv: "source official editorial",
      daily_papers: "source community editorial",
      producthunt: "source community editorial",
      gh_releases: "source official editorial",
      federal_register: "source official editorial",
      bluesky: "source social editorial",
      tech_media: "diffusion media editorial",
      devto: "diffusion community editorial",
      lobsters: "diffusion community editorial",
      stackexchange: "diffusion community signal",
      mastodon: "diffusion social signal",
      wikipedia: "diffusion community signal",
      app_store: "diffusion hub signal",
      google_news: "mainstream media relay",
    });
  });
});
