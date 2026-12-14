/// <reference path="./css.d.ts" />
/**
 * `@bd/ui/styles` (ADR 0020, section 4): the whole stylesheet as text. Each
 * `.css` file is written inside its layer and imported here as text; no
 * build step for CSS. `styles.test.ts` fails when a `.css` file under `src`
 * is missing from `CSS_FILES`. Every page links the result at
 * `/client/ui.css` (`@bd/ui/build`).
 */

import aboutComic from "../patterns/AboutComic/AboutComic.css" with { type: "text" };
import backIssues from "../patterns/BackIssues/BackIssues.css" with { type: "text" };
import band from "../patterns/Band/Band.css" with { type: "text" };
import beatCard from "../patterns/BeatCard/BeatCard.css" with { type: "text" };
import beatDirectory from "../patterns/BeatDirectory/BeatDirectory.css" with { type: "text" };
import beatTile from "../patterns/BeatTile/BeatTile.css" with { type: "text" };
import changeRow from "../patterns/ChangeRow/ChangeRow.css" with { type: "text" };
import changeRows from "../patterns/ChangeRows/ChangeRows.css" with { type: "text" };
import classifiedAd from "../patterns/ClassifiedAd/ClassifiedAd.css" with { type: "text" };
import classifieds from "../patterns/Classifieds/Classifieds.css" with { type: "text" };
import clipping from "../patterns/Clipping/Clipping.css" with { type: "text" };
import clippings from "../patterns/Clippings/Clippings.css" with { type: "text" };
import consentBar from "../patterns/ConsentBar/ConsentBar.css" with { type: "text" };
import dataLinks from "../patterns/DataLinks/DataLinks.css" with { type: "text" };
import dateStrip from "../patterns/DateStrip/DateStrip.css" with { type: "text" };
import deskBar from "../patterns/DeskBar/DeskBar.css" with { type: "text" };
import deskField from "../patterns/DeskField/DeskField.css" with { type: "text" };
import deskList from "../patterns/DeskList/DeskList.css" with { type: "text" };
import deskMail from "../patterns/DeskMail/DeskMail.css" with { type: "text" };
import deskPreview from "../patterns/DeskPreview/DeskPreview.css" with { type: "text" };
import deskRow from "../patterns/DeskRow/DeskRow.css" with { type: "text" };
import deskSetting from "../patterns/DeskSetting/DeskSetting.css" with { type: "text" };
import deskSetup from "../patterns/DeskSetup/DeskSetup.css" with { type: "text" };
import deskSignIn from "../patterns/DeskSignIn/DeskSignIn.css" with { type: "text" };
import deskTabs from "../patterns/DeskTabs/DeskTabs.css" with { type: "text" };
import docsPage from "../patterns/DocsPage/DocsPage.css" with { type: "text" };
import echoStack from "../patterns/EchoStack/EchoStack.css" with { type: "text" };
import editionPaper from "../patterns/EditionPaper/EditionPaper.css" with { type: "text" };
import emptyState from "../patterns/EmptyState/EmptyState.css" with { type: "text" };
import fadingNotices from "../patterns/FadingNotices/FadingNotices.css" with { type: "text" };
import footer from "../patterns/Footer/Footer.css" with { type: "text" };
import headline from "../patterns/Headline/Headline.css" with { type: "text" };
import independentSources from "../patterns/IndependentSources/IndependentSources.css" with {
  type: "text",
};
import index from "../patterns/Index/Index.css" with { type: "text" };
import indexRow from "../patterns/IndexRow/IndexRow.css" with { type: "text" };
import landingCall from "../patterns/LandingCall/LandingCall.css" with { type: "text" };
import landingHero from "../patterns/LandingHero/LandingHero.css" with { type: "text" };
import languageMenu from "../patterns/LanguageMenu/LanguageMenu.css" with { type: "text" };
import latestChanges from "../patterns/LatestChanges/LatestChanges.css" with { type: "text" };
import ledger from "../patterns/Ledger/Ledger.css" with { type: "text" };
import mailAnswer from "../patterns/MailAnswer/MailAnswer.css" with { type: "text" };
import mascot from "../patterns/Mascot/Mascot.css" with { type: "text" };
import masthead from "../patterns/Masthead/Masthead.css" with { type: "text" };
import newsBox from "../patterns/NewsBox/NewsBox.css" with { type: "text" };
import newsImage from "../patterns/NewsImage/NewsImage.css" with { type: "text" };
import newsstand from "../patterns/Newsstand/Newsstand.css" with { type: "text" };
import newsstandCat from "../patterns/NewsstandCat/NewsstandCat.css" with { type: "text" };
import nextEdition from "../patterns/NextEdition/NextEdition.css" with { type: "text" };
import notFound from "../patterns/NotFound/NotFound.css" with { type: "text" };
import pageHero from "../patterns/PageHero/PageHero.css" with { type: "text" };
import recordHero from "../patterns/RecordHero/RecordHero.css" with { type: "text" };
import relatedWaves from "../patterns/RelatedWaves/RelatedWaves.css" with { type: "text" };
import runYourOwn from "../patterns/RunYourOwn/RunYourOwn.css" with { type: "text" };
import scanHistory from "../patterns/ScanHistory/ScanHistory.css" with { type: "text" };
import searchBox from "../patterns/SearchBox/SearchBox.css" with { type: "text" };
import searchNone from "../patterns/SearchNone/SearchNone.css" with { type: "text" };
import searchResults from "../patterns/SearchResults/SearchResults.css" with { type: "text" };
import sourceEchoes from "../patterns/SourceEchoes/SourceEchoes.css" with { type: "text" };
import sourceHeader from "../patterns/SourceHeader/SourceHeader.css" with { type: "text" };
import sourceList from "../patterns/SourceList/SourceList.css" with { type: "text" };
import sourceMembers from "../patterns/SourceMembers/SourceMembers.css" with { type: "text" };
import sourceRow from "../patterns/SourceRow/SourceRow.css" with { type: "text" };
import sourceTile from "../patterns/SourceTile/SourceTile.css" with { type: "text" };
import stamp from "../patterns/Stamp/Stamp.css" with { type: "text" };
import subscribeForm from "../patterns/SubscribeForm/SubscribeForm.css" with { type: "text" };
import subscriptionPrefs from "../patterns/SubscriptionPrefs/SubscriptionPrefs.css" with {
  type: "text",
};
import textPage from "../patterns/TextPage/TextPage.css" with { type: "text" };
import ticketStub from "../patterns/TicketStub/TicketStub.css" with { type: "text" };
import ticketStubs from "../patterns/TicketStubs/TicketStubs.css" with { type: "text" };
import tideTable from "../patterns/TideTable/TideTable.css" with { type: "text" };
import topicHeader from "../patterns/TopicHeader/TopicHeader.css" with { type: "text" };
import verdictMark from "../patterns/VerdictMark/VerdictMark.css" with { type: "text" };
import verdictMarks from "../patterns/VerdictMarks/VerdictMarks.css" with { type: "text" };
import verdictSteps from "../patterns/VerdictSteps/VerdictSteps.css" with { type: "text" };
import waveArt from "../patterns/WaveArt/WaveArt.css" with { type: "text" };
import waveEchoes from "../patterns/WaveEchoes/WaveEchoes.css" with { type: "text" };
import waveField from "../patterns/WaveField/WaveField.css" with { type: "text" };
import waveHeight from "../patterns/WaveHeight/WaveHeight.css" with { type: "text" };
import waveLife from "../patterns/WaveLife/WaveLife.css" with { type: "text" };
import waveSteps from "../patterns/WaveSteps/WaveSteps.css" with { type: "text" };
import whatHappened from "../patterns/WhatHappened/WhatHappened.css" with { type: "text" };
import whoDoesWhat from "../patterns/WhoDoesWhat/WhoDoesWhat.css" with { type: "text" };
import writerScores from "../patterns/WriterScores/WriterScores.css" with { type: "text" };
import button from "../primitives/Button/Button.css" with { type: "text" };
import copyLink from "../primitives/CopyLink/CopyLink.css" with { type: "text" };
import filters from "../primitives/Filters/Filters.css" with { type: "text" };
import notice from "../primitives/Notice/Notice.css" with { type: "text" };
import searchEntry from "../primitives/SearchEntry/SearchEntry.css" with { type: "text" };
import themeSwitch from "../primitives/ThemeSwitch/ThemeSwitch.css" with { type: "text" };
import {
  type CjkLanguage,
  cjkFontFaceCss,
  fontFaceCss,
  tokensCss,
  typeClassesCss,
} from "../tokens/index.ts";
import base from "./base.css" with { type: "text" };
import { papersCss } from "./papers.ts";

export {
  bandColumns,
  controlHeights,
  fontLoading,
  smallType,
  tabularFigures,
} from "./checks.ts";
export { type CssBlock, type CssRule, cssRules, cssValue, normalize, parseCss } from "./css.ts";

/** The cascade layers, first to last: a later layer wins over an earlier one. */
export const LAYERS = ["tokens", "base", "primitives", "patterns"] as const;
export type Layer = (typeof LAYERS)[number];

/** Where both adapters serve the font files (`apps/web/public/fonts`). */
export const FONTS = "/fonts";

/** Every `.css` file of the package, with its path under `src` and its layer, in layer order. */
export const CSS_FILES: readonly { path: string; layer: Layer; text: string }[] = [
  { path: "styles/base.css", layer: "base", text: base },
  // Button first: CopyLink and SearchEntry build on its classes and override them.
  { path: "primitives/Button/Button.css", layer: "primitives", text: button },
  { path: "primitives/CopyLink/CopyLink.css", layer: "primitives", text: copyLink },
  { path: "primitives/Filters/Filters.css", layer: "primitives", text: filters },
  { path: "primitives/Notice/Notice.css", layer: "primitives", text: notice },
  { path: "primitives/SearchEntry/SearchEntry.css", layer: "primitives", text: searchEntry },
  { path: "primitives/ThemeSwitch/ThemeSwitch.css", layer: "primitives", text: themeSwitch },
  { path: "patterns/Band/Band.css", layer: "patterns", text: band },
  { path: "patterns/BeatCard/BeatCard.css", layer: "patterns", text: beatCard },
  { path: "patterns/BeatDirectory/BeatDirectory.css", layer: "patterns", text: beatDirectory },
  { path: "patterns/BeatTile/BeatTile.css", layer: "patterns", text: beatTile },
  { path: "patterns/ChangeRow/ChangeRow.css", layer: "patterns", text: changeRow },
  { path: "patterns/ChangeRows/ChangeRows.css", layer: "patterns", text: changeRows },
  { path: "patterns/ClassifiedAd/ClassifiedAd.css", layer: "patterns", text: classifiedAd },
  { path: "patterns/Classifieds/Classifieds.css", layer: "patterns", text: classifieds },
  { path: "patterns/Clipping/Clipping.css", layer: "patterns", text: clipping },
  { path: "patterns/Clippings/Clippings.css", layer: "patterns", text: clippings },
  { path: "patterns/DateStrip/DateStrip.css", layer: "patterns", text: dateStrip },
  { path: "patterns/EchoStack/EchoStack.css", layer: "patterns", text: echoStack },
  { path: "patterns/EditionPaper/EditionPaper.css", layer: "patterns", text: editionPaper },
  { path: "patterns/EmptyState/EmptyState.css", layer: "patterns", text: emptyState },
  { path: "patterns/FadingNotices/FadingNotices.css", layer: "patterns", text: fadingNotices },
  { path: "patterns/Headline/Headline.css", layer: "patterns", text: headline },
  { path: "patterns/Index/Index.css", layer: "patterns", text: index },
  { path: "patterns/IndexRow/IndexRow.css", layer: "patterns", text: indexRow },
  { path: "patterns/LandingCall/LandingCall.css", layer: "patterns", text: landingCall },
  { path: "patterns/LandingHero/LandingHero.css", layer: "patterns", text: landingHero },
  { path: "patterns/LanguageMenu/LanguageMenu.css", layer: "patterns", text: languageMenu },
  { path: "patterns/Ledger/Ledger.css", layer: "patterns", text: ledger },
  { path: "patterns/Mascot/Mascot.css", layer: "patterns", text: mascot },
  { path: "patterns/Masthead/Masthead.css", layer: "patterns", text: masthead },
  { path: "patterns/Newsstand/Newsstand.css", layer: "patterns", text: newsstand },
  // After the Mascot's: its sizes give way to the cat's on the roof.
  { path: "patterns/NewsstandCat/NewsstandCat.css", layer: "patterns", text: newsstandCat },
  // After the newsstand: the pile and the drawer stand in it.
  { path: "patterns/BackIssues/BackIssues.css", layer: "patterns", text: backIssues },
  { path: "patterns/ConsentBar/ConsentBar.css", layer: "patterns", text: consentBar },
  { path: "patterns/NextEdition/NextEdition.css", layer: "patterns", text: nextEdition },
  // After the Mascot's, the papers' and the next edition's: the box sets them in its rack.
  { path: "patterns/NewsBox/NewsBox.css", layer: "patterns", text: newsBox },
  // After the change row's: in the rail its rows are laid out as on phones.
  { path: "patterns/LatestChanges/LatestChanges.css", layer: "patterns", text: latestChanges },
  { path: "patterns/NewsImage/NewsImage.css", layer: "patterns", text: newsImage },
  { path: "patterns/WaveArt/WaveArt.css", layer: "patterns", text: waveArt },
  { path: "patterns/NotFound/NotFound.css", layer: "patterns", text: notFound },
  { path: "patterns/PageHero/PageHero.css", layer: "patterns", text: pageHero },
  // After the page header and the band: the text page sets its first band's rule.
  { path: "patterns/TextPage/TextPage.css", layer: "patterns", text: textPage },
  { path: "patterns/DocsPage/DocsPage.css", layer: "patterns", text: docsPage },
  { path: "patterns/RecordHero/RecordHero.css", layer: "patterns", text: recordHero },
  { path: "patterns/RelatedWaves/RelatedWaves.css", layer: "patterns", text: relatedWaves },
  { path: "patterns/SearchBox/SearchBox.css", layer: "patterns", text: searchBox },
  { path: "patterns/SearchNone/SearchNone.css", layer: "patterns", text: searchNone },
  { path: "patterns/SearchResults/SearchResults.css", layer: "patterns", text: searchResults },
  { path: "patterns/SourceTile/SourceTile.css", layer: "patterns", text: sourceTile },
  // After the source tile: a row and a group page's header set it in their own type.
  { path: "patterns/SourceRow/SourceRow.css", layer: "patterns", text: sourceRow },
  { path: "patterns/SourceList/SourceList.css", layer: "patterns", text: sourceList },
  { path: "patterns/SourceHeader/SourceHeader.css", layer: "patterns", text: sourceHeader },
  { path: "patterns/ScanHistory/ScanHistory.css", layer: "patterns", text: scanHistory },
  { path: "patterns/SourceEchoes/SourceEchoes.css", layer: "patterns", text: sourceEchoes },
  { path: "patterns/SourceMembers/SourceMembers.css", layer: "patterns", text: sourceMembers },
  { path: "patterns/AboutComic/AboutComic.css", layer: "patterns", text: aboutComic },
  { path: "patterns/WaveHeight/WaveHeight.css", layer: "patterns", text: waveHeight },
  {
    path: "patterns/IndependentSources/IndependentSources.css",
    layer: "patterns",
    text: independentSources,
  },
  { path: "patterns/WaveSteps/WaveSteps.css", layer: "patterns", text: waveSteps },
  { path: "patterns/WhoDoesWhat/WhoDoesWhat.css", layer: "patterns", text: whoDoesWhat },
  { path: "patterns/RunYourOwn/RunYourOwn.css", layer: "patterns", text: runYourOwn },
  { path: "patterns/DataLinks/DataLinks.css", layer: "patterns", text: dataLinks },
  { path: "patterns/Footer/Footer.css", layer: "patterns", text: footer },
  { path: "patterns/SubscribeForm/SubscribeForm.css", layer: "patterns", text: subscribeForm },
  { path: "patterns/MailAnswer/MailAnswer.css", layer: "patterns", text: mailAnswer },
  {
    path: "patterns/SubscriptionPrefs/SubscriptionPrefs.css",
    layer: "patterns",
    text: subscriptionPrefs,
  },
  { path: "patterns/Stamp/Stamp.css", layer: "patterns", text: stamp },
  { path: "patterns/TicketStub/TicketStub.css", layer: "patterns", text: ticketStub },
  { path: "patterns/TicketStubs/TicketStubs.css", layer: "patterns", text: ticketStubs },
  { path: "patterns/TideTable/TideTable.css", layer: "patterns", text: tideTable },
  { path: "patterns/TopicHeader/TopicHeader.css", layer: "patterns", text: topicHeader },
  { path: "patterns/VerdictMark/VerdictMark.css", layer: "patterns", text: verdictMark },
  { path: "patterns/VerdictMarks/VerdictMarks.css", layer: "patterns", text: verdictMarks },
  { path: "patterns/VerdictSteps/VerdictSteps.css", layer: "patterns", text: verdictSteps },
  { path: "patterns/WaveEchoes/WaveEchoes.css", layer: "patterns", text: waveEchoes },
  { path: "patterns/WaveField/WaveField.css", layer: "patterns", text: waveField },
  { path: "patterns/WaveLife/WaveLife.css", layer: "patterns", text: waveLife },
  { path: "patterns/WhatHappened/WhatHappened.css", layer: "patterns", text: whatHappened },
  { path: "patterns/WriterScores/WriterScores.css", layer: "patterns", text: writerScores },
  { path: "patterns/DeskBar/DeskBar.css", layer: "patterns", text: deskBar },
  { path: "patterns/DeskTabs/DeskTabs.css", layer: "patterns", text: deskTabs },
  { path: "patterns/DeskSetting/DeskSetting.css", layer: "patterns", text: deskSetting },
  { path: "patterns/DeskMail/DeskMail.css", layer: "patterns", text: deskMail },
  { path: "patterns/DeskSetup/DeskSetup.css", layer: "patterns", text: deskSetup },
  { path: "patterns/DeskSignIn/DeskSignIn.css", layer: "patterns", text: deskSignIn },
  { path: "patterns/DeskRow/DeskRow.css", layer: "patterns", text: deskRow },
  { path: "patterns/DeskField/DeskField.css", layer: "patterns", text: deskField },
  { path: "patterns/DeskList/DeskList.css", layer: "patterns", text: deskList },
  { path: "patterns/DeskPreview/DeskPreview.css", layer: "patterns", text: deskPreview },
];

/**
 * The stylesheet: the layer order, the font faces (not in a layer: a
 * `@font-face` is not cascaded), the tokens, then every file in layer order.
 * The `.type-<name>` classes go in `base` after its rules, so on an element
 * they win over its default font as they did before the layers. Last, how
 * many papers fit the newsstand (`papers.ts`), worked out from the tokens.
 */
export function uiCss(): string {
  const rank = (layer: Layer) => LAYERS.indexOf(layer);
  const files = [...CSS_FILES].sort((a, b) => rank(a.layer) - rank(b.layer));
  const at = (layer: Layer) => files.filter((f) => f.layer === layer).map((f) => f.text.trim());
  return [
    `@layer ${LAYERS.join(", ")};`,
    fontFaceCss(FONTS),
    `@layer tokens {\n${tokensCss()}\n}`,
    ...at("base"),
    `@layer base {\n${typeClassesCss()}\n}`,
    ...at("primitives"),
    ...at("patterns"),
    `@layer patterns {\n${papersCss()}\n}`,
    "",
  ].join("\n");
}

/**
 * A Chinese or Japanese page's own stylesheet (#147): the faces of its
 * language's two Noto families, and nothing else. Only those pages link it
 * (`Document`), so no other page names a Noto file.
 */
export function cjkFontsCss(lang: CjkLanguage): string {
  return `${cjkFontFaceCss(FONTS, lang)}\n`;
}
