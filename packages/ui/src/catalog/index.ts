/**
 * `@bd/ui/catalog` (ADR 0020, sections 3 and 12): every component's states,
 * for the local site's `/_catalog` page and its screenshot run. Imported by
 * no component, and only by the local adapter: the Cloudflare adapter never
 * has the page.
 *
 * One entry per component folder under `primitives` and `patterns`, in
 * layer order. A folder without a `<Name>.states.tsx`, or a states file
 * missing from this list, fails `catalog.test.tsx`. A state is a set of
 * props; hover and focus are not states, the screenshot run moves the
 * pointer and the focus (section 12).
 */
import { type ComponentType, h, type VNode } from "preact";
import aboutComicStates from "../patterns/AboutComic/AboutComic.states.tsx";
import backIssuesStates from "../patterns/BackIssues/BackIssues.states.tsx";
import bandStates from "../patterns/Band/Band.states.tsx";
import beatCardStates from "../patterns/BeatCard/BeatCard.states.tsx";
import beatDirectoryStates from "../patterns/BeatDirectory/BeatDirectory.states.tsx";
import beatTileStates from "../patterns/BeatTile/BeatTile.states.tsx";
import changeRowStates from "../patterns/ChangeRow/ChangeRow.states.tsx";
import changeRowsStates from "../patterns/ChangeRows/ChangeRows.states.tsx";
import classifiedAdStates from "../patterns/ClassifiedAd/ClassifiedAd.states.tsx";
import classifiedsStates from "../patterns/Classifieds/Classifieds.states.tsx";
import clippingStates from "../patterns/Clipping/Clipping.states.tsx";
import clippingsStates from "../patterns/Clippings/Clippings.states.tsx";
import consentBarStates from "../patterns/ConsentBar/ConsentBar.states.tsx";
import dataLinksStates from "../patterns/DataLinks/DataLinks.states.tsx";
import dateStripStates from "../patterns/DateStrip/DateStrip.states.tsx";
import deskBarStates from "../patterns/DeskBar/DeskBar.states.tsx";
import deskFieldStates from "../patterns/DeskField/DeskField.states.tsx";
import deskListStates from "../patterns/DeskList/DeskList.states.tsx";
import deskMailStates from "../patterns/DeskMail/DeskMail.states.tsx";
import deskPreviewStates from "../patterns/DeskPreview/DeskPreview.states.tsx";
import deskRowStates from "../patterns/DeskRow/DeskRow.states.tsx";
import deskSettingStates from "../patterns/DeskSetting/DeskSetting.states.tsx";
import deskSetupStates from "../patterns/DeskSetup/DeskSetup.states.tsx";
import deskSignInStates from "../patterns/DeskSignIn/DeskSignIn.states.tsx";
import deskTabsStates from "../patterns/DeskTabs/DeskTabs.states.tsx";
import docsPageStates from "../patterns/DocsPage/DocsPage.states.tsx";
import echoStackStates from "../patterns/EchoStack/EchoStack.states.tsx";
import editionPaperStates from "../patterns/EditionPaper/EditionPaper.states.tsx";
import emptyStateStates from "../patterns/EmptyState/EmptyState.states.tsx";
import fadingNoticesStates from "../patterns/FadingNotices/FadingNotices.states.tsx";
import footerStates from "../patterns/Footer/Footer.states.tsx";
import headlineStates from "../patterns/Headline/Headline.states.tsx";
import independentSourcesStates from "../patterns/IndependentSources/IndependentSources.states.tsx";
import indexStates from "../patterns/Index/Index.states.tsx";
import indexRowStates from "../patterns/IndexRow/IndexRow.states.tsx";
import landingCallStates from "../patterns/LandingCall/LandingCall.states.tsx";
import landingHeroStates from "../patterns/LandingHero/LandingHero.states.tsx";
import languageMenuStates from "../patterns/LanguageMenu/LanguageMenu.states.tsx";
import latestChangesStates from "../patterns/LatestChanges/LatestChanges.states.tsx";
import ledgerStates from "../patterns/Ledger/Ledger.states.tsx";
import mailAnswerStates from "../patterns/MailAnswer/MailAnswer.states.tsx";
import mascotStates from "../patterns/Mascot/Mascot.states.tsx";
import mastheadStates from "../patterns/Masthead/Masthead.states.tsx";
import newsBoxStates from "../patterns/NewsBox/NewsBox.states.tsx";
import newsImageStates from "../patterns/NewsImage/NewsImage.states.tsx";
import newsstandStates from "../patterns/Newsstand/Newsstand.states.tsx";
import newsstandCatStates from "../patterns/NewsstandCat/NewsstandCat.states.tsx";
import nextEditionStates from "../patterns/NextEdition/NextEdition.states.tsx";
import notFoundStates from "../patterns/NotFound/NotFound.states.tsx";
import pageHeroStates from "../patterns/PageHero/PageHero.states.tsx";
import recordHeroStates from "../patterns/RecordHero/RecordHero.states.tsx";
import relatedWavesStates from "../patterns/RelatedWaves/RelatedWaves.states.tsx";
import runYourOwnStates from "../patterns/RunYourOwn/RunYourOwn.states.tsx";
import scanHistoryStates from "../patterns/ScanHistory/ScanHistory.states.tsx";
import searchBoxStates from "../patterns/SearchBox/SearchBox.states.tsx";
import searchNoneStates from "../patterns/SearchNone/SearchNone.states.tsx";
import searchResultsStates from "../patterns/SearchResults/SearchResults.states.tsx";
import sourceEchoesStates from "../patterns/SourceEchoes/SourceEchoes.states.tsx";
import sourceHeaderStates from "../patterns/SourceHeader/SourceHeader.states.tsx";
import sourceListStates from "../patterns/SourceList/SourceList.states.tsx";
import sourceMembersStates from "../patterns/SourceMembers/SourceMembers.states.tsx";
import sourceRowStates from "../patterns/SourceRow/SourceRow.states.tsx";
import sourceTileStates from "../patterns/SourceTile/SourceTile.states.tsx";
import stampStates from "../patterns/Stamp/Stamp.states.tsx";
import subscribeFormStates from "../patterns/SubscribeForm/SubscribeForm.states.tsx";
import subscriptionPrefsStates from "../patterns/SubscriptionPrefs/SubscriptionPrefs.states.tsx";
import textPageStates from "../patterns/TextPage/TextPage.states.tsx";
import ticketStubStates from "../patterns/TicketStub/TicketStub.states.tsx";
import ticketStubsStates from "../patterns/TicketStubs/TicketStubs.states.tsx";
import tideTableStates from "../patterns/TideTable/TideTable.states.tsx";
import topicHeaderStates from "../patterns/TopicHeader/TopicHeader.states.tsx";
import verdictMarkStates from "../patterns/VerdictMark/VerdictMark.states.tsx";
import verdictMarksStates from "../patterns/VerdictMarks/VerdictMarks.states.tsx";
import verdictStepsStates from "../patterns/VerdictSteps/VerdictSteps.states.tsx";
import waveArtStates from "../patterns/WaveArt/WaveArt.states.tsx";
import waveEchoesStates from "../patterns/WaveEchoes/WaveEchoes.states.tsx";
import waveFieldStates from "../patterns/WaveField/WaveField.states.tsx";
import waveHeightStates from "../patterns/WaveHeight/WaveHeight.states.tsx";
import waveLifeStates from "../patterns/WaveLife/WaveLife.states.tsx";
import waveStepsStates from "../patterns/WaveSteps/WaveSteps.states.tsx";
import whatHappenedStates from "../patterns/WhatHappened/WhatHappened.states.tsx";
import whoDoesWhatStates from "../patterns/WhoDoesWhat/WhoDoesWhat.states.tsx";
import writerScoresStates from "../patterns/WriterScores/WriterScores.states.tsx";
import buttonStates from "../primitives/Button/Button.states.tsx";
import copyLinkStates from "../primitives/CopyLink/CopyLink.states.tsx";
import filtersStates from "../primitives/Filters/Filters.states.tsx";
import noticeStates from "../primitives/Notice/Notice.states.tsx";
import searchEntryStates from "../primitives/SearchEntry/SearchEntry.states.tsx";
import themeSwitchStates from "../primitives/ThemeSwitch/ThemeSwitch.states.tsx";
import type { States } from "../runtime/index.ts";
import type { Theme } from "../tokens/index.ts";

/** The layers a component lives in, first to last. */
export type ComponentLayer = "primitives" | "patterns";

export interface CatalogEntry {
  /** The component folder's name, `Band`. */
  name: string;
  layer: ComponentLayer;
  /**
   * The name of the component the states render: its island name, or its
   * function's name. `check.ts` compares it with `name`.
   */
  componentName: string;
  /** The state names, in the order the states file declares them. */
  states: readonly string[];
  /** The component in one of its states. */
  render(state: string): VNode;
}

/** The themes every state is shown in. */
export const THEMES: readonly Theme[] = ["light", "dark"];

function entry<P>(name: string, layer: ComponentLayer, declared: States<P>): CatalogEntry {
  const component = declared.component as ComponentType<P> & { islandName?: string };
  return {
    name,
    layer,
    componentName: component.islandName ?? component.name,
    states: Object.keys(declared.states),
    render(state) {
      const props = declared.states[state];
      if (props === undefined) throw new Error(`${name} has no state "${state}"`);
      return h(declared.component as ComponentType<object>, props as object);
    },
  };
}

/** Every component with its states, primitives first. */
export const CATALOG: readonly CatalogEntry[] = [
  entry("Button", "primitives", buttonStates),
  entry("CopyLink", "primitives", copyLinkStates),
  entry("Filters", "primitives", filtersStates),
  entry("Notice", "primitives", noticeStates),
  entry("SearchEntry", "primitives", searchEntryStates),
  entry("ThemeSwitch", "primitives", themeSwitchStates),
  entry("BackIssues", "patterns", backIssuesStates),
  entry("Band", "patterns", bandStates),
  entry("BeatCard", "patterns", beatCardStates),
  entry("BeatDirectory", "patterns", beatDirectoryStates),
  entry("BeatTile", "patterns", beatTileStates),
  entry("ChangeRow", "patterns", changeRowStates),
  entry("ChangeRows", "patterns", changeRowsStates),
  entry("ClassifiedAd", "patterns", classifiedAdStates),
  entry("Classifieds", "patterns", classifiedsStates),
  entry("Clipping", "patterns", clippingStates),
  entry("Clippings", "patterns", clippingsStates),
  entry("DateStrip", "patterns", dateStripStates),
  entry("EchoStack", "patterns", echoStackStates),
  entry("EditionPaper", "patterns", editionPaperStates),
  entry("EmptyState", "patterns", emptyStateStates),
  entry("FadingNotices", "patterns", fadingNoticesStates),
  entry("Headline", "patterns", headlineStates),
  entry("Index", "patterns", indexStates),
  entry("IndexRow", "patterns", indexRowStates),
  entry("LandingCall", "patterns", landingCallStates),
  entry("LandingHero", "patterns", landingHeroStates),
  entry("LanguageMenu", "patterns", languageMenuStates),
  entry("Ledger", "patterns", ledgerStates),
  entry("Mascot", "patterns", mascotStates),
  entry("Masthead", "patterns", mastheadStates),
  entry("LatestChanges", "patterns", latestChangesStates),
  entry("NewsImage", "patterns", newsImageStates),
  entry("WaveArt", "patterns", waveArtStates),
  entry("NewsBox", "patterns", newsBoxStates),
  entry("Newsstand", "patterns", newsstandStates),
  entry("NewsstandCat", "patterns", newsstandCatStates),
  entry("ConsentBar", "patterns", consentBarStates),
  entry("NextEdition", "patterns", nextEditionStates),
  entry("NotFound", "patterns", notFoundStates),
  entry("PageHero", "patterns", pageHeroStates),
  entry("TextPage", "patterns", textPageStates),
  entry("DocsPage", "patterns", docsPageStates),
  entry("RecordHero", "patterns", recordHeroStates),
  entry("RelatedWaves", "patterns", relatedWavesStates),
  entry("SearchBox", "patterns", searchBoxStates),
  entry("SearchNone", "patterns", searchNoneStates),
  entry("SearchResults", "patterns", searchResultsStates),
  entry("SourceTile", "patterns", sourceTileStates),
  entry("SourceRow", "patterns", sourceRowStates),
  entry("SourceList", "patterns", sourceListStates),
  entry("SourceHeader", "patterns", sourceHeaderStates),
  entry("ScanHistory", "patterns", scanHistoryStates),
  entry("SourceEchoes", "patterns", sourceEchoesStates),
  entry("SourceMembers", "patterns", sourceMembersStates),
  entry("AboutComic", "patterns", aboutComicStates),
  entry("WaveHeight", "patterns", waveHeightStates),
  entry("IndependentSources", "patterns", independentSourcesStates),
  entry("WaveSteps", "patterns", waveStepsStates),
  entry("WhoDoesWhat", "patterns", whoDoesWhatStates),
  entry("RunYourOwn", "patterns", runYourOwnStates),
  entry("DataLinks", "patterns", dataLinksStates),
  entry("Footer", "patterns", footerStates),
  entry("SubscribeForm", "patterns", subscribeFormStates),
  entry("MailAnswer", "patterns", mailAnswerStates),
  entry("SubscriptionPrefs", "patterns", subscriptionPrefsStates),
  entry("Stamp", "patterns", stampStates),
  entry("TicketStub", "patterns", ticketStubStates),
  entry("TicketStubs", "patterns", ticketStubsStates),
  entry("TideTable", "patterns", tideTableStates),
  entry("TopicHeader", "patterns", topicHeaderStates),
  entry("VerdictMark", "patterns", verdictMarkStates),
  entry("VerdictMarks", "patterns", verdictMarksStates),
  entry("VerdictSteps", "patterns", verdictStepsStates),
  entry("WaveEchoes", "patterns", waveEchoesStates),
  entry("WaveField", "patterns", waveFieldStates),
  entry("WaveLife", "patterns", waveLifeStates),
  entry("WhatHappened", "patterns", whatHappenedStates),
  entry("WriterScores", "patterns", writerScoresStates),
  entry("DeskBar", "patterns", deskBarStates),
  entry("DeskTabs", "patterns", deskTabsStates),
  entry("DeskSetting", "patterns", deskSettingStates),
  entry("DeskMail", "patterns", deskMailStates),
  entry("DeskSetup", "patterns", deskSetupStates),
  entry("DeskSignIn", "patterns", deskSignInStates),
  entry("DeskRow", "patterns", deskRowStates),
  entry("DeskField", "patterns", deskFieldStates),
  entry("DeskList", "patterns", deskListStates),
  entry("DeskPreview", "patterns", deskPreviewStates),
];
