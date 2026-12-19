import { describe, expect, test } from "bun:test";
import { EDITION_DAYS_MAX, SettingsSchema } from "@bd/contracts";
import fresh from "../sets/fresh/desk-settings.json" with { type: "json" };

describe("settings defaults (#16)", () => {
  test("the owner's defaults", () => {
    const d = SettingsSchema.parse({});
    expect(d.waveThreshold).toBe(3);
    expect(d.halfLifeHours).toBe(24);
    // Wave height (#28): these keep the scaffold's formula until the owner chooses.
    expect(d.heightScale).toBe(10);
    expect(d.sourceBonus).toBe(0.5);
    expect(d.maxEchoesPerGroup).toBe(0);
    // v2 (#676, owner 2026-12-15): group heat, per participant, calm after 4 days.
    expect(d.heatNormalisation).toBe("group");
    expect(d.heightPerParticipant).toBe(true);
    expect(d.roleWeights).toEqual({ editorial: 1, relay: 0.6, signal: 0.3 });
    expect(d.calmAfterDays).toBe(4);
    expect([d.momentumHours, d.risingNewParticipants]).toEqual([6, 2]);
    expect(d.heatReferencePercentile).toBe(90);
    expect(d.summariesPerRun).toBe(3);
    // The owner, 2026-11-28 (#303).
    expect(d.tideMinWaves).toBe(2);
    // The agent's proposal (#68), not reviewed.
    expect(d.apiRateLimit).toBe(60);
    // The agent's proposal (#81), not reviewed.
    expect(d.subscribeLimitPerHour).toBe(10);
    expect(d.subscribeMinFillSeconds).toBe(2);
    // ADR 0015's 7 days, a setting since the owner's decision of 2026-12-01.
    expect(d.editionDays).toBe(7);
    expect(d.timeZone).toBe("Asia/Tokyo");
    expect(d.mailSendTime).toBe("08:00");
    // ADR 0023 (#52): chosen from the eval; keys by name only.
    expect(d.assignProviders.map((p) => [p.name, p.model, p.apiKeyRef])).toEqual([
      ["workers-ai", "@cf/openai/gpt-oss-120b", undefined],
      ["groq", "openai/gpt-oss-120b", "GROQ_API_KEY"],
      ["deepseek", "deepseek-flash", "DEEPSEEK_API_KEY"],
    ]);
    expect(d.summarizeProviders.map((p) => [p.name, p.model, p.apiKeyRef])).toEqual([
      ["gemini", "gemini-flash-lite-latest", "GEMINI_API_KEY"],
      ["deepseek", "deepseek-flash", "DEEPSEEK_API_KEY"],
      ["groq", "openai/gpt-oss-120b", "GROQ_API_KEY"],
    ]);
  });

  test("the fresh set, a new install, holds exactly the defaults", () => {
    // contract.test.ts checks the file parses to itself, so this compares the file.
    expect(SettingsSchema.parse(fresh.current)).toEqual(SettingsSchema.parse({}));
  });

  test("editionDays is a whole number of days, from today alone to the maximum", () => {
    expect(EDITION_DAYS_MAX).toBe(30);
    for (const ok of [1, 7, EDITION_DAYS_MAX]) {
      expect(SettingsSchema.parse({ editionDays: ok }).editionDays).toBe(ok);
    }
    for (const bad of [0, -1, 1.5, EDITION_DAYS_MAX + 1, "7", null]) {
      expect(SettingsSchema.safeParse({ editionDays: bad }).success).toBe(false);
    }
  });

  test("the mail send time is HH:MM on a 24-hour clock", () => {
    for (const ok of ["00:00", "08:00", "23:59"]) {
      expect(SettingsSchema.safeParse({ mailSendTime: ok }).success).toBe(true);
    }
    for (const bad of ["8:00", "24:00", "08:60", "08:00:00", "8am"]) {
      expect(SettingsSchema.safeParse({ mailSendTime: bad }).success).toBe(false);
    }
  });

  test("the time zone has the shape of an IANA name and the runtime knows it", () => {
    for (const ok of ["Asia/Tokyo", "Europe/Paris", "America/Argentina/Buenos_Aires", "UTC"]) {
      expect(SettingsSchema.safeParse({ timeZone: ok }).success).toBe(true);
    }
    // Some runtimes accept these; refusing them everywhere keeps Bun and V8 alike.
    for (const bad of ["Mars/Olympus", "", "JST", "+09:00", "asia/tokyo", "Etc/GMT+9x"]) {
      expect(SettingsSchema.safeParse({ timeZone: bad }).success).toBe(false);
    }
  });
});

describe("news images (ADR 0031)", () => {
  test("off by default, no group off, 50 checks a run", () => {
    expect(SettingsSchema.parse({})).toMatchObject({
      newsImages: false,
      newsImagesOffGroups: [],
      newsImageChecksPerRun: 50,
    });
  });

  test("the check budget stays within 0 to 500", () => {
    expect(SettingsSchema.safeParse({ newsImageChecksPerRun: 0 }).success).toBe(true);
    expect(SettingsSchema.safeParse({ newsImageChecksPerRun: 501 }).success).toBe(false);
    expect(SettingsSchema.safeParse({ newsImageChecksPerRun: -1 }).success).toBe(false);
  });

  test("an off group is named by a non-empty id", () => {
    expect(SettingsSchema.safeParse({ newsImagesOffGroups: [""] }).success).toBe(false);
  });
});

describe("display settings (#322, ADR 0021 section 5)", () => {
  const NUMBERS = {
    trendRuns: { default: 8, min: 1, max: 168 },
    relatedWaves: { default: 3, min: 0, max: 20 },
    indexShown: { default: 10, min: 1, max: 100 },
    indexFillRows: { default: 30, min: 0, max: 100 },
    recentScans: { default: 48, min: 1, max: 500 },
    failingAfterMissed: { default: 3, min: 1, max: 100 },
  };
  const parsed = (settings: Record<string, unknown>): Record<string, unknown> =>
    SettingsSchema.parse(settings);
  const refused = (settings: Record<string, unknown>) =>
    !SettingsSchema.safeParse(settings).success;

  test("display settings: the defaults, as docs/settings.md states them", () => {
    expect(parsed({})).toMatchObject({
      siteName: "Breaker Delta",
      ...Object.fromEntries(Object.entries(NUMBERS).map(([key, n]) => [key, n.default])),
    });
  });

  for (const [key, { min, max }] of Object.entries(NUMBERS)) {
    test(`display settings: ${key} is a whole number from ${min} to ${max}`, () => {
      for (const ok of [min, max]) expect(parsed({ [key]: ok })[key]).toBe(ok);
      for (const bad of [min - 1, max + 1, min + 0.5, String(max), null]) {
        expect([bad, refused({ [key]: bad })]).toEqual([bad, true]);
      }
    });
  }

  test("display settings: siteName is 1 to 60 characters, trimmed, and not blank", () => {
    for (const ok of ["B", "n".repeat(60)]) expect(parsed({ siteName: ok }).siteName).toBe(ok);
    expect(parsed({ siteName: "  The Tide  " }).siteName).toBe("The Tide");
    // Below its minimum, above its maximum, blank.
    for (const bad of ["", "n".repeat(61), "   ", "\n\t", null, 7]) {
      expect([bad, refused({ siteName: bad })]).toEqual([bad, true]);
    }
  });
});

describe("sisterBeats and beatsDirectory (ADR 0026, section 11; issue 491)", () => {
  const beat = (origin: string, name = "The sea") => ({
    origin,
    name: [{ lang: "en", text: name }],
    line: [{ lang: "en", text: "Tides and ships." }],
  });

  test("empty by default, so a self-hosted instance shows neither", () => {
    const d = SettingsSchema.parse({});
    expect(d.sisterBeats).toEqual([]);
    expect(d.beatsDirectory).toBe("");
  });

  test("an origin over https, or http on this machine, each once, at most 8", () => {
    const ok = [beat("https://ai-tech.breakerdelta.com"), beat("http://localhost:8787")];
    expect(SettingsSchema.parse({ sisterBeats: ok }).sisterBeats as unknown).toEqual(ok);
    for (const bad of [
      [beat("http://sea.example.org")],
      [beat("javascript:alert(1)")],
      [beat("https://sea.example.org/")],
      [beat("https://sea.example.org/front")],
      [beat("https://sea.example.org?x=1")],
      [beat("https://user:pw@sea.example.org")],
      [beat("https://Sea.Example.org")],
      [{ ...beat("https://sea.example.org"), url: "https://sea.example.org" }],
      [beat("https://sea.example.org"), beat("https://sea.example.org", "Again")],
      Array.from({ length: 9 }, (_, i) => beat(`https://b${i}.example.org`)),
    ]) {
      expect(SettingsSchema.safeParse({ sisterBeats: bad }).success).toBe(false);
    }
  });

  test("a name of 40 characters at most and a line of 120, each language once", () => {
    const at = (name: string, line: string) => ({
      origin: "https://sea.example.org",
      name: [{ lang: "en", text: name }],
      line: [{ lang: "en", text: line }],
    });
    expect(
      SettingsSchema.safeParse({ sisterBeats: [at("n".repeat(40), "l".repeat(120))] }).success,
    ).toBe(true);
    for (const bad of [
      at("n".repeat(41), "line"),
      at("name", "l".repeat(121)),
      at(" ", "line"),
      { ...at("name", "line"), name: [] },
      {
        ...at("name", "line"),
        name: [
          { lang: "en", text: "a" },
          { lang: "en", text: "b" },
        ],
      },
      { ...at("name", "line"), name: [{ lang: "fr", text: "a" }] },
    ]) {
      expect(SettingsSchema.safeParse({ sisterBeats: [bad] }).success).toBe(false);
    }
  });

  test("the directory is empty or an https address", () => {
    for (const ok of ["", "https://breakerdelta.com", "https://breakerdelta.com/#beats"]) {
      expect(SettingsSchema.parse({ beatsDirectory: ok }).beatsDirectory).toBe(ok);
    }
    for (const bad of [
      "breakerdelta.com",
      "http://breakerdelta.com",
      "javascript:alert(1)",
      "https://user:pw@evil.example.org/",
    ]) {
      expect(SettingsSchema.safeParse({ beatsDirectory: bad }).success).toBe(false);
    }
  });
});

describe("docsUrl (issue 564)", () => {
  test("empty by default, so a self-hosted instance links to no docs site", () => {
    expect(SettingsSchema.parse({}).docsUrl).toBe("");
  });

  test("an https address, or http on this machine", () => {
    for (const ok of ["", "https://doc.breakerdelta.com", "http://localhost:8791"]) {
      expect(SettingsSchema.parse({ docsUrl: ok }).docsUrl).toBe(ok);
    }
    for (const bad of [
      "doc.breakerdelta.com",
      "http://doc.breakerdelta.com",
      "javascript:alert(1)",
      `https://doc.breakerdelta.com/${"x".repeat(200)}`,
    ]) {
      expect(SettingsSchema.safeParse({ docsUrl: bad }).success).toBe(false);
    }
  });
});

describe("socialX (owner, 2026-12-19)", () => {
  test("empty by default, so a self-hosted instance names no account", () => {
    expect(SettingsSchema.parse({}).socialX).toBe("");
  });

  test("an https address, or http on this machine", () => {
    for (const ok of ["", "https://x.com/daiyanze", "http://localhost:8787/x"]) {
      expect(SettingsSchema.parse({ socialX: ok }).socialX).toBe(ok);
    }
    for (const bad of [
      "daiyanze",
      "@daiyanze",
      "http://x.com/daiyanze",
      "javascript:alert(1)",
      `https://x.com/${"x".repeat(200)}`,
    ]) {
      expect(SettingsSchema.safeParse({ socialX: bad }).success).toBe(false);
    }
  });
});

describe("sourceRepository", () => {
  test("the project's own repository by default", () => {
    expect(SettingsSchema.parse({}).sourceRepository).toBe(
      "https://github.com/daiyanze/breakerdelta",
    );
  });

  test("an https address, http on this machine, or empty; nothing else", () => {
    for (const ok of ["", "https://github.com/someone/fork", "http://localhost:3000/repo"]) {
      expect(SettingsSchema.parse({ sourceRepository: ok }).sourceRepository).toBe(ok);
    }
    for (const bad of ["github.com/someone/fork", "http://github.com/x", "javascript:alert(1)"]) {
      expect(SettingsSchema.safeParse({ sourceRepository: bad }).success).toBe(false);
    }
  });
});

describe("umamiScriptUrl and plausibleScriptUrl", () => {
  test("empty by default: the hosted services' scripts", () => {
    const s = SettingsSchema.parse({});
    expect([s.umamiScriptUrl, s.plausibleScriptUrl]).toEqual(["", ""]);
  });

  test("an https address, or http on this machine; nothing else", () => {
    for (const ok of [
      "",
      "https://stats.example.org/script.js",
      "http://localhost:3000/script.js",
    ]) {
      expect(
        SettingsSchema.parse({ umamiScriptUrl: ok, plausibleScriptUrl: ok }).umamiScriptUrl,
      ).toBe(ok);
    }
    for (const bad of [
      "stats.example.org/script.js",
      "http://stats.example.org/script.js",
      "javascript:alert(1)",
      "https://user:pass@stats.example.org/script.js",
    ]) {
      expect(SettingsSchema.safeParse({ umamiScriptUrl: bad }).success).toBe(false);
      expect(SettingsSchema.safeParse({ plausibleScriptUrl: bad }).success).toBe(false);
    }
  });
});

describe("privacyEmail and correctionsEmail", () => {
  test("empty by default, so a self-hosted instance names no other operator's mailbox", () => {
    const s = SettingsSchema.parse({});
    expect([s.privacyEmail, s.correctionsEmail]).toEqual(["", ""]);
  });

  test("an email address, or empty; nothing else", () => {
    for (const ok of ["", "privacy@example.org"]) {
      expect(SettingsSchema.parse({ privacyEmail: ok, correctionsEmail: ok }).privacyEmail).toBe(
        ok,
      );
    }
    for (const bad of ["example.org", "mailto:a@example.org", "<a@example.org>"]) {
      expect(SettingsSchema.safeParse({ privacyEmail: bad }).success).toBe(false);
      expect(SettingsSchema.safeParse({ correctionsEmail: bad }).success).toBe(false);
    }
  });
});

describe("canonicalOrigin (issue 338)", () => {
  test("empty by default: cards use the request's origin", () => {
    expect(SettingsSchema.parse({}).canonicalOrigin).toBe("");
  });

  test("an http or https origin only, as the browser writes it", () => {
    for (const ok of ["", "https://ai-tech.breakerdelta.com", "http://localhost:8788"]) {
      expect(SettingsSchema.parse({ canonicalOrigin: ok }).canonicalOrigin).toBe(ok);
    }
    for (const bad of [
      "ai-tech.breakerdelta.com",
      "https://ai-tech.breakerdelta.com/",
      "https://ai-tech.breakerdelta.com/topic",
      "https://user:pw@ai-tech.breakerdelta.com",
      "https://ai-tech.breakerdelta.com?x=1",
      "https://ai-tech.breakerdelta.com#top",
      "https://AI-TECH.breakerdelta.com",
      "ftp://ai-tech.breakerdelta.com",
      "javascript:alert(1)",
      `https://${"a".repeat(200)}.com`,
    ]) {
      expect(SettingsSchema.safeParse({ canonicalOrigin: bad }).success).toBe(false);
    }
  });
});
