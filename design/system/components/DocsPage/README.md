文档站的页面（ADR 0028，2026-12-13 修订）：开源文档站常见的三栏布局。Grant 在 2026-12-13 从候选稿里选定（方案 A 为骨架，加 Tide Paper 的元素）。`mockup-desktop.png` 和 `mockup-phone.png` 是候选稿，不是像素级定稿。

- 左栏：全部页面，按组列出（开始、读者指南、自部署、运营、参考）。组名用 `label`、`ink-2`、加粗；页面名用 `small`。当前页 `tint` 底，左边一条 `rule-heavy` 的 `blue` 线，加粗。宽 256px（`DOCS_PAGE.nav`）。
- 中栏：组名（`label`、`red`，像站点的栏目名），标题（桌面 `headline-2`，手机 `headline-3`），一句摘要（`lead-body`、`ink-2`），更新日期（`small`、`ink-2`），然后每节一个标题（`clip-headline`）在正文上面。正文和 `TextPage` 相同。最后是上一页和下一页两个 `rule-thin` `ink` 描边的方块。
- 右栏：「本页内容」，每节一个链接，`small`、`ink-2`，左边一条 `hair` 细线。宽 224px（`DOCS_PAGE.toc`）。
- 左右两栏在正文滚动时留在视野里，比窗口长时各自滚动。
- 宽度：1200px（`THREE_COLUMNS_FROM`）以上三栏；960px 到 1200px 两栏，「本页内容」折叠在正文上方；960px 以下一栏，「全部页面」和「本页内容」都折叠在正文上方。折叠不需要 JavaScript。
- 页首是站点的 `bar` 刊头（一行：标志、名称、语言、主题）。
- 首页（`mockup-home.png`）：标题下先是「从哪里开始」，每个入口一张卡片（页面名用 `blue` 加粗，下面一行摘要用 `small`、`ink-2`，`rule-thin` `hair` 描边），手机一列，960px 以上两列。然后是正文：三种运行方式的对照表，和各部分怎么连起来。
- 部署页（`mockup-steps.png`，候选稿 B，取它的步骤条）：小节标题带编号（「1. 获取代码并登录」）时，标题下有一行步骤链接，每个是 `ink` 底 `paper` 字的粗体编号加名称（`small`），`rule-thin` `hair` 描边，至少一个控件高。
- 代码块上方有一条同框的工具条，右端是复制按钮（`CopyLink`）。提示框：`tint` 底，左边一条 `rule-heavy` 线，普通提示 `blue`，警告 `sun`。
- 搜索：左栏顶部一个搜索框（手机上在「全部页面」上方），`rule-thin` `ink` 描边的输入框加一个次要按钮。搜索是一个页面（`/search?q=`），结果每条是页面名（`blue` 加粗）›小节名，下面一行正文摘要（`small`、`ink-2`），命中的词用 `sun` 底标出。
- 右栏「本页内容」跟随滚动：正在读的小节那一条加粗、`ink`，左边 `rule-heavy` 的 `blue` 线。
