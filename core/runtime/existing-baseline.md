# Existing Baseline 采集

Existing 基线必须同时读取“目标范围完整代码”和“真实前端展示”。先使用 `project-intake.mjs scan` 发现技术栈、入口、路由候选与项目声明的验证脚本；再使用 `existing-code-reference.mjs capture` 对本次迭代目标页面的入口、路由及其传递项目依赖闭包（组件、样式、模板、配置和本地调用代码）建立完整的、按文件哈希冻结的 run 内副本，并生成真实页面骨架。随后通过已运行项目的真实 URL 使用 `browser-capture.mjs capture` 采集截图和 DOM 证据。最后 `baseline-collector.mjs` 才将真实页面、代码入口和接口样本写入可验证的 `existing-baseline.json`，并校验项目代码、页面骨架和展示证据。它不加载与本次范围无关的整站代码，也不伪造截图、接口或运行结果。

扫描默认限制为 12000 个源文件、80 个入口和 160 个路由候选。`scanCoverage` 分别记录计数、限制及是否截断；源文件截断时，入口和路由计数仅为已扫描部分的下界。出现截断时宿主按 Router 指令以新授权调用 `project-intake.mjs expand <run-dir> <project-root>`，脚本将截断项限制加倍并重扫，直至完整。各限制最高为 1000000，达到上限仍截断则保留未验证状态，不能通过 Gate 1。选项 JSON 只接受 `maxSourceFiles`、`maxEntrypoints`、`maxRoutes`，作为 scan 命令最后一个参数传入，不新增用户确认。历史清单未记录此字段时维持原协议，不能据此宣称历史扫描完整。

发现阶段排除 `.worktrees` 和具有 `pyvenv.cfg` 标记的 Python 虚拟环境，并在清单的 `ignoredPaths` 中记录；`complete` 仅表示这些排除规则以内的扫描没有截断，不证明被排除内容已纳入项目。明确位于其他 worktree 的任务应以该 worktree 自身作为项目根目录。

目标代码引用解析相对静态导入、根 `tsconfig.json` 中声明的简单路径别名、常见 `.js` 到 TypeScript 源文件的映射、根 package 声明的单层 workspace 导出，以及根目录或 `public` 中的 HTML 脚本和样式；相关配置文件纳入冻结，变更时重建缓存。该静态解析不证明任意动态导入、嵌套配置继承、所有构建器别名或非常规 workspace 导出已覆盖；产品和前端角色须结合实际构建配置及运行页面核对，发现缺口时扩大目标引用并重采，不能仅凭 `complete` 宣称所有依赖均已验证。

HTML 和 CSS 中可静态定位的本地图片、媒体、字体等资源也纳入快照；根路径按目标入口所属应用及项目的 `public` 目录寻找。无法在本地定位的资源写入 `unresolvedResources`，可能是运行时资源或缺失文件，须结合实际页面核查，不能视为已验证；候选文件之后出现时 Router、浏览器基线采集和 Gate 校验会识别快照失效并要求重采，不能复用旧索引。Gate 2 后仅已获批准的实施目标按既有变更闭包处理。

新冻结的 Existing 基线在 `codeReference.resourceCoverage` 显示未定位数量及 `unverified`、`no-unresolved-detected` 或历史数据 `not-recorded`。Router 和 Gate 校验该状态与源码清单一致；`no-unresolved-detected` 只表示静态扫描未发现待核查项，不证明视觉素材均已加载或正确。产品、设计和前端角色应读取引用清单并针对本次范围核查，状态本身不增加用户确认。

新基线的 `resourceReviewProtocol` 要求实际运行的 `existing-baseline-analyst` 对每项未定位引用填写 `resourceReviews`，绑定代码引用、Existing 基线和变更范围，说明属于范围外还是仍需验证及其理由。范围外是专业判断，不是资源已加载的机器证明；范围内仍需验证的项进入验证包 `unverified`，不得通过 Gate 3。资源可定位后重采并重新复核。旧基线保持原协议，不补造历史角色意见。

对于范围内由运行时提供的同源资源，可在正式 `verify` 浏览器采集配置中增加 `resourceChecks`：每项填写源码 `source`、原始根路径 `reference`、现有 `screenId` 和元素 `selector`，并保留正式页面、视口和 `formalJourneys`。支持普通图片、图片或 `picture/source` 的静态 `srcset`、CSS 背景、同源脚本和样式表；字体、视频、跨域资源和其他无法观察的用途仍保持未验证。单一用途可省略 `kind`；同一引用有多种支持的用途时，每项必须明确 `kind`：`visible-image`、`responsive-img`、`responsive-source`、`background-image`、`loaded-script` 或 `loaded-stylesheet`。每种用途须覆盖每个正式采集屏幕，至少在一个屏幕实际验证；不适用项在 `resourceExemptions` 中填写相同来源、屏幕、选择器、具体理由，并在多用途时指定 `resourceKind`。浏览器核验不适用结论，不能用一类用途的证据代替另一类；存在无法检查的封闭 Shadow DOM、iframe 或扫描超限时保持未验证。响应式图片必须实际选中、解码且属于指定图片或其 `picture/source`；非选中候选在当前屏幕可核验为不适用，但不代表其他视口已验证。脚本和样式表须有浏览器成功加载记录和无重定向的同源复核；复核可能增加资源请求。结果绑定当前基线、分析师意见、实施登记、采集回执、截图及 DOM 哈希；输入变化后须重新核验。机器检查不代替专业判断，不证明图片内容、审美、脚本执行、元素未被遮挡或未采集状态。

响应式资源观察按 `picture` 的来源顺序和媒体条件判断当前使用的候选；带 `type` 的来源使用未连接页面的临时 `picture` 与内联数据探测当前浏览器类型选择，不请求网络；探测不可用时只有实际选中 URL 唯一归属对应候选才可验证。来源存在歧义或描述符无法确认时保持未验证。普通图片检查同时核对声明的 `src` 和实际 `currentSrc`；相同 URL 作为未选中回退来源时不能代替另一用途的观察。旧图片观察缺少来源选择协议时保留历史记录并重新采集，不自动撤销用户确认。

这两个脚本均只能使用 `collect_existing_baseline` 授权，经 Action Gateway 运行：

```text
node scripts/apex-router.mjs authorize <project-root> <run-id> <session-id> collect_existing_baseline
node scripts/apex-action.mjs run <project-root> <run-id> <session-id> <authorization-ref> collect_existing_baseline project-intake.mjs scan <run-dir> <project-root>
node scripts/apex-action.mjs run <project-root> <run-id> <session-id> <new-authorization-ref> collect_existing_baseline existing-code-reference.mjs capture <run-dir> <project-root> <baseline-input.json>
node scripts/apex-action.mjs run <project-root> <run-id> <session-id> <new-authorization-ref> collect_existing_baseline browser-capture.mjs capture <run-dir> <running-base-url> <browser-spec.json>
node scripts/apex-action.mjs run <project-root> <run-id> <session-id> <new-authorization-ref> collect_existing_baseline baseline-collector.mjs capture <run-dir> <baseline-input.json> [project-root]
```

每个会修改 run state 的调用都会使前一授权失效，因此每一步必须重新取得授权。完整快照存放在 `<run-dir>/code-reference/files/`，页面骨架存放在 `page-skeleton.json`；效果图的每个布局节点必须映射到真实骨架节点，并同时绑定二者哈希。源代码变更、快照不完整、骨架映射不全或视觉输入未绑定哈希时，不得生成正式效果图。

在 Gate 1 前，APEX 还必须基于客户需求和上述三类真实来源生成 `experience-strategy.json`：场景、主要用户、目标、信息架构、数据表达、前端功能拆解、视觉方向与反模式，并绑定代码树、骨架和展示证据哈希。任一引用或策略绑定缺失，Gate 1 无法通过，因而不得生成正式效果图。

对于 Gate 2 已通过后才升级、原代码引用缺少新依赖检查的 Existing 任务，Router 可在原确认、实施范围及原始快照完整时，使用快照重建受控临时副本执行依赖和资源检查；不得用已修改的正式文件冒充实施前源码。非目标文件必须仍与原快照一致，检查结果、范围和操作回执均须匹配且没有未解析项，才可继续正式验证；输入冲突、失效或未解决项保持阻断。已有同类检查运行时等待其结果，不重复派发。该静态检查不证明动态依赖或全部运行状态。
