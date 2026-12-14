/**
 * `@bd/ui/patterns` (ADR 0020, section 3): the Tide Paper parts, one folder
 * per `design/system/components/<Name>`.
 */
export { AboutComic, type AboutComicProps, type AboutPanel } from "./AboutComic/AboutComic.tsx";
export {
  BACK_ISSUES_ID,
  type BackIssue,
  BackIssues,
  type BackIssuesProps,
} from "./BackIssues/BackIssues.tsx";
export { Band, type BandProps } from "./Band/Band.tsx";
export {
  BeatCard,
  type BeatCardBoard,
  type BeatCardFigure,
  type BeatCardProps,
  type BeatCardWave,
} from "./BeatCard/BeatCard.tsx";
export { BeatDirectory, type BeatDirectoryProps } from "./BeatDirectory/BeatDirectory.tsx";
export { BeatTile, type BeatTileProps } from "./BeatTile/BeatTile.tsx";
export { CHANGE_KINDS, ChangeRow, type ChangeRowProps } from "./ChangeRow/ChangeRow.tsx";
export {
  ChangeRows,
  type ChangeRowsItem,
  type ChangeRowsProps,
  type ChangeRun,
} from "./ChangeRows/ChangeRows.tsx";
export {
  AD_VARIANTS,
  type AdVariant,
  ClassifiedAd,
  type ClassifiedAdProps,
} from "./ClassifiedAd/ClassifiedAd.tsx";
export {
  type ClassifiedEcho,
  Classifieds,
  type ClassifiedsProps,
} from "./Classifieds/Classifieds.tsx";
export { Clipping, type ClippingProps } from "./Clipping/Clipping.tsx";
export { Clippings, type ClippingsItem, type ClippingsProps } from "./Clippings/Clippings.tsx";
export {
  type ConsentBarProps,
  default as ConsentBar,
} from "./ConsentBar/ConsentBar.island.tsx";
export { CHOICE_HREF } from "./ConsentBar/consent.ts";
export { type DataLink, DataLinks, type DataLinksProps } from "./DataLinks/DataLinks.tsx";
export { DateStrip, type DateStripProps } from "./DateStrip/DateStrip.tsx";
export { DeskBar, type DeskBarProps, type DeskLanguage } from "./DeskBar/DeskBar.tsx";
export { DeskField, type DeskFieldControl, type DeskFieldProps } from "./DeskField/DeskField.tsx";
export { DeskList, type DeskListItem, type DeskListProps } from "./DeskList/DeskList.tsx";
export {
  DeskMail,
  type DeskMailChoice,
  type DeskMailNotice,
  type DeskMailProps,
  type MailAddProps,
  type MailComposerAudience,
  type MailComposerProps,
  type MailComposerTemplate,
  type MailDraftValue,
} from "./DeskMail/DeskMail.tsx";
export { DeskPreview, type DeskPreviewProps } from "./DeskPreview/DeskPreview.tsx";
export { DeskRow, type DeskRowControl, type DeskRowProps } from "./DeskRow/DeskRow.tsx";
export {
  type DeskSettingOption,
  type DeskSettingProps,
  default as DeskSetting,
} from "./DeskSetting/DeskSetting.island.tsx";
export {
  DeskSetup,
  type DeskSetupProps,
  type DeskSetupState,
  DeskSetupStatus,
  type DeskSetupStep,
} from "./DeskSetup/DeskSetup.tsx";
export {
  DeskSignIn,
  type DeskSignInPassword,
  type DeskSignInProps,
  type DeskSignInText,
} from "./DeskSignIn/DeskSignIn.tsx";
export { type DeskTab, DeskTabs, type DeskTabsProps } from "./DeskTabs/DeskTabs.tsx";
export {
  type DocsGroup,
  type DocsLink,
  DocsPage,
  type DocsPageProps,
  type DocsResult,
} from "./DocsPage/DocsPage.tsx";
export {
  EchoStack,
  type EchoStackProps,
  echoStackLayers,
  MAX_LAYERS as ECHO_STACK_MAX_LAYERS,
  MIN_LAYERS as ECHO_STACK_MIN_LAYERS,
} from "./EchoStack/EchoStack.tsx";
export { EditionPaper, type EditionPaperProps } from "./EditionPaper/EditionPaper.tsx";
export { EmptyState, type EmptyStateProps } from "./EmptyState/EmptyState.tsx";
export { FadingNotices, type FadingNoticesProps } from "./FadingNotices/FadingNotices.tsx";
export {
  Footer,
  type FooterBeat,
  type FooterBeats,
  type FooterLink,
  type FooterProps,
  type FooterSubscribe,
} from "./Footer/Footer.tsx";
export {
  FULL_HEIGHT as HEADLINE_FULL_HEIGHT,
  Headline,
  type HeadlineLead,
  type HeadlineProps,
  type HeadlineStory,
  type HeadlineTier,
  headlineSize,
} from "./Headline/Headline.tsx";
export {
  IndependentSources,
  type IndependentSourcesProps,
  type SourceRole,
} from "./IndependentSources/IndependentSources.tsx";
export { default as Index, type IndexProps } from "./Index/Index.island.tsx";
export { IndexRow, type IndexRowProps } from "./IndexRow/IndexRow.tsx";
export { LandingCall, type LandingCallProps } from "./LandingCall/LandingCall.tsx";
export {
  LandingHero,
  type LandingHeroLink,
  type LandingHeroProps,
} from "./LandingHero/LandingHero.tsx";
export {
  type LanguageLink,
  LanguageMenu,
  type LanguageMenuProps,
} from "./LanguageMenu/LanguageMenu.tsx";
export { LatestChanges, type LatestChangesProps } from "./LatestChanges/LatestChanges.tsx";
export { Ledger, type LedgerProps, type LedgerRowProps } from "./Ledger/Ledger.tsx";
export {
  MailAnswer,
  type MailAnswerAction,
  type MailAnswerProps,
} from "./MailAnswer/MailAnswer.tsx";
export {
  BREAKER_POSES,
  type BreakerPose,
  DELTA_POSES,
  type DeltaPose,
  Mascot,
  type MascotProps,
} from "./Mascot/Mascot.tsx";
export {
  Masthead,
  type MastheadBeat,
  type MastheadBeats,
  type MastheadLink,
  type MastheadProps,
} from "./Masthead/Masthead.tsx";
export { NewsBox, type NewsBoxProps } from "./NewsBox/NewsBox.tsx";
export {
  NewsImage,
  type NewsImageProps,
  type NewsImageSource,
} from "./NewsImage/NewsImage.tsx";
export { Newsstand, type NewsstandProps } from "./Newsstand/Newsstand.tsx";
export {
  default as NextEdition,
  type NextEditionProps,
} from "./NextEdition/NextEdition.island.tsx";
export { NotFound, type NotFoundProps } from "./NotFound/NotFound.tsx";
export { PageHero, type PageHeroProps } from "./PageHero/PageHero.tsx";
export { RecordHero, type RecordHeroProps } from "./RecordHero/RecordHero.tsx";
export {
  type RelatedWave,
  RelatedWaves,
  type RelatedWavesProps,
} from "./RelatedWaves/RelatedWaves.tsx";
export { type RunWay, RunYourOwn, type RunYourOwnProps } from "./RunYourOwn/RunYourOwn.tsx";
export {
  SCANS_PER_ROW,
  ScanHistory,
  type ScanHistoryProps,
  type ScanResult,
} from "./ScanHistory/ScanHistory.tsx";
export { SearchBox, type SearchBoxProps } from "./SearchBox/SearchBox.tsx";
export { SearchNone, type SearchNoneProps } from "./SearchNone/SearchNone.tsx";
export {
  type MarkedText,
  type MarkRange,
  markedParts,
  type SearchEchoRow,
  SearchResults,
  type SearchResultsProps,
  type SearchRow,
  type SearchSection,
  type SearchSourceRow,
  type SearchWaveRow,
} from "./SearchResults/SearchResults.tsx";
export {
  type SourceEcho,
  SourceEchoes,
  type SourceEchoesProps,
} from "./SourceEchoes/SourceEchoes.tsx";
export {
  type SourceFigure,
  SourceHeader,
  type SourceHeaderProps,
} from "./SourceHeader/SourceHeader.tsx";
export {
  SourceList,
  type SourceListProps,
  type SourceListRow,
} from "./SourceList/SourceList.tsx";
export { SourceMembers, type SourceMembersProps } from "./SourceMembers/SourceMembers.tsx";
export { SourceRow, type SourceRowProps } from "./SourceRow/SourceRow.tsx";
export {
  kindOf,
  SOURCE_KINDS,
  type SourceKind,
  SourceTile,
  type SourceTileProps,
} from "./SourceTile/SourceTile.tsx";
export { STAMP_KINDS, Stamp, type StampKind, type StampProps } from "./Stamp/Stamp.tsx";
export {
  isEmailAddress,
  type SubscribeAnswer,
  SubscribeForm,
  type SubscribeFormProps,
  type SubscribeState,
} from "./SubscribeForm/SubscribeForm.tsx";
export {
  SubscriptionPrefs,
  type SubscriptionPrefsForm,
  type SubscriptionPrefsOption,
  type SubscriptionPrefsProps,
} from "./SubscriptionPrefs/SubscriptionPrefs.tsx";
export {
  type CodeKind,
  type CodePart,
  type TextBlock,
  type TextLine,
  TextPage,
  type TextPageProps,
  type TextPart,
  type TextSection,
  type TextTable,
} from "./TextPage/TextPage.tsx";
export { type StubText, TicketStub, type TicketStubProps } from "./TicketStub/TicketStub.tsx";
export { TicketStubs, type TicketStubsProps } from "./TicketStubs/TicketStubs.tsx";
export {
  type TideAxis,
  TideTable,
  type TideTableProps,
  type TideWave,
} from "./TideTable/TideTable.tsx";
export {
  MAX_DOTS as TOPIC_MAX_DOTS,
  type TopicCell,
  type TopicDots,
  TopicHeader,
  type TopicHeaderProps,
  type TopicNoteRun,
} from "./TopicHeader/TopicHeader.tsx";
export {
  MARK_KINDS,
  type MarkKind,
  VerdictMark,
  type VerdictMarkProps,
} from "./VerdictMark/VerdictMark.tsx";
export { VerdictMarks, type VerdictMarksProps } from "./VerdictMarks/VerdictMarks.tsx";
export { VerdictSteps, type VerdictStepsProps } from "./VerdictSteps/VerdictSteps.tsx";
export { WaveArt, type WaveArtProps } from "./WaveArt/WaveArt.tsx";
export { WaveEchoes, type WaveEchoesProps, type WaveEchoRow } from "./WaveEchoes/WaveEchoes.tsx";
export { WaveField, type WaveFieldProps } from "./WaveField/WaveField.tsx";
export { WaveHeight, type WaveHeightPart, type WaveHeightProps } from "./WaveHeight/WaveHeight.tsx";
export { type LifeSpan, lifeSpan, share as lifeShare } from "./WaveLife/life.ts";
export {
  type LifeEvent,
  type LifeLabel,
  type LifeTick,
  WaveLife,
  type WaveLifeProps,
} from "./WaveLife/WaveLife.tsx";
export { type WaveStep, WaveSteps, type WaveStepsProps } from "./WaveSteps/WaveSteps.tsx";
export {
  type PublishedSummary,
  type SummaryLabel,
  type SummaryLink,
  type SummaryNotice,
  type SummaryText,
  WhatHappened,
  type WhatHappenedProps,
} from "./WhatHappened/WhatHappened.tsx";
export { WhoDoesWhat, type WhoDoesWhatProps, type WhoSide } from "./WhoDoesWhat/WhoDoesWhat.tsx";
export { WriterScores, type WriterScoresProps } from "./WriterScores/WriterScores.tsx";
