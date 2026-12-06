# ConsentBar

## Purpose

The cookie choice bar (#155): asks whether Google Analytics may count the
visit, with two equal buttons, Allow and No thanks. Only Google Analytics
sets cookies, so it is the only visit counter that asks; Umami and
Plausible run either way. Used on every public page when Google Analytics
is switched on in the desk's Settings (`apps/web/src/core/pages/analytics.tsx`),
placed right after the skip link.

The answer is kept in the browser for 6 months (`consent.ts`), then the bar
asks again. Before an answer, and after No thanks, nothing of Google
Analytics loads and no cookie is set. While the browser sends Do Not Track
or Global Privacy Control the bar does not show and Google Analytics never
loads. The footer's "Cookie choice" link (`href="#cookie-choice"`) names
the current answer and brings the bar back.

## Design

- `design/boards/Consent2.dc.html` (board 48): a region named "Cookie
  choice" at the bottom of the window, a 4px `ink` rule along its top,
  `paper` behind; the question in bold, why it asks, a `blue` link to the
  privacy policy; Allow and No thanks side by side, the same size and style,
  at least 132px wide. Desktop padding 18px 32px, phone 16px with the
  sentence and the buttons each on their own line (`CONSENT_BAR`,
  `src/tokens/supplement.ts`). No overlay; the page scrolls behind it.
- `design/system/components/Button`: the buttons are the default `Button`.
- The board draws the sentence and buttons on one line at any desktop
  width; here they share a line from `TWO_COLUMNS_FROM` (960px), the one
  breakpoint, and stack below it.
- Tokens: `rule-heavy`, `ink`, `paper`, `blue`, `space-3`, `space-4`,
  `control-min-height`, `consent-bar-*`.

## Props

- `label`: the region's name, "Cookie choice".
- `question`, `why`: the sentence, finished text.
- `privacy`: the privacy policy's address and the link's words.
- `allow`, `no`: the buttons' words.
- `links`: the footer link's words for not asked, allowed and declined.
- `measurementId`: Google Analytics' measurement ID, loaded after Allow.
- `shown`: shown from the start (the catalog); on a page the browser
  decides.

## States

- `default`: the bar, shown.
- `zh`, `ja`: the bar in each language.

## Do not

- Load Google Analytics, or set a cookie, before Allow.
- Make one button look more inviting than the other, or add an overlay.
- Show it when only Umami or Plausible is on.
