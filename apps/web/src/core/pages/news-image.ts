/**
 * A news image's frame for a page (ADR 0031): the publisher's image the
 * query layer chose, or none, over the wave's own picture, and the credit
 * line. The picture is seeded by the topic's slug and its swell follows the
 * wave's height as a headline's size does (0 to `HEADLINE_FULL_HEIGHT`).
 * The page asks for a frame only while `newsImages` is on.
 */
import type { Image } from "@bd/contracts";
import { HEADLINE_FULL_HEIGHT, type NewsImageProps } from "@bd/ui/patterns";
import type { Translate } from "../strings/index.ts";

export function newsImage(
  wave: { slug: string; height: number; image: Image | null },
  t: Translate,
  eager = false,
): NewsImageProps {
  const swell = Number.isFinite(wave.height) ? wave.height / HEADLINE_FULL_HEIGHT : 0;
  const art = { seed: wave.slug, swell };
  const image = wave.image;
  return {
    art,
    ...(eager ? { eager } : {}),
    ...(image === null
      ? { credit: { text: t("newsImage.ours") } }
      : {
          image: { src: image.url, width: image.width, height: image.height },
          credit: { text: t("newsImage.credit", { host: image.host }), href: image.echoUrl },
        }),
  };
}
