/** @jsxImportSource preact */
/**
 * A news image in its frame (ADR 0031; `design/system/components/NewsImage`):
 * a 16:9 frame with the wave's own picture (`WaveArt`) at the bottom and,
 * when the wave has one, the publisher's preview image over it, then a line
 * under the frame that credits it. The image is loaded from the publisher
 * (hotlinked, no referrer), lazily unless the page says it is on the first
 * screen, and cropped to the frame with no filter, tint or text over it. An
 * image that fails to load leaves the picture showing, with no script. Not
 * an island. Styles: `NewsImage.css`.
 */
import type { VNode } from "preact";
import { WaveArt, type WaveArtProps } from "../WaveArt/WaveArt.tsx";

/** The publisher's preview image: an `https:` address checked by the pipeline. */
export interface NewsImageSource {
  src: string;
  /** Its size when the publisher gave it; the frame holds its place either way. */
  width: number | null;
  height: number | null;
}

export interface NewsImageProps {
  /** The image; left out when the wave has none or it is hidden, and the picture shows alone. */
  image?: NewsImageSource;
  /** The wave's own picture, under the image. */
  art: WaveArtProps;
  /**
   * The line under the frame, finished text: with an image, its publisher's
   * host ("Image: example.com"), linking to the echo it came from; without,
   * that the picture is ours ("Picture: Breaker Delta"), with no link.
   */
  credit: { text: string; href?: string };
  /** On the first screen (the lead): load at once rather than lazily. */
  eager?: boolean;
}

export function NewsImage(props: NewsImageProps): VNode {
  const image = props.image;
  const credit = props.credit;
  return (
    <figure class="NewsImage">
      <div class="NewsImage-frame">
        <WaveArt {...props.art} />
        {image === undefined ? null : (
          <img
            class="NewsImage-image"
            src={image.src}
            alt=""
            {...(image.width === null ? {} : { width: image.width })}
            {...(image.height === null ? {} : { height: image.height })}
            loading={props.eager === true ? "eager" : "lazy"}
            decoding="async"
            referrerpolicy="no-referrer"
          />
        )}
      </div>
      <figcaption class="NewsImage-credit">
        {credit.href === undefined ? (
          credit.text
        ) : (
          <a class="NewsImage-source" href={credit.href}>
            {credit.text}
          </a>
        )}
      </figcaption>
    </figure>
  );
}
