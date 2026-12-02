---
name: ui-ux-pro-max-catalog
description: 按需检索固定版本的设计风格、产品场景、布局、配色、字体、图表和 UX 元数据。
---

# UI/UX Pro Max 可检索资料

本资料来自 Next Level Builder 的 UI/UX Pro Max，固定提交 `8dcc92c1970fa40d204dcdcce42bda9862371501`，MIT 许可。它提供候选建议，不是实现依赖，也不能代替设计师判断、用户确认或对实际组件与许可的验证。

`data/phosphor-icons-upstream.json` 及 `data/icons.csv` 使用了 Phosphor 的图标元数据。[Phosphor Core 2.1.1 发布包](https://registry.npmjs.org/@phosphor-icons/core/-/core-2.1.1.tgz)内的版权声明和 MIT 许可随本目录分发，见 [PHOSPHOR-LICENSE.txt](PHOSPHOR-LICENSE.txt)。

设计师需要多场景素材时，使用当前视觉任务及租约，通过 Router 的 `plan_visual` 动作调用 `design-catalog-query.mjs query <run-dir> <job-id> <lease-token> <domain> <query> [original-intent]`。支持 `style`、`product`、`landing`、`color`、`typography`、`chart`、`ux`。查询只返回候选文件及哈希；如需将结果发送给角色，再通过同一动作调用 `agent-runtime.mjs skill <run-dir> <job-id> visual <lease-token> ui-ux-pro-max-catalog <result-sha256>`，由现有机制预留预算并登记读取回执。角色须在结果中记录采用或不采用及理由；不得把候选资料当作已安装或已实现的组件。

遵循用户要求、产品方案、现有项目事实与必选 `taste-skill`；当建议冲突时由设计师判断并说明。不要对每个任务强制查询；保留少量相关候选，并核验实际来源、状态、版本、许可和工程可用性。

资料主要使用英文索引。设计师应依据产品任务与原始描述提炼简短英文检索词，保留原意；可用 `original-intent` 记录原始需求，不能声称系统自动翻译。返回 `no-results` 时不加载、不宣称采用，可调整关键词或选择其他适用来源；不得无限重复查询。检索词与原意的匹配仍由设计师核对。
