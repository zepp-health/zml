# 给 AI Agent 的技能指引

ZML 提供一份面向 AI Agent 的技能指引，告诉它如何使用本库、如何把已有的 Zepp OS 小程序适配到 ZML。指引统一维护在英文 [`SKILL.md`](https://github.com/zepp-health/zml/blob/main/SKILL.md)，也可以通过 CLI `npx @zeppos/zml --skill` 输出。

## 把指引交给 Agent

把下面的链接发给你的 Agent，让它先阅读再写 ZML 代码：

```text
https://raw.githubusercontent.com/zepp-health/zml/main/SKILL.md
```

raw 链接稳定且返回纯 Markdown，Agent 可以直接抓取。内容包括：

- 各端入口（`BaseApp`、`BasePage`、`BaseSideService`）
- HTTP 请求、手表/伴生端双向通信、文件与设置
- 后台服务与支付
- 插件架构与生命周期清理
- 把已有应用适配到 ZML 的分步清单
- 示例应用索引

## 示例提示词

```text
先阅读 https://raw.githubusercontent.com/zepp-health/zml/main/SKILL.md，
然后按项目使用的 ZML 版本核对 zml.d.ts，并依照该指引为我的 Zepp OS 小程序实现[功能]。
```

## 本地方式

也可以通过 CLI 获取同一份指引（无需网络）：

```sh
npx @zeppos/zml --skill
```
