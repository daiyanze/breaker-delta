/** @jsxImportSource preact */
/**
 * The cookie choice bar (#155, board 48): asks whether Google Analytics may
 * count the visit. Only Google Analytics sets cookies, so it is the only
 * counter that asks; Umami and Plausible run either way and are not here.
 *
 * The server renders it hidden, right after the skip link, so it is the
 * next stop when tabbing. In the browser it shows itself only when the
 * visitor has not answered in the last 6 months (`consent.ts`) and the
 * browser sends neither Do Not Track nor Global Privacy Control. Before an
 * answer nothing of Google Analytics loads and no cookie is set. Allow
 * keeps the answer and loads Google Analytics from that page on; No thanks
 * keeps the answer and it never loads. Either way the bar goes away.
 *
 * It sits at the bottom of the window, not over the page: no overlay, the
 * page scrolls behind it, and while it shows the page gets room at its end
 * as tall as the bar (`--consent-bar-space` on `<html>`), so nothing stays
 * under it. The two buttons are the same size and style: the system's
 * `Button`, by its class, since they carry `aria-pressed`.
 *
 * The footer's "Cookie choice" link (`href="#cookie-choice"`) names the
 * current answer and brings the bar back, the current answer marked with
 * `aria-pressed`. Styles: `ConsentBar.css`.
 *
 * It imports `island.ts` directly, not the runtime's index, so the renderer
 * never reaches its browser bundle.
 */
import { useEffect, useRef, useState } from "preact/hooks";
import { island } from "../../runtime/island.ts";
import {
  type Answer,
  asksNotToTrack,
  CHOICE_HREF,
  gaScriptUrl,
  readAnswer,
  writeAnswer,
} from "./consent.ts";

export interface ConsentBarProps {
  /** The bar's name, read out when it is reached: "Cookie choice". */
  label: string;
  /** The question, in bold: "May Google Analytics count your visit?". */
  question: string;
  /** Why it asks, after the question. */
  why: string;
  /** The privacy policy, linked at the end of the sentence. */
  privacy: { href: string; label: string };
  allow: string;
  no: string;
  /** The footer link's words for each answer: not asked, allowed, declined. */
  links: { ask: string; allowed: string; declined: string };
  /** Google Analytics' measurement ID. */
  measurementId: string;
  /** Shown from the start, for the catalog; on a page the browser decides. */
  shown?: boolean;
}

declare global {
  interface Window {
    dataLayer?: unknown[];
  }
}

function loadGa(id: string): void {
  if (document.querySelector("script[data-consent-ga]")) return;
  window.dataLayer = window.dataLayer ?? [];
  const layer = window.dataLayer;
  // gtag's own queue: it reads `arguments` objects, not arrays.
  function gtag(..._args: unknown[]) {
    // biome-ignore lint/complexity/noArguments: gtag reads the arguments object itself.
    layer.push(arguments);
  }
  gtag("js", new Date());
  gtag("config", id);
  const script = document.createElement("script");
  script.async = true;
  script.src = gaScriptUrl(id);
  script.dataset.consentGa = "";
  document.head.appendChild(script);
}

/** Google Analytics' cookies, dropped after No thanks. */
function dropGaCookies(): void {
  // GA sets its cookies on the widest domain it can (`.example.com` from
  // `www.example.com`): try the host and every parent domain.
  const labels = location.hostname.split(".");
  const domains = [""];
  for (let i = 0; i < labels.length - 1; i++) {
    const d = labels.slice(i).join(".");
    domains.push(`; domain=${d}`, `; domain=.${d}`);
  }
  for (const part of document.cookie.split(";")) {
    const name = part.split("=")[0]?.trim() ?? "";
    if (name !== "_ga" && !name.startsWith("_ga_") && name !== "_gid") continue;
    for (const domain of domains) document.cookie = `${name}=; max-age=0; path=/${domain}`;
  }
}

function ConsentBar(props: ConsentBarProps) {
  const [shown, setShown] = useState(props.shown === true);
  const [answer, setAnswer] = useState<Answer | null>(null);
  const bar = useRef<HTMLElement>(null);
  const first = useRef<HTMLButtonElement | null>(null);

  // What the browser says: an answer kept, a signal not to track.
  useEffect(() => {
    if (props.shown === true) return;
    const kept = readAnswer(() => localStorage, Date.now());
    const signal = asksNotToTrack(navigator as Navigator & { globalPrivacyControl?: boolean });
    setAnswer(kept);
    if (kept === "allow" && !signal) loadGa(props.measurementId);
    if (kept === null && !signal) setShown(true);
  }, [props.shown, props.measurementId]);

  // The footer link: its words name the answer; following it opens the bar.
  useEffect(() => {
    const words =
      answer === "allow"
        ? props.links.allowed
        : answer === "no"
          ? props.links.declined
          : props.links.ask;
    const links = [...document.querySelectorAll<HTMLAnchorElement>(`a[href="${CHOICE_HREF}"]`)];
    const open = (event: Event) => {
      event.preventDefault();
      setShown(true);
      requestAnimationFrame(() => first.current?.focus());
    };
    for (const link of links) {
      link.textContent = words;
      link.addEventListener("click", open);
    }
    return () => {
      for (const link of links) link.removeEventListener("click", open);
    };
  }, [answer, props.links]);

  // Room at the page's end as tall as the bar, while it shows.
  useEffect(() => {
    const root = document.documentElement;
    const el = bar.current;
    if (!shown || el === null || props.shown === true) {
      root.removeAttribute("data-consent-bar");
      root.style.removeProperty("--consent-bar-space");
      return;
    }
    const fit = () => root.style.setProperty("--consent-bar-space", `${el.offsetHeight}px`);
    fit();
    root.setAttribute("data-consent-bar", "");
    const watch = new ResizeObserver(fit);
    watch.observe(el);
    return () => watch.disconnect();
  }, [shown, props.shown]);

  const choose = (value: Answer) => {
    writeAnswer(() => localStorage, value, Date.now());
    setAnswer(value);
    setShown(false);
    const signal = asksNotToTrack(navigator as Navigator & { globalPrivacyControl?: boolean });
    if (value === "allow" && !signal) loadGa(props.measurementId);
    if (value === "no") dropGaCookies();
  };

  return (
    <section
      class="ConsentBar"
      aria-label={props.label}
      ref={bar}
      {...(shown ? {} : { hidden: true })}
    >
      <p class="ConsentBar-text">
        <strong>{props.question}</strong> {props.why}{" "}
        <a class="ConsentBar-privacy" href={props.privacy.href}>
          {props.privacy.label}
        </a>
      </p>
      <span class="ConsentBar-buttons">
        <button
          type="button"
          class="Button ConsentBar-button"
          aria-pressed={answer === "allow" ? "true" : "false"}
          onClick={() => choose("allow")}
          ref={first}
        >
          {props.allow}
        </button>
        <button
          type="button"
          class="Button ConsentBar-button"
          aria-pressed={answer === "no" ? "true" : "false"}
          onClick={() => choose("no")}
        >
          {props.no}
        </button>
      </span>
    </section>
  );
}

export default island("ConsentBar", ConsentBar);
