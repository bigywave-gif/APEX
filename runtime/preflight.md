# APEX Preflight

## 目的

定义 `Codex -> APEX` 正式执行前必须先完成的轻量检查。

可执行入口为 `node scripts/preflight.mjs`；`npm run preflight` 是等价快捷方式。本检查不是安装器，也不是项目级工作流本身。它只负责回答三件事：

1. 当前宿主是否已发现 `APEX`
2. 当前宿主是否具备运行 APEX 的最小能力
3. 当前宿主是否已安装 APEX 所声明的关键增强层能力

轻量预检只运行本地依赖检查。输出中的 `hostHooks.trustStatus=not-checked` 表示 Hook 信任状态由实际 Codex 宿主判定。安装或变更 Hook 后，在桌面「设置 → Hooks」或 CLI 的 `/hooks` 中查看 APEX 的两项命令。已启用且已信任的 `PreToolUse` 用于工具调用前刷新旧会话，`Stop` 用于在 Router 要求继续时阻止回合提前结束。日常预检无需启动额外宿主或模型回合。

## 输入

- `manifest.yaml`
- `registry/required-capabilities.yaml`
- `registry/host-skill-dependencies.json`
- `registry/optional-capabilities.yaml`
- 当前宿主暴露出的 skill / plugin / tool 元信息
- `registry/assets/online-sources.yaml`（若任务可能进入 Visual）

## 输出

标准输出结构：

```text
APEX Preflight
host:
apex_root:
apex_version:
required:
optional:
missing:
next_action:
```

## 判定规则

### `ready`

- APEX 根目录可发现
- `manifest.yaml` 可读
- 必需能力全部满足
- 必需 Skill 的真实 `SKILL.md` 可读
- 带锁定哈希的必需 Skill 与登记的来源内容一致；同名或别名存在多个副本时优先选择哈希匹配的副本
- Node.js、Git 与 npm 可执行

### `ready-with-risks`

- 必需能力满足
- 可选增强能力存在缺失

### `blocked`

满足以下任一项：

- APEX 根目录不可发现
- `manifest.yaml` 不可读
- 缺少必需 skill
- 缺少必需宿主工具能力
- 当前目录与当前用户的唯一 APEX 主目录不一致

## 执行顺序

1. 检查 APEX 根目录是否存在
2. 检查 `manifest.yaml` 是否存在且入口有效
3. 加载必需能力清单
4. 读取宿主当前能力
5. 对比并输出判定
6. 若任务可能进入 Visual，检查在线素材注册表是否可读、类别是否完整、每个候选是否存在 resolver recipe
7. 若存在缺失项，先提示，再决定是否继续

## 强约束

- `Preflight` 不替代 APEX 主流程
- `Preflight` 不读取具体项目代码做产品判断
- `Preflight` 只检查宿主与 APEX 本体的可运行性
- `Preflight` 只验证在线素材注册表结构，不提前强制选择素材来源；实际依赖解析在 Visual 阶段按任务执行

Stitch 能力发现中的工具名称匹配仅是候选，不证明其图片参数、鉴权或副作用合同可用。当前 APEX 没有经过验证的原生 MCP 图片提交适配器；即使出现候选工具，`capabilities` 也将 `nativeImageSubmissionAvailable` 标为 `false`，并保留受控浏览器提交路线。图片输入状态为 `null` 表示尚未核验，不应将名称未匹配解释为服务肯定不支持，也不应将候选名称视为可直接提交的授权。
