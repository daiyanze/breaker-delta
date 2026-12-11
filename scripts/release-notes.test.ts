import { describe, expect, test } from "bun:test";
import {
  bumpOf,
  candidateNumbers,
  latestTag,
  nextVersion,
  notes,
  type Pr,
  parseVersion,
  pendingReleases,
} from "./release-notes.ts";

const pr = (number: number, labels: string[] = [], title = `Change ${number}`): Pr => ({
  number,
  title,
  labels,
  base: "develop",
  head: `claude/branch-${number}`,
});

describe("versions", () => {
  test("only v1.0.0 and later are release tags; the old project's v0.x are not", () => {
    expect(parseVersion("v1.2.3")).toEqual([1, 2, 3]);
    expect(parseVersion("v0.22.0")).toBeNull();
    expect(parseVersion("v0.15.1-python-final")).toBeNull();
    expect(parseVersion("v1.2")).toBeNull();
    expect(parseVersion("legacy-main-2026-11-17")).toBeNull();
  });

  test("the latest tag compares numbers, not text", () => {
    expect(latestTag(["v0.22.0", "v1.9.0", "v1.10.0", "v1.2.5"])).toBe("v1.10.0");
    expect(latestTag(["v0.21.0", "v0.22.0"])).toBeNull();
    expect(latestTag([])).toBeNull();
  });

  test("the first release is v1.0.0, whatever the bump", () => {
    expect(nextVersion(null, "major")).toBe("v1.0.0");
    expect(nextVersion(null, "patch")).toBe("v1.0.0");
  });

  test("each bump resets the parts after it", () => {
    expect(nextVersion("v1.4.2", "major")).toBe("v2.0.0");
    expect(nextVersion("v1.4.2", "minor")).toBe("v1.5.0");
    expect(nextVersion("v1.4.2", "patch")).toBe("v1.4.3");
  });
});

describe("bump", () => {
  test("an unlabelled PR is a minor bump", () => {
    expect(bumpOf([pr(1)])).toBe("minor");
  });

  test("one release:major PR makes the release major", () => {
    expect(bumpOf([pr(1, ["bug"]), pr(2, ["release:major"])])).toBe("major");
  });

  test("fixes, dependency updates and docs alone are a patch", () => {
    expect(bumpOf([pr(1, ["bug"]), pr(2, ["dependencies"]), pr(3, ["documentation"])])).toBe(
      "patch",
    );
    expect(bumpOf([pr(1, ["release:patch", "enhancement"])])).toBe("patch");
  });

  test("an enhancement among fixes is a minor bump", () => {
    expect(bumpOf([pr(1, ["bug"]), pr(2, ["bug", "enhancement"])])).toBe("minor");
    expect(bumpOf([pr(1, ["bug"]), pr(2)])).toBe("minor");
  });

  test("a release with no PR is a patch", () => {
    expect(bumpOf([])).toBe("patch");
  });
});

test("candidates are every #n in the subjects, once each", () => {
  expect(
    candidateNumbers([
      "Merge pull request #552 from daiyanze/develop",
      "feat(site): a canonicalOrigin setting (#338)",
      "Release: develop into main (#549)",
      "Merge pull request #552 from daiyanze/develop",
      "no number here",
    ]),
  ).toEqual([338, 549, 552]);
});

describe("notes", () => {
  const base = {
    repo: "o/r",
    previous: "v1.0.0",
    tag: "v1.1.0",
    migrations: [] as string[],
    releasePr: null,
    runUrl: null,
  };

  test("PRs go to the first section whose label they carry; the release PR is not listed", () => {
    const release: Pr = {
      ...pr(552),
      base: "main",
      head: "develop",
      title: "Release: develop into main",
    };
    const text = notes({
      ...base,
      prs: [pr(10, ["bug", "ui"]), pr(11, ["ui"]), pr(12), release],
      releasePr: release,
    });
    expect(text).toContain("Release PR: #552");
    expect(text).toContain("## Fixes\n\n- Change 10 (#10)\n");
    expect(text).toContain("## Site and UI\n\n- Change 11 (#11)\n");
    expect(text).toContain("## Other changes\n\n- Change 12 (#12)\n");
    expect(text).not.toContain("- Release: develop into main");
  });

  test("migrations are listed, or None", () => {
    expect(notes({ ...base, prs: [] })).toContain("## Migrations\n\nNone.");
    expect(
      notes({ ...base, prs: [], migrations: ["packages/db/migrations/0016_x.sql"] }),
    ).toContain("- `packages/db/migrations/0016_x.sql`");
  });

  test("links to the deployment and the comparison with the previous tag", () => {
    const text = notes({ ...base, prs: [], runUrl: "https://github.com/o/r/actions/runs/1" });
    expect(text).toContain("[Production deployment](https://github.com/o/r/actions/runs/1)");
    expect(text).toContain("[Compare with v1.0.0](https://github.com/o/r/compare/v1.0.0...v1.1.0)");
    expect(notes({ ...base, previous: null, prs: [] })).not.toContain("Compare with");
  });

  test("a title mentions nobody and stays on one line", () => {
    const text = notes({ ...base, prs: [pr(1, [], "Thanks @someone\nfor this")] });
    expect(text).toContain("- Thanks @​someone for this (#1)");
  });

  test("says how to run the local mode download", () => {
    expect(notes({ ...base, prs: [] })).toContain("## Local mode");
  });
});

describe("pending releases", () => {
  test("every release commit when none is tagged", () => {
    expect(pendingReleases(["a", "b", "c"], new Set())).toEqual(["a", "b", "c"]);
  });

  test("only those after the newest tagged one", () => {
    expect(pendingReleases(["a", "b", "c", "d"], new Set(["b"]))).toEqual(["c", "d"]);
    expect(pendingReleases(["a", "b"], new Set(["a", "b"]))).toEqual([]);
  });
});
