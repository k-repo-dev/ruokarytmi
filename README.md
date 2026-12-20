# Ruokarytmi

## How it began

I worked as a personal trainer for years, and my clients kept telling me the same thing:
training was the manageable part, dieting was the hardest. Not because they didn't know
what to do, but because planning every meal to fit a calorie and macro target, week after
week, is a lot of work.

Ruokarytmi does that planning. You tell it your goal (lose, maintain or gain), it estimates
your daily energy use and sets your targets, then builds a week of meals that hit them,
with portions in grams and a shopping list for the week. Allergies and diets like vegan
are respected by the code itself, not left to chance.

The idea started as a feature I wished existed in grocery apps like K-Ruoka: meal plans
built around your own targets, turned straight into a shopping list. This is an
independent project and is not affiliated with Kesko or K-Ruoka.

It's also deliberate practice: I'm building it with AI assistance (Claude Code) to learn
TypeScript, React, Cloudflare Workers and how to plan and verify a larger project. A full
README follows when the app is done.

## Development

Needs Node 26 (see `.nvmrc`) and pnpm (version pinned in `package.json`).

```sh
pnpm install
git config core.hooksPath .githooks   # once per clone: enables the pre-commit check
pnpm check                            # format, lint, typecheck and test
```

Decisions referenced in the issues (E9, P4, …) are listed in
[docs/decisions.md](docs/decisions.md).

## License

[MIT](LICENSE)
