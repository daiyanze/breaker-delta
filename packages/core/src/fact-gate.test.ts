import { describe, expect, test } from "bun:test";
import {
  LanguageSchema,
  type RiskFlag,
  RiskFlagSchema,
  SettingsSchema,
  UNVERIFIED_WORDING,
} from "@bd/contracts";
import {
  countFirstHandSources,
  EVENT_RISK_FLAGS,
  type EvidenceSource,
  isHighRisk,
  isUnverified,
  NAMED_RISK_FLAGS,
  unsupportedFacts,
  unverifiedWording,
} from "./index.ts";

const MIN = SettingsSchema.parse({}).factGateFirstHandSources;
const first = (groupId: string): EvidenceSource => ({ groupId, firstHand: true });
const relay = (groupId: string): EvidenceSource => ({ groupId, firstHand: false });

/** Every subset of the contract's flags. */
function allFlagSets(): RiskFlag[][] {
  const flags = RiskFlagSchema.options;
  const out: RiskFlag[][] = [];
  for (let mask = 0; mask < 1 << flags.length; mask++) {
    out.push(flags.filter((_, i) => mask & (1 << i)));
  }
  return out;
}

describe("fact gate (ADR 0006, #47)", () => {
  test("the default threshold is two first-hand sources", () => {
    expect(MIN).toBe(2);
  });

  test("high risk: someone named and one of the listed events", () => {
    expect(isHighRisk(["named_person", "lawsuit"])).toBe(true);
    expect(isHighRisk(["named_company", "accident_or_casualty"])).toBe(true);
    expect(isHighRisk(["named_person", "appointment_or_dismissal"])).toBe(true);
    expect(isHighRisk([])).toBe(false);
    expect(isHighRisk(["named_person", "named_company"])).toBe(false);
    expect(isHighRisk(["lawsuit", "accident_or_casualty"])).toBe(false);
  });

  test("every flag in the contract is either a name or an event", () => {
    const known = new Set([...NAMED_RISK_FLAGS, ...EVENT_RISK_FLAGS]);
    expect([...known].sort()).toEqual([...RiskFlagSchema.options].sort());
  });

  test("first-hand sources are counted per fetch group, relaying ones not at all", () => {
    expect(countFirstHandSources([])).toBe(0);
    // A bundle group's many echoes count once (invariant 3).
    expect(countFirstHandSources([first("blogs"), first("blogs"), first("blogs")])).toBe(1);
    expect(countFirstHandSources([first("blogs"), first("github"), relay("news")])).toBe(2);
    expect(countFirstHandSources([relay("news"), relay("reddit")])).toBe(0);
  });

  test("a high-risk summary with fewer than two first-hand sources is unverified", () => {
    const risky: RiskFlag[] = ["named_person", "appointment_or_dismissal"];
    expect(isUnverified(risky, [], MIN)).toBe(true);
    expect(isUnverified(risky, [first("blogs"), first("blogs")], MIN)).toBe(true);
    expect(isUnverified(risky, [first("blogs"), relay("news"), relay("reddit")], MIN)).toBe(true);
    expect(isUnverified(risky, [first("blogs"), first("github")], MIN)).toBe(false);
  });

  test("a summary that is not high-risk is never unverified", () => {
    expect(isUnverified(["named_company"], [], MIN)).toBe(false);
    expect(isUnverified(["lawsuit"], [relay("news")], MIN)).toBe(false);
  });

  test("the threshold comes from the setting", () => {
    const risky: RiskFlag[] = ["named_company", "lawsuit"];
    const two = [first("a"), first("b")];
    expect(isUnverified(risky, two, 2)).toBe(false);
    expect(isUnverified(risky, two, 3)).toBe(true);
    expect(isUnverified(risky, [first("a")], 1)).toBe(false);
  });

  test("property: unverified exactly when high-risk and short of first-hand sources", () => {
    const evidenceSets: EvidenceSource[][] = [
      [],
      [relay("x")],
      [first("a")],
      [first("a"), first("a"), relay("x")],
      [first("a"), first("b")],
      [first("a"), first("b"), first("c"), relay("x")],
    ];
    for (const flags of allFlagSets()) {
      for (const evidence of evidenceSets) {
        for (const min of [1, 2, 3, 10]) {
          const want = isHighRisk(flags) && countFirstHandSources(evidence) < min;
          expect(isUnverified(flags, evidence, min)).toBe(want);
          // Adding a first-hand source from a new group never makes it unverified.
          if (!isUnverified(flags, evidence, min)) {
            expect(isUnverified(flags, [...evidence, first("new")], min)).toBe(false);
          }
          // Adding a relaying source never changes the result.
          expect(isUnverified(flags, [...evidence, relay("new")], min)).toBe(
            isUnverified(flags, evidence, min),
          );
        }
      }
    }
  });

  test("the neutral wording exists in every language, with the threshold filled in", () => {
    for (const lang of LanguageSchema.options) {
      expect(UNVERIFIED_WORDING[lang].label.length).toBeGreaterThan(0);
      expect(UNVERIFIED_WORDING[lang].note).toContain("{min}");
      const w = unverifiedWording(lang, 3);
      expect(w.label).toBe(UNVERIFIED_WORDING[lang].label);
      expect(w.note).toContain("3");
      expect(w.note).not.toContain("{min}");
    }
    expect(unverifiedWording("en", 2).note).toBe(
      "We could not confirm this with 2 first-hand sources. The wording below says only what was reported and by whom.",
    );
  });
});

describe("names and figures must be in the sources (#659)", () => {
  const sources = [
    "New proof claims settle a set-theoretic question about the Riemann hypothesis",
    "Mathematicians at Oxford discuss a 120-page preprint on arXiv",
    "The paper, posted 2026-12-12, cites 1,200 earlier results and a 3.5% error bound",
  ].join("\n");

  test("the product review's case: a company none of the sources names is a miss", () => {
    // In English alone a word opening the headline cannot be told from an
    // ordinary word; the Chinese text of the same summary names it.
    const headlines = [
      "Anthropic-backed proof claims to settle the Riemann hypothesis",
      "Anthropic 支持的证明声称解决黎曼猜想",
    ];
    expect(unsupportedFacts(headlines, sources)).toEqual(["Anthropic"]);
    expect(unsupportedFacts(headlines.slice(0, 1), sources)).toEqual([]);
    expect(
      unsupportedFacts(["A proof backed by Anthropic claims to settle the hypothesis"], sources),
    ).toEqual(["Anthropic"]);
  });

  test("names the sources hold pass, case and a plural s aside", () => {
    expect(
      unsupportedFacts(
        ["Mathematicians at OXFORD weigh a preprint on ArXiv about Riemann's hypothesis"],
        sources,
      ),
    ).toEqual([]);
    expect(unsupportedFacts(["Two GPT-5s run on Nvidia"], "GPT-5 runs on nvidia chips")).toEqual(
      [],
    );
  });

  test("a plain word opening a sentence is not taken for a name; an inner capital is", () => {
    expect(unsupportedFacts(["The proof is new. Experts doubt it."], sources)).toEqual([]);
    expect(unsupportedFacts(["OpenAI doubts it."], sources)).toEqual(["OpenAI"]);
    expect(unsupportedFacts(["Google doubts it."], sources)).toEqual([]);
    expect(unsupportedFacts(["Experts at Google doubt it."], sources)).toEqual(["Google"]);
  });

  test("common capitals such as AI and GPU are never taken", () => {
    expect(unsupportedFacts(["An AI lab rents GPUs; its CEO and the API stay"], "")).toEqual([]);
  });

  test("Latin names inside Chinese and Japanese text are checked too", () => {
    expect(unsupportedFacts(["Anthropic 支持的证明声称解决黎曼猜想"], sources)).toEqual([
      "Anthropic",
    ]);
    expect(unsupportedFacts(["Oxford の数学者が arXiv の論文を議論"], sources)).toEqual([]);
  });

  test("figures of three or more digits, with a decimal point or a percent sign must be found", () => {
    expect(unsupportedFacts(["A 120-page preprint cites 1200 results, 3.5% off"], sources)).toEqual(
      [],
    );
    expect(unsupportedFacts(["It cites 1,300 results"], sources)).toEqual(["1,300"]);
    expect(unsupportedFacts(["A 2.5 bound"], sources)).toEqual(["2.5"]);
    expect(unsupportedFacts(["Up 40%"], sources)).toEqual(["40%"]);
    expect(unsupportedFacts(["A 2027 date"], sources)).toEqual(["2027"]);
    // Two digits alone are left alone: counts such as "12 experts".
    expect(unsupportedFacts(["12 experts doubt it"], sources)).toEqual([]);
  });

  test("full-width forms count as their plain ones", () => {
    expect(unsupportedFacts(["ＧＰＴ-5 发布"], "GPT-5 is out")).toEqual([]);
  });

  test("each miss once, in the order it first appears", () => {
    expect(unsupportedFacts(["Acme and Zeta", "Zeta and Acme"], "")).toEqual(["Acme", "Zeta"]);
  });
});
