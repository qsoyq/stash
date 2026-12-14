# X 网页覆写的职责划分

2026-12-14 采用并实现。行为基线为 `d534e86`，运行检查和真机验收见 [X 维护与测试](../../tests/README.md)。

## 交付方式

保留 [x.stoverride](../../override/ad/x.stoverride) 的订阅路径和 [x.js](../../script/ad/x.js) 单文件交付。Stash 可直接执行主脚本，网页无需额外请求或打包。仅开启布局诊断时，由 Stash 在处理 HTML 时下载诊断器。

| 职责 | 入口 | 边界 |
| --- | --- | --- |
| 客户端 | `x.stoverride` | 参数、接口匹配、时间线过滤、CSP 策略和脚本来源 |
| Stash 响应 | `main`、`getXOptions`、`splitXOptions`、`removeAds` | 检查主机和类型，按需读取正文、解析参数、注入和完成响应 |
| 页面导航 | `subscribeXRoute` | 管理共享的 History 包装和 `popstate` 监听 |
| 布局和手势 | `removeAdsCode`、`nextScrollState` | 在页面节点可用后处理布局、滚动显隐和返回手势 |
| 媒体采集 | `observeXMediaResponses`、`createXMediaStore` | 读取接口、页面数据和图片，按帖子管理缓存 |
| 帖子与入口 | `createXMediaContext`、`watchXMedia`、`startVideoTools` | 判断归属、合并局部更新，维护入口、菜单和面板 |
| 文件保存 | `createXMediaSaver` | 管理下载、系统分享、取消和临时资源回收 |
| 诊断 | [layout-diagnostics.js](../../script/browser/layout-diagnostics.js) | 只在点击时生成报告，单独显示主脚本版本、开关和媒体状态 |

## 为什么保留两处页面入口

媒体需要在 X 发出首个请求之前开始采集，所以 `injectMedia` 把它放在 `head` 中的首个网页脚本之前。布局需要已存在的页面节点，所以在正文末尾启动。`pageCall` 将入口及其具名依赖一起序列化，页面函数只能使用传入的设置、辅助函数和浏览器 API。

旧版本中两个入口分别包装 History。先销毁媒体、再销毁布局会残留一层包装。现在第一个订阅者安装监听，最后一个退出时清理。只有网站仍在使用本脚本的包装时，才恢复原函数。即使路径没变，历史写入也会重置双击状态。

首页整行顶部导航、时间线标签和添加按钮继续由 `hide_top_nav` 一起控制。探索页和个人主页保留原有例外。底栏隐藏入口时，选中背景跟随实际按钮，避免原生按五等分定位造成偏移。

## 时间线规则

旧规则在首页遗漏了混排模块中的广告，其他页面也会漏掉模块追加和替换指令。现在两个 API 主机共用同一条广告规则。`hide_new_tweets_alert` 仍使用独立规则，页面的「显示 N 帖子」按钮另由 `hide_show_posts_prompt` 控制。

- `timelines` 只沿已知 GraphQL 容器找到 `instructions`，包括探索页的 `page_body.initial_timeline.timeline.timeline`。遇到时间线便交给 `feed`，不继续深入帖子正文、引用内容或无关的 `entries`。
- `feed` 选择当前页面的推荐策略。`marked` 和 `organic` 检查广告 ID、推广元数据和组件名，兼容新旧字段。首页专用推荐项不扩展到其他页面。
- `instruction` 按指令类型处理新增、追加、替换、置顶和对话线程。`clean` 保留混排模块中的普通子项。仅当过滤删空原来非空的模块或追加项时才丢弃该项。替换指令依据新条目判断，禁止只删除 `entry` 而留下空指令。保留合法的游标替换、未知指令和其余条目顺序。

新增接口时，先以脱敏样本确认操作名、到达 `instructions` 的路径和实际字段。用 [x-rewrites.cjs](../../tests/x-rewrites.cjs) 同时检查命中、误删、开关关闭和重复执行。

## 媒体更新与缓存

旧版本中修改一处无关文字会触发全页视频和图片查询。现在初次加载、切换路径和恢复页面时允许全量检查，日常按帖子合并变化。跟踪候选帖子链接，接口数据晚到时只重新判断相关区域。显式点击诊断按钮仍会读取当前页面。

接口、页面脚本和 DOM 图片经过同一缓存写入逻辑。视频和图片各保留最多 200 个帖子的记录，避开打开面板、分享菜单或下载中的帖子。旧版本只在接口采集后清理缓存，连续替换五批各 45 个 DOM 图片帖时可留下 225 个帖子。[x-lifecycle.cjs](../../tests/x-lifecycle.cjs) 固化这一场景，并检查卸载后的入口数量、两种销毁顺序和站点自己的 History 包装。

## 参数和诊断

现有 39 个参数中，37 个传给 Stash 脚本。`hide_new_tweets_alert` 只进入 jq，`csp_policy` 只进入响应头规则。新安装的 `video_save_method` 默认为 `system_share`，缺少该参数的旧覆写继续使用 `browser`。开发分支保持同样的默认值。

`scriptVersion` 标明主脚本版本，即使媒体工具关闭也可读取。`options` 只接收布尔值和有限数字。`videoTools.startup` 反映媒体启动情况。广告过滤的验证依据是实际请求与处理后的响应。日志不写 URL、查询参数、响应正文或原始异常消息。

测试共用 [x-helpers.js](../../tests/x-helpers.js) 模拟 Stash 注入环境，页面回归执行交付的 HTML。纯函数和需要控制窗口、动画时钟的用例从同一入口获得函数，避免依赖源码排列。
