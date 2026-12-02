# Skill Activation Matrix

## 目的

定义不同任务阶段该启用哪些 skill，避免全量乱开。

## Intent / Baseline 阶段

- 默认启用：
  - `design-director`
- 可选启用：
  - `google-design-md`
  - `ui-ux-pro-max-skill`（仅在页面视觉方向需要提案时）
  - `impeccable`（仅在 Existing 视觉审计时）

## Plan 阶段

- 默认启用：
  - `design-director`
- 按需启用：
  - `google-design-md`
  - `ui-ux-pro-max-skill`
  - `impeccable`
  - `doc-coauthoring`（仅当用户未确认而提出调整时：提取自由反馈中的保留/删除/修改偏好，更新未确认工件；不增加确认点）

## Visual 阶段

- 默认启用：
  - `design-director`
  - `taste-skill`（必须加载到 UI Designer；具体规则按场景采用）
- 按需启用：
  - `google-design-md`
  - `impeccable`
  - `ui-ux-pro-max-skill`
  - `ui-ux-pro-max-catalog`（仅在需要场景样式候选时查询；由设计师判断）
  - `stitch-design`（高保真方向探索、同骨架变体、交互原型；仅在 Demo 确认后且用户选择使用时启用）
  - `better-icons`
  - `react-bits`
  - `motion-ai-kit`
  - `shadcn-ui-reference`

## Implement 阶段

- 默认启用：
  - `andrej-karpathy-skills`
- 按需启用：
  - `google-design-md`
  - `shadcn-ui-reference`

## Verify 阶段

- 默认启用：
  - `andrej-karpathy-skills`

- 按需启用：
  - `google-design-md`

## 强约束

- 产品结构未形成前，不启用动效类 skill
- Demo 未确认或用户未选择 Stitch 时，不启用 `stitch-design`
- `stitch-design` 输出不拥有 Gate 裁决权，也不得直接进入生产实现
- 未进入实现前，不把工程纪律 skill 当成主导视觉的能力
