import { describe, expect, test } from "bun:test";
import { translator } from "../strings/index.ts";
import { domainLines } from "./desk-mail.tsx";

describe("the Mail tab's domain check (issue 156, review)", () => {
  test("what the editor fills in is worded in the page's language", () => {
    const check = {
      kind: "checked" as const,
      domain: "example.org",
      at: 0,
      lines: [
        {
          record: "spf" as const,
          ok: false,
          name: "example.org",
          add: "v=spf1 include:{service} ~all",
        },
        {
          record: "dkim" as const,
          ok: false,
          name: "{selector}._domainkey.example.org",
          add: "v=DKIM1; k=rsa; p={key}",
        },
      ],
    };
    const words = {
      en: ["your sending service", "selector", "the public key your sending service gives you"],
      zh: ["你的发信服务", "选择器", "发信服务给你的公钥"],
      ja: ["送信サービス", "セレクター", "送信サービスから受け取る公開鍵"],
    } as const;
    for (const lang of ["en", "zh", "ja"] as const) {
      const text = domainLines(translator(lang), check, "UTC")
        .map((l) => l.text)
        .join("\n");
      expect(text).not.toMatch(/\{(service|selector|key)\}/);
      for (const w of words[lang]) expect(text).toContain(`<${w}>`);
      if (lang !== "en") expect(text).not.toContain("your sending service");
    }
  });
});
