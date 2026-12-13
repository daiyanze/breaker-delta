/** @jsxImportSource preact */
import { states } from "../../runtime/index.ts";
import { type ColorToken, colorOf } from "../../tokens/index.ts";
import { NewsImage, type NewsImageProps } from "./NewsImage.tsx";

// Never a real news image (ADR 0031, "Consequences"): the "photos" here are
// drawn for the project, a harbour in the tokens' light colours, as data
// addresses so the catalog loads nothing from outside.

const c = (name: ColorToken): string => colorOf(name, "light");

const photo = (w: number, h: number): string => {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}"><rect width="${w}" height="${h}" fill="${c("sky")}"/><circle cx="${w * 0.78}" cy="${h * 0.24}" r="${h * 0.1}" fill="${c("sun")}"/><path d="M0 ${h * 0.62}h${w * 0.12}v-${h * 0.2}h${w * 0.08}v${h * 0.12}h${w * 0.1}v-${h * 0.3}h${w * 0.07}v${h * 0.26}h${w * 0.13}v-${h * 0.14}h${w * 0.1}v${h * 0.26}H0Z" fill="${c("ink-2")}"/><rect y="${h * 0.62}" width="${w}" height="${h * 0.38}" fill="${c("blue")}"/><path d="M${w * 0.55} ${h * 0.7}h${w * 0.22}l-${w * 0.03} ${h * 0.07}h-${w * 0.16}Z" fill="${c("red")}"/><path d="M${w * 0.66} ${h * 0.7}v-${h * 0.2}l${w * 0.08} ${h * 0.18}Z" fill="${c("paper")}"/></svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
};

const ART = { seed: "open-weights-model-ships", swell: 0.6 };

const frame = (over: Partial<NewsImageProps> = {}): NewsImageProps => ({
  image: { src: photo(1200, 675), width: 1200, height: 675 },
  art: ART,
  credit: { text: "Image: example.com", href: "https://example.com/news/open-weights" },
  ...over,
});

const ours = (over: Partial<NewsImageProps> = {}): NewsImageProps => {
  const { image: _image, ...rest } = frame({ credit: { text: "Picture: Breaker Delta" }, ...over });
  return rest;
};

export default states(NewsImage, {
  // The lead: the publisher's image over the picture, loaded at once.
  default: frame({ eager: true }),
  // No image: the wave's own picture, and a line that says it is ours.
  art: ours(),
  calm: ours({ art: { seed: "retailer-recalls-extension", swell: 0 } }),
  rough: ours({ art: { seed: "six-us-banks-offline", swell: 1 } }),
  // An image that does not load: the picture shows through.
  broken: frame({
    image: { src: "data:image/png;base64,AAAA", width: null, height: null },
    eager: true,
  }),
  // A tall image: cropped to the frame, its middle kept.
  tall: frame({ image: { src: photo(600, 900), width: 600, height: 900 } }),
  long: frame({
    credit: {
      text: "Image: a-very-long-publisher-host-name.news.example.co.uk",
      href: "https://a-very-long-publisher-host-name.news.example.co.uk/2026/12/13/story",
    },
  }),
  zh: frame({
    credit: { text: "图片：example.com", href: "https://example.com/news/open-weights" },
  }),
  ja: ours({ credit: { text: "絵：Breaker Delta" } }),
});
