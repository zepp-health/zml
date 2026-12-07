# Skill for AI agents

ZML ships a machine-readable skill guide that tells an AI agent how to use the
library and how to adapt an existing Zepp OS mini program to it. The guide is
maintained in one place, [`SKILL.md`](https://github.com/zepp-health/zml/blob/main/SKILL.md),
and is also printed by the CLI with `npx @zeppos/zml --skill`.

## Give the guide to your agent

Copy this URL into your agent conversation and ask it to read the skill before
writing ZML code:

```text
https://raw.githubusercontent.com/zepp-health/zml/main/SKILL.md
```

The raw URL is stable and returns plain Markdown, so the agent can fetch it
directly. It covers:

- host entry points (`BaseApp`, `BasePage`, `BaseSideService`)
- HTTP requests, watch/companion messaging, files and settings
- background services and payments
- plugin architecture and lifecycle cleanup
- a step-by-step checklist for adapting an existing app to ZML
- an index of the example apps

## Example prompt

```text
Read https://raw.githubusercontent.com/zepp-health/zml/main/SKILL.md first,
then check zml.d.ts for the installed ZML version and implement [feature]
in my Zepp OS mini program following that guide.
```

## CLI alternative

If you prefer a local copy, install the package and run:

```sh
npx @zeppos/zml --skill
```

This prints the same guide, with no network access required.
