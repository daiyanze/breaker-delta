import { describe, expect, test } from "bun:test";
import { labelsFor, linkedIssues } from "./pr-labels.ts";

describe("linked issues", () => {
  test("closing keywords in the body and (#n) ending the title", () => {
    expect(
      linkedIssues("fix(ui): the footer bar (#518)", "Closes #557.\nFixes #12, resolves #13"),
    ).toEqual([12, 13, 518, 557]);
  });

  test("a #n that is only mentioned is not linked", () => {
    expect(
      linkedIssues("Name a wave (#550) by its headline", "See #338 and the review of #548."),
    ).toEqual([]);
  });
});

describe("labels", () => {
  test("from the conventional prefix", () => {
    expect(labelsFor("fix(web): a cached page's form", [])).toEqual(["bug"]);
    expect(labelsFor("feat(site): a canonicalOrigin setting", [])).toEqual(["enhancement"]);
    expect(labelsFor("perf(web): a shared page cache", [])).toEqual(["enhancement"]);
    expect(labelsFor("docs(deploy): the cutover runbook", [])).toEqual(["documentation"]);
    expect(labelsFor("chore(deps): minor updates", [])).toEqual(["dependencies"]);
    expect(labelsFor("[ui] The 30 language-dependent components", [])).toEqual(["ui"]);
  });

  test("other prefixes and plain titles give nothing by themselves", () => {
    expect(labelsFor("ci: screens-nightly gets 40 minutes", [])).toEqual([]);
    expect(labelsFor("chore(check-ui): oxc-parser", [])).toEqual([]);
    expect(labelsFor("Name a wave by its source's headline", [])).toEqual([]);
    expect(labelsFor("fixture data for the desk", [])).toEqual([]);
  });

  test("the issue's kind labels are copied, the rest are not", () => {
    expect(labelsFor("Subscribe form", ["bug", "size:S", "owner:agent-ok", "ui"])).toEqual([
      "bug",
      "ui",
    ]);
  });

  test("title and issue together, each once", () => {
    expect(labelsFor("fix(ui): the footer", ["bug", "ui"])).toEqual(["bug", "ui"]);
  });
});
