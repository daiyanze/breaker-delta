import { describe, expect, test } from "bun:test";
import {
  EventStateSchema,
  GroupKindSchema,
  GroupRoleSchema,
  GroupTierSchema,
  SettingsSchema,
} from "@bd/contracts";
import {
  DEFAULT_PARAMS,
  EventState,
  SourceKind,
  SourceRole,
  SourceTier,
} from "@breakerdelta/radar/contracts";
import { type RadarEcho, type RadarGroup, toObs, toParams, v2State } from "./radar.ts";

const SETTINGS = SettingsSchema.parse({});

describe("the site's enums are radar's (ADR 0038)", () => {
  test("tier, kind, role and the five states", () => {
    expect(GroupTierSchema.options).toEqual(SourceTier.options);
    expect(GroupKindSchema.options).toEqual(SourceKind.options);
    expect([...GroupRoleSchema.options].sort()).toEqual([...SourceRole.options].sort());
    expect(EventStateSchema.options).toEqual(EventState.options);
  });
});

describe("toParams (ADR 0038, section 3)", () => {
  test("the site's settings that mean the same thing; radar's defaults for the rest", () => {
    const p = toParams(SETTINGS);
    expect(p).toEqual({
      ...DEFAULT_PARAMS,
      waveParticipants: SETTINGS.waveThreshold,
      attentionThreshold: SETTINGS.attentionThreshold,
      attentionWeights: SETTINGS.attentionWeights,
      heatHalfLifeHours: SETTINGS.halfLifeHours,
      heatNormalisation: "source",
      heatReferencePercentile: SETTINGS.heatReferencePercentile,
      roleWeights: SETTINGS.roleWeights,
      momentumHours: SETTINGS.momentumHours,
      risingNewParticipants: SETTINGS.risingNewParticipants,
      staleHours: SETTINGS.staleHours,
    });
  });

  test("heatNormalisation none stays none", () => {
    expect(toParams({ ...SETTINGS, heatNormalisation: "none" }).heatNormalisation).toBe("none");
  });

  test("radarParams overrides last, mapped keys included", () => {
    const p = toParams({ ...SETTINGS, radarParams: { ebbHours: 72, waveParticipants: 5 } });
    expect(p.ebbHours).toBe(72);
    expect(p.waveParticipants).toBe(5);
  });

  test("an unknown key or a value out of range throws radar's error", () => {
    expect(() => toParams({ ...SETTINGS, radarParams: { notAKey: 1 } })).toThrow(/notAKey/);
    expect(() => toParams({ ...SETTINGS, radarParams: { ebbHeatRatio: 2 } })).toThrow();
  });
});

describe("toObs (ADR 0038, section 2)", () => {
  const group: RadarGroup = {
    labels: { tier: "diffusion", kind: "media", role: "editorial" },
    participant: "domain",
  };
  const echo: RadarEcho = {
    id: "e1",
    groupId: "tech_media",
    url: "https://www.press.example/a",
    title: "invented",
    excerpt: null,
    publishedAt: null,
    firstSeenAt: 1000,
    heat: 7,
    scope: null,
  };

  test("maps fields; the participant is participantOf's", () => {
    expect(toObs(echo, group)).toEqual({
      item: "e1",
      url: "https://www.press.example/a",
      title: "invented",
      text: "",
      source: "tech_media",
      tier: "diffusion",
      kind: "media",
      role: "editorial",
      // A host reserved for examples falls back to the group (#658).
      participant: "group:tech_media",
      outlinks: [],
      hits: 7,
      publishedAt: 1000,
      firstSeenAt: 1000,
    });
  });

  test("an off-scope echo is left out; groupRoles overrides the label's role", () => {
    expect(toObs({ ...echo, scope: "block" }, group)).toBeNull();
    expect(toObs(echo, group, "signal")?.role).toBe("signal");
  });
});

describe("v2State (ADR 0038, section 6)", () => {
  test("a wave is up; a past wave that ebbed or closed is flat; the rest echo", () => {
    expect(v2State("wave", 1)).toBe("up");
    expect(v2State("ebb", 1)).toBe("flat");
    expect(v2State("closed", 1)).toBe("flat");
    expect(v2State("ebb", null)).toBe("echo");
    expect(v2State("resonance", null)).toBe("echo");
    expect(v2State("echo", null)).toBe("echo");
  });
});
