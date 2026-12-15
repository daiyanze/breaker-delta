import { describe, expect, test } from "bun:test";
import { OVERRIDES, toTraditional } from "./index.ts";

describe("toTraditional (ADR 0032)", () => {
  test("characters and Taiwan wording", () => {
    expect(toTraditional("独立来源：3 个。")).toBe("獨立來源：3 個。");
    expect(toTraditional("软件和网络信息，视频，打印机，内存")).toBe(
      "軟體和網路資訊，影片，印表機，記憶體",
    );
    expect(toTraditional("人工智能芯片")).toBe("人工智慧晶片");
  });

  test("the overrides win over OpenCC", () => {
    expect(toTraditional("公司发布新模型")).toBe("公司發布新模型");
    expect(toTraditional("悉尼的银行")).toBe("雪梨的銀行");
    expect(toTraditional("创始人已回归，回归测试通过")).toBe("創始人已回歸，迴歸測試通過");
    for (const o of OVERRIDES) expect(toTraditional(o.hans)).toBe(o.hant);
  });

  test("a longer override wins over a shorter one inside it", () => {
    const rows = [
      { hans: "发布", hant: "發布", why: "" },
      { hans: "发布会", hant: "記者會", why: "" },
    ];
    expect(toTraditional("发布会上发布", rows)).toBe("記者會上發布");
  });

  test("text that is not Chinese, or already Traditional, comes back as it is", () => {
    for (const s of ["", "Breaker Delta 3.1", "獨立來源", "https://example.com/a?b=c"]) {
      expect(toTraditional(s)).toBe(s);
    }
  });

  test("the marks never leak, even when the text holds one already", () => {
    const odd = "发布";
    expect(toTraditional(odd)).toBe(`釋出`);
    expect(toTraditional("发布发布悉尼")).toBe("發布發布雪梨");
  });

  test("every override changes the text and says why", () => {
    for (const o of OVERRIDES) {
      expect(o.hans).not.toBe(o.hant);
      expect(o.why.length).toBeGreaterThan(0);
    }
  });
});
