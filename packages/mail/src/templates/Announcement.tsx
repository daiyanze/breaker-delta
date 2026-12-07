/** @jsxImportSource react */
/**
 * Announcement (#156, board 50): something new or changing. The blue tag
 * "New at Breaker Delta", the headline, the message and an optional button.
 * Every piece of text comes in `data`.
 */
import type { ReactElement } from "react";
import { Shell } from "../Shell.tsx";
import { type NoticeData, Written } from "./Notice.tsx";

export function Announcement({ data }: { data: NoticeData }): ReactElement {
  return (
    <Shell frame={{ ...data, tagTone: "blue" }}>
      <Written data={data} />
    </Shell>
  );
}
