/**
 * Launch source list (M0-07). One entry per fetch group: what a scan needs,
 * and the category, descriptions and member names the site shows (#324).
 *
 * Independent sources are counted per participant (invariant 3, #658): one
 * publisher, company or community counts once across all fetch groups. Each
 * group names how its echoes are keyed (`participant`); a wave needs echoes
 * from at least `waveThreshold` participants.
 *
 * Only sources that are free and uncontested to read are listed. Left out on
 * purpose, see `SKIPPED_GROUPS`. Spike 2 (docs/spikes/m0.md) probed every
 * `probeUrl` from a home network and from Workers egress; all groups are kept
 * for launch, `google_news` despite intermittent 503s from Workers.
 */

import type { GroupLabels, Language, SourceCategory } from "@bd/contracts";
import type { ParticipantRule } from "@bd/core";

export type SourceTier = "first_hand" | "relaying";

/** One feed of a bundle group: the name the site shows, beside the URL a scan fetches. */
export interface SourceMember {
  name: string;
  url: string;
}

export interface LaunchGroup {
  id: string;
  name: string;
  /** first_hand: where things appear first. relaying: where they spread. */
  tier: SourceTier;
  /**
   * radar's labels (ADR 0038): where the group sits in a story's spread,
   * the kind of voice it is, and its role, the default that the
   * `groupRoles` setting overrides. `launch-groups.test.ts` holds them to
   * `tier`, `datedByPublication` and `groupRoles`.
   */
  radar: GroupLabels;
  /**
   * True for bundles: a group of several feeds. Counting is by participant
   * (`participant`, #658), so a bundle of one company's feeds is one source
   * and a bundle of outlets is one per outlet.
   */
  countsAsOne: boolean;
  /** 0 = every run. 1440 = at most once a day. */
  minIntervalMinutes: number;
  /** One representative URL, used by the reachability probe. */
  probeUrl: string;
  /** The feeds of a bundle group. A group without them has one member, itself. */
  members?: readonly SourceMember[];
  /**
   * How its echoes are keyed as participants (`participantOf` in
   * `@bd/core`, invariant 3, #658). Left out: by the URL's domain.
   */
  participant?: ParticipantRule;
  /**
   * False when its items' date is when the thing was made (a repository, a
   * model, an app), not when it was published, so the date says nothing
   * about news being old: `staleHours` never applies to it (#655).
   * Left out: the date is a publication date.
   */
  datedByPublication?: false;
}

/** What a scan needs, and the facts the site shows (ADR 0021, section 1). */
export interface ListedGroup extends LaunchGroup {
  category: SourceCategory;
  /** A number in it is the group's member count (`launch-groups.test.ts`). */
  description: Readonly<Record<Language, string>>;
}

export const LAUNCH_GROUPS: readonly ListedGroup[] = [
  {
    id: "official_blogs",
    participant: "owner",
    name: "Official blogs",
    tier: "first_hand",
    radar: { tier: "source", kind: "official", role: "editorial" },
    category: "lab_blog",
    description: {
      en: "17 feeds from labs and engineering teams, one source per company",
      zh: "17 个实验室与工程团队的订阅源，每家公司算一个来源",
      "zh-Hant": "17 個實驗室與工程團隊的訂閱源，每家公司算一個來源",
      ja: "研究所と開発チームの 17 フィード、会社ごとに一つの情報源として数える",
    },
    countsAsOne: true,
    minIntervalMinutes: 0,
    probeUrl: "https://openai.com/news/rss.xml",
    members: [
      { name: "OpenAI news", url: "https://openai.com/news/rss.xml" },
      { name: "Google DeepMind blog", url: "https://deepmind.google/blog/rss.xml" },
      { name: "Google Research blog", url: "https://research.google/blog/rss/" },
      { name: "Hugging Face blog", url: "https://huggingface.co/blog/feed.xml" },
      { name: "Mistral AI news", url: "https://mistral.ai/news/rss" },
      { name: "NVIDIA blog", url: "https://blogs.nvidia.com/feed/" },
      {
        name: "AWS machine learning blog",
        url: "https://aws.amazon.com/blogs/machine-learning/feed/",
      },
      { name: "GitHub blog, AI and ML", url: "https://github.blog/ai-and-ml/feed/" },
      { name: "Microsoft Research", url: "https://www.microsoft.com/en-us/research/feed/" },
      { name: "BAIR blog", url: "https://bair.berkeley.edu/blog/feed.xml" },
      { name: "LangChain blog", url: "https://blog.langchain.com/rss.xml" },
      { name: "The Keyword", url: "https://blog.google/rss/" },
      { name: "Ollama blog", url: "https://ollama.com/blog/rss.xml" },
      { name: "Databricks blog", url: "https://www.databricks.com/feed" },
      { name: "Cloudflare blog", url: "https://blog.cloudflare.com/rss/" },
      { name: "GitHub changelog", url: "https://github.blog/changelog/feed/" },
      { name: "Mozilla blog", url: "https://blog.mozilla.org/en/feed/" },
    ],
  },
  {
    id: "github",
    name: "GitHub breakout repositories",
    tier: "first_hand",
    radar: { tier: "source", kind: "hub", role: "editorial" },
    category: "code_host",
    description: {
      en: "Repositories gaining stars fast",
      zh: "星标快速上涨的仓库",
      "zh-Hant": "星標快速上漲的倉庫",
      ja: "スターが急増しているリポジトリ",
    },
    countsAsOne: false,
    minIntervalMinutes: 0,
    probeUrl: "https://api.github.com/search/repositories?q=stars:%3E500&sort=updated&per_page=1",
    datedByPublication: false,
  },
  {
    id: "hackernews",
    participant: "community",
    name: "Hacker News front page and Show HN",
    tier: "first_hand",
    radar: { tier: "source", kind: "community", role: "editorial" },
    category: "forum",
    description: {
      en: "Front page and Show HN, counted as one",
      zh: "首页与 Show HN，算作一个来源",
      "zh-Hant": "首頁與 Show HN，算作一個來源",
      ja: "トップページと Show HN、一つの情報源として数える",
    },
    countsAsOne: true,
    minIntervalMinutes: 0,
    probeUrl: "https://hn.algolia.com/api/v1/search?tags=front_page&hitsPerPage=1",
    members: [
      {
        name: "Front page",
        url: "https://hn.algolia.com/api/v1/search?tags=front_page&hitsPerPage=30",
      },
      { name: "Show HN", url: "https://hn.algolia.com/api/v1/search?tags=show_hn&hitsPerPage=30" },
    ],
  },
  {
    id: "huggingface",
    name: "Hugging Face trending models",
    tier: "first_hand",
    radar: { tier: "source", kind: "hub", role: "editorial" },
    category: "model_hub",
    description: {
      en: "Models on the trending list",
      zh: "趋势榜上的模型",
      "zh-Hant": "趨勢榜上的模型",
      ja: "トレンド入りしたモデル",
    },
    countsAsOne: false,
    minIntervalMinutes: 0,
    probeUrl: "https://huggingface.co/api/models?sort=trendingScore&direction=-1&limit=1",
    datedByPublication: false,
  },
  {
    id: "hf_spaces",
    name: "Hugging Face trending Spaces",
    tier: "first_hand",
    radar: { tier: "source", kind: "hub", role: "editorial" },
    category: "model_hub",
    description: {
      en: "Spaces on the trending list",
      zh: "趋势榜上的 Spaces",
      "zh-Hant": "趨勢榜上的 Spaces",
      ja: "トレンド入りした Spaces",
    },
    countsAsOne: false,
    minIntervalMinutes: 0,
    probeUrl: "https://huggingface.co/api/spaces?sort=trendingScore&direction=-1&limit=1",
    datedByPublication: false,
  },
  {
    id: "openrouter",
    name: "OpenRouter new models",
    tier: "first_hand",
    radar: { tier: "source", kind: "hub", role: "editorial" },
    category: "model_hub",
    description: {
      en: "Models newly listed",
      zh: "新上架的模型",
      "zh-Hant": "新上架的模型",
      ja: "新しく掲載されたモデル",
    },
    countsAsOne: false,
    minIntervalMinutes: 0,
    probeUrl: "https://openrouter.ai/api/v1/models",
    datedByPublication: false,
  },
  {
    id: "arxiv",
    name: "arXiv cs.AI, cs.CL, cs.LG",
    tier: "first_hand",
    radar: { tier: "source", kind: "official", role: "editorial" },
    category: "papers",
    description: {
      en: "Newest submissions in cs.AI, cs.CL and cs.LG",
      zh: "cs.AI、cs.CL、cs.LG 的最新投稿",
      "zh-Hant": "cs.AI、cs.CL、cs.LG 的最新投稿",
      ja: "cs.AI、cs.CL、cs.LG の新着論文",
    },
    countsAsOne: false,
    minIntervalMinutes: 1440,
    probeUrl: "https://export.arxiv.org/api/query?search_query=cat:cs.AI&max_results=1",
  },
  {
    id: "daily_papers",
    name: "Hugging Face Daily Papers",
    tier: "first_hand",
    radar: { tier: "source", kind: "community", role: "editorial" },
    category: "papers",
    description: {
      en: "The day's featured papers",
      zh: "当日精选论文",
      "zh-Hant": "當日精選論文",
      ja: "その日の注目論文",
    },
    countsAsOne: false,
    minIntervalMinutes: 1440,
    probeUrl: "https://huggingface.co/api/daily_papers?limit=1",
  },
  {
    id: "producthunt",
    name: "Product Hunt public feed",
    tier: "first_hand",
    radar: { tier: "source", kind: "community", role: "editorial" },
    category: "launches",
    description: {
      en: "Newly launched products",
      zh: "新发布的产品",
      "zh-Hant": "新發布的產品",
      ja: "新しく公開されたプロダクト",
    },
    countsAsOne: false,
    minIntervalMinutes: 0,
    probeUrl: "https://www.producthunt.com/feed",
  },
  {
    id: "gh_releases",
    name: "GitHub releases watch list",
    tier: "first_hand",
    radar: { tier: "source", kind: "official", role: "editorial" },
    category: "code_host",
    description: {
      en: "Releases of 3 watched repositories, counted as one",
      zh: "3 个关注仓库的版本发布，算作一个来源",
      "zh-Hant": "3 個關注倉庫的版本發布，算作一個來源",
      ja: "注目する 3 リポジトリのリリース、一つの情報源として数える",
    },
    countsAsOne: true,
    minIntervalMinutes: 0,
    probeUrl: "https://github.com/ggml-org/llama.cpp/releases.atom",
    members: [
      { name: "llama.cpp", url: "https://github.com/ggml-org/llama.cpp/releases.atom" },
      { name: "vLLM", url: "https://github.com/vllm-project/vllm/releases.atom" },
      { name: "Claude Code", url: "https://github.com/anthropics/claude-code/releases.atom" },
    ],
  },
  {
    id: "federal_register",
    name: "US Federal Register",
    tier: "first_hand",
    radar: { tier: "source", kind: "official", role: "editorial" },
    category: "government",
    description: {
      en: "Newest documents that mention artificial intelligence",
      zh: "提及人工智能的最新文件",
      "zh-Hant": "提及人工智慧的最新檔案",
      ja: "人工知能に言及する最新の文書",
    },
    countsAsOne: false,
    minIntervalMinutes: 1440,
    probeUrl: "https://www.federalregister.gov/api/v1/documents.json?per_page=1",
  },
  {
    id: "bluesky",
    participant: "bluesky",
    name: "Bluesky key accounts",
    tier: "first_hand",
    radar: { tier: "source", kind: "social", role: "editorial" },
    category: "key_accounts",
    description: {
      en: "7 accounts",
      zh: "7 个账号",
      "zh-Hant": "7 個賬號",
      ja: "7 アカウント",
    },
    countsAsOne: true,
    minIntervalMinutes: 0,
    probeUrl: "https://bsky.app/profile/simonwillison.net/rss",
    members: [
      { name: "simonwillison.net", url: "https://bsky.app/profile/simonwillison.net/rss" },
      { name: "karpathy.bsky.social", url: "https://bsky.app/profile/karpathy.bsky.social/rss" },
      { name: "gdb.bsky.social", url: "https://bsky.app/profile/gdb.bsky.social/rss" },
      { name: "techcrunch.com", url: "https://bsky.app/profile/techcrunch.com/rss" },
      { name: "theverge.com", url: "https://bsky.app/profile/theverge.com/rss" },
      { name: "wired.com", url: "https://bsky.app/profile/wired.com/rss" },
      { name: "arstechnica.com", url: "https://bsky.app/profile/arstechnica.com/rss" },
    ],
  },
  {
    id: "tech_media",
    name: "Tech media and independent authors",
    tier: "relaying",
    radar: { tier: "diffusion", kind: "media", role: "editorial" },
    category: "press",
    description: {
      en: "16 outlets, one source per outlet",
      zh: "16 家媒体，每家算一个来源",
      "zh-Hant": "16 家媒體，每家算一個來源",
      ja: "16 媒体、媒体ごとに一つの情報源として数える",
    },
    countsAsOne: true,
    minIntervalMinutes: 0,
    probeUrl: "https://techcrunch.com/category/artificial-intelligence/feed/",
    members: [
      {
        name: "TechCrunch, AI",
        url: "https://techcrunch.com/category/artificial-intelligence/feed/",
      },
      {
        name: "The Verge, AI",
        url: "https://www.theverge.com/rss/ai-artificial-intelligence/index.xml",
      },
      { name: "Ars Technica, AI", url: "https://arstechnica.com/ai/feed/" },
      {
        name: "MIT Technology Review, AI",
        url: "https://www.technologyreview.com/topic/artificial-intelligence/feed",
      },
      { name: "The Decoder", url: "https://the-decoder.com/feed/" },
      { name: "Simon Willison's Weblog", url: "https://simonwillison.net/atom/everything/" },
      { name: "Import AI", url: "https://importai.substack.com/feed" },
      { name: "Latent Space", url: "https://www.latent.space/feed" },
      { name: "Interconnects", url: "https://www.interconnects.ai/feed" },
      { name: "Sebastian Raschka's magazine", url: "https://magazine.sebastianraschka.com/feed" },
      { name: "Dwarkesh", url: "https://www.dwarkesh.com/feed" },
      { name: "SemiAnalysis", url: "https://semianalysis.substack.com/feed" },
      { name: "One Useful Thing", url: "https://www.oneusefulthing.org/feed" },
      { name: "Platformer", url: "https://www.platformer.news/feed" },
      { name: "Y Combinator blog", url: "https://www.ycombinator.com/blog/feed" },
      { name: "LessWrong", url: "https://www.lesswrong.com/feed.xml" },
    ],
  },
  {
    id: "devto",
    participant: "community",
    name: "DEV.to top posts",
    tier: "relaying",
    radar: { tier: "diffusion", kind: "community", role: "editorial" },
    category: "forum",
    description: {
      en: "Top posts of the day",
      zh: "当日热门文章",
      "zh-Hant": "當日熱門文章",
      ja: "その日の人気記事",
    },
    countsAsOne: false,
    minIntervalMinutes: 0,
    probeUrl: "https://dev.to/api/articles?top=1&per_page=1",
  },
  {
    id: "lobsters",
    participant: "community",
    name: "Lobsters hottest",
    tier: "relaying",
    radar: { tier: "diffusion", kind: "community", role: "editorial" },
    category: "forum",
    description: {
      en: "Hottest stories",
      zh: "最热门的帖子",
      "zh-Hant": "最熱門的帖子",
      ja: "人気の投稿",
    },
    countsAsOne: false,
    minIntervalMinutes: 0,
    probeUrl: "https://lobste.rs/hottest.json",
  },
  {
    id: "stackexchange",
    name: "Stack Exchange hot questions",
    tier: "relaying",
    radar: { tier: "diffusion", kind: "community", role: "signal" },
    category: "forum",
    description: {
      en: "Hot questions across the network",
      zh: "全站热门问题",
      "zh-Hant": "全站熱門問題",
      ja: "ネットワーク全体の人気の質問",
    },
    countsAsOne: false,
    minIntervalMinutes: 0,
    probeUrl: "https://stackexchange.com/feeds/questions",
  },
  {
    id: "mastodon",
    name: "Mastodon trending links",
    tier: "relaying",
    radar: { tier: "diffusion", kind: "social", role: "signal" },
    category: "forum",
    description: {
      en: "Links trending on mastodon.social",
      zh: "mastodon.social 上的热门链接",
      "zh-Hant": "mastodon.social 上的熱門連結",
      ja: "mastodon.social で話題のリンク",
    },
    countsAsOne: false,
    minIntervalMinutes: 0,
    probeUrl: "https://mastodon.social/api/v1/trends/links?limit=1",
  },
  {
    id: "wikipedia",
    name: "Wikipedia most read",
    tier: "relaying",
    radar: { tier: "diffusion", kind: "community", role: "signal" },
    category: "reference",
    description: {
      en: "The previous day's most read articles on English Wikipedia",
      zh: "英文维基百科前一天阅读最多的条目",
      "zh-Hant": "英文維基百科前一天閱讀最多的條目",
      ja: "英語版ウィキペディアで前日に最も読まれた記事",
    },
    countsAsOne: false,
    minIntervalMinutes: 1440,
    probeUrl:
      "https://wikimedia.org/api/rest_v1/metrics/pageviews/top/en.wikipedia/all-access/2026/11/19",
  },
  {
    id: "app_store",
    name: "App Store charts",
    tier: "relaying",
    radar: { tier: "diffusion", kind: "hub", role: "signal" },
    category: "charts",
    description: {
      en: "Top free apps in the United States",
      zh: "美国区免费应用排行榜",
      "zh-Hant": "美國區免費應用排行榜",
      ja: "米国の無料アプリランキング",
    },
    countsAsOne: false,
    minIntervalMinutes: 1440,
    probeUrl: "https://rss.marketingtools.apple.com/api/v2/us/apps/top-free/10/apps.json",
    datedByPublication: false,
  },
  {
    id: "google_news",
    participant: "outlet",
    name: "Google News, tech and AI topics",
    tier: "relaying",
    radar: { tier: "mainstream", kind: "media", role: "relay" },
    category: "search",
    description: {
      en: "A news search for AI",
      zh: "以“AI”搜索到的新闻",
      "zh-Hant": "以“AI”搜尋到的新聞",
      ja: "「AI」のニュース検索",
    },
    countsAsOne: false,
    minIntervalMinutes: 0,
    probeUrl: "https://news.google.com/rss/search?q=AI&hl=en-US&gl=US&ceid=US:en",
  },
];

/** Groups the previous version read that are not carried over, and why. */
export const SKIPPED_GROUPS: readonly { id: string; reason: string }[] = [
  { id: "x", reason: "Needs a paid API." },
  { id: "reddit", reason: "Reading without an approved API key is contested." },
  { id: "google_trends", reason: "No free official API. Verification uses Wikipedia pageviews." },
  { id: "civitai", reason: "Owner decision: too far from news." },
  { id: "sitemaps", reason: "Owner decision: too far from news." },
  { id: "show_hn", reason: "Merged into hackernews so one post cannot count as two sources." },
];
