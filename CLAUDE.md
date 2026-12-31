# Ruokarytmi

A meal planner for people who want to hit a calorie and macro target without planning every
meal by hand. A profile becomes daily kcal and macro targets; the planner builds a week of
meals from Finnish food data (Fineli) that hits them, with a shopping list. UI in fi, sv, en;
v1 keeps all data in the browser and runs at zero cost. Every decision the issues cite (E9,
P4, …) is in `docs/decisions.md`.

## Commands

Run from the repo root. Node version is pinned in `.nvmrc`; pnpm in `packageManager`.

```sh
pnpm install                 # install (asks first)
pnpm check                   # format:check + lint + typecheck + test: run before every commit
pnpm test                    # unit + property tests (Vitest) in all packages
pnpm --dir <pkg> test        # one package, e.g. pnpm --dir packages/core test
pnpm test:e2e                # Playwright end-to-end tests
pnpm lint                    # ESLint, zero warnings allowed
pnpm typecheck               # tsc --noEmit in every package
pnpm format                  # Prettier write (the edit hook already formats edited files)
pnpm build                   # build all packages
```

## Workflow

Follow the `issue-workflow` skill: lowest-numbered open issue labeled `ready`, one branch per
issue (`feature/` `fix/` `ci/` `docs/` `perf/`), implement with tests, run `pnpm check`,
commits prefixed with the branch name, PR body starting `Close #n.`, then stop for review.

## Layout

| Package           | Holds                                                         | May import               |
| ----------------- | ------------------------------------------------------------- | ------------------------ |
| `packages/core`   | Formulas, validation, solver, planner, shopping list          | nothing in the repo      |
| `packages/fooddb` | Fineli import, foods.json, ingredient catalog, recipe library | core (types and schemas) |
| `apps/web`        | The React app                                                 | core, fooddb             |
| `apps/api`        | The Workers API (AI recipes)                                  | core, fooddb             |

`packages/core` is pure logic with no data or I/O; all data files live in `packages/fooddb`.
`docs/decisions.md` is the decision log.

## Conventions

- TypeScript strict (see `tsconfig.base.json`); no `any`, no non-null `!` without a comment
  explaining why it is safe.
- Validate all untrusted data at the boundary with Zod (API responses, AI
  output, storage reads). Inside the boundary, trust the types.
- Pure functions in `packages/core`; side effects only in `apps/`.
- Minimal comments: public API docs (TSDoc) and tool directives only. Reasoning goes in the PR.
- Macros and kcal are always computed by code, never by the AI (D14).
- Allergies and diets are enforced in code (D8).
- Each issue lists its allowed dependencies; anything else needs asking first.

## Tests

- Unit tests next to the code: `foo.ts` → `foo.test.ts`.
- Property tests (`fast-check`) for invariants, e.g. "protein, fat and carbs add up to the kcal target within ±5 kcal" (E9).
  `fc.assert` returns a Promise: always `await fc.assert(...)` inside an `async` test.
- Prefer differential tests against a reference implementation: a mature LP solver for the own simplex (P4).
- Every bug fix starts with a failing test.
- Decided edge-case behaviour is listed here, so tests can check it:
  - Energy (#2): `bmrKcal` and `tdeeKcal` return full precision; only `targetKcal` rounds,
    to the nearest 10 with halves up (2625 → 2630, 2621.05 → 2620) (E10).
  - Energy (#2): `bmrKcal`, `tdeeKcal` and `targetKcal` don't validate their input or apply
    the deficit floor; #4 validates the profile before they are called.
  - Macros (#3): reference weight is body weight below BMI 30 and the BMI-25 weight from
    exactly BMI 30.
  - Macros (#3): protein and fat are rounded to whole grams first, halves up; carbs come from
    the rounded protein and fat, so 4P + 9F + 4C is within ±2 kcal of the target (E9d).
  - Macros (#3): `carbs_negative` when carbs from the rounded protein and fat are below 0 g; no
    clamping. Without the deficit floor this happens, e.g. female, 100, 130 cm, 50.6 kg,
    sedentary, −10%, 2.2 g/kg → 710 kcal. The "always ok" property lives in #4.
  - Profile (#4): ranges are inclusive (age 18–100 whole years, 130–230 cm, 35–250 kg,
    protein 1.6–2.2 g/kg). Errors are i18n keys `profile.<field>.<range|integer|invalid>`.
  - Profile (#4): a deficit is offered only if its rounded target is ≥ the floor (exactly on
    it counts: 1,350 for average, 60 y, 60 kg, 165 cm, sedentary, −10%). Maintenance and
    surpluses are always offered, even below the floor; pregnant or breastfeeding → `[0]`.
  - Profile (#4): `eligibility` flags are independent: each follows its own input.
  - Profile (#4): `parseDecimalInput` trims, takes `,` or `.`, accepts a trailing separator
    ("79," → 79) and returns null for signs, letters, a missing leading digit or two
    separators.
  - Transitions (#5): `from === to` → `[to]`; `gradual` steps 5 points a week (+10 → −10 gives
    `[5, 0, -5, -10]`).
  - Transitions (#5): `viaMaintenance` only when `from` and `to` are on opposite sides of 0
    (a 0 at either end falls back to `gradual`); then `maintenanceWeeks` (default 2) × 0, then
    `to` directly: +10 → −10 gives `[0, 0, -10]`. 0 maintenance weeks gives `[to]`.
  - Search (#7): foods whose Finnish (Fineli) name starts with "(ARC)" are never returned (76
    in release 20.0; `descript.txt` does not define the prefix).
  - Search (#7): ranking is word-start match first, then the shorter name, then the lower id;
    the default limit is 20; an empty or blank query returns nothing.
  - Search (#7): folding lower-cases and strips accents (ä→a, ö→o, å→a, é→e). `sentenceCase`
    keeps the tokens in its keep list as written (HK, VL, A+, D-VIT, vitamin letters, …) and
    writes UG as µg; brand names not on the list come out lower case.
  - Ingredients (#8): a `fineliId` must exist, not be "(ARC)", be a `FOOD` unless `allowDish`
    gives a reason, and have nutrients unless the ingredient is a staple (F12).
  - Ingredients (#8): a Fineli name with "WITHOUT SKIN", "WITHOUT SHELL", "KUORITTU" or
    "KUORETON" needs `allowPeeled` (F7b); EU-factor kcal must be within ±2% of Fineli's
    energy unless `energyNote` says why.
  - Ingredients (#8): the THL check fails only on vegan without `VEGAN` and vegetarian
    without `VEGAN`/`LACOVEGE`/`LACVEGE`, and only when the food has some THL flags; a food
    with an empty `specdiet` (cinnamon, 11184) never fails it (revised 25 Dec).
  - Ingredients (#8): tagging milk, eggs, gluten or soy where THL flags it free doesn't fail:
    over-tagging is the safe direction (oats are tagged gluten despite `GLUTFREE`).
  - Ingredients (#8): `packages/fooddb/ingredients-review.md`, which a test keeps up to date,
    lists the tags THL doesn't confirm: untagged allergens without a free-of flag, over-tagged
    allergens, untagged vegan/vegetarian THL confirms, and diet tags on a food with no flags.
  - Ingredients (#65): protein, fat and carbs per gram, as the planner uses them, are 0 or at least
    0.0001 g (lint rule `tiny-macro`), as in the day solver's property test.
  - Simplex (#9): `solveLp` throws only on malformed input (`checkLp`: lengths, non-finite
    numbers except an `Infinity` upper bound, unknown op, `lower > upper`, bad options);
    infeasible, unbounded and iteration-limited problems are statuses.
  - Simplex (#9): `maxIterations` counts pivots over both phases; the pivots that drive zero
    artificials out after phase 1 don't count. A problem is infeasible when phase 1 ends
    above `epsilon × max(1, largest rhs)`. A redundant equality row is kept, not an error.
  - Simplex (#65): it never pivots on a number of 1e-7 or less (`MIN_PIVOT`): that can be rounding
    error. `epsilon` (1e-9) is for reduced costs, ratios and infeasibility.
  - Recipes (#10): every ranged ingredient is an LP variable, whatever its role; the role is a
    label. A recipe needs at least one ranged protein or carb ingredient; keys are unique.
  - Recipes (#10): `recipeTags` includes to-taste ingredients' allergens. Grams are edible;
    a piece item counts pieces × piece grams × `ediblePct`/100; to-taste counts as 0.
  - Day LP (#10): the objective weighs deviation from target at protein 12/g, kcal 2/kcal,
    fat 12/g and carbs 4/g, plus 0.5 per gram from base (P3, revised 25 Dec); the hard ±5% kcal
    and ±10 g protein limits stay. Per kcal: protein 3 > kcal 2 > fat 1.33 > carbs 1.
  - Day LP (#10): fat outranks carbs because carbs are the remainder (E9), so carbs give way
    first. The mockup day hits 2,620 kcal, 176 g protein and 73 g fat; carbs land at ~296 g.
  - Day LP (#10): a missing or non-option piece count throws. Only an `infeasible` LP gives
    `infeasible`; `iterationLimit` or `unbounded` throws an Error naming the status.
  - Day LP (#65): an `optimal` answer more than 1e-6 outside the kcal or protein limits or an amount's
    range (`LIMIT_SLACK`) also gives `infeasible`, so the planner falls back to base amounts. A rare
    wrong `infeasible` is accepted; a wrong `ok` never is.
  - Rounding (#11): a piece combination is one pieces record per meal, so the same item in two
    meals varies independently. Up to 16 combinations are all solved and the lowest objective
    wins (first on a tie); above 16, each item takes its lower-middle option ([2, 3] → 2).
  - Rounding (#11): `roundToStep` rounds to 5 g, halves up (2.5 → 5, 7.4 → 5), clamped to the
    nearest multiple inside the range; a range with no multiple of 5 (12–12, 21–24) keeps the
    exact value, and repair never moves it.
  - Rounding (#11): repair runs at most 6 steps of ±5 g inside ranges; "worst violation" is the
    larger overshoot past tolerance as a share of it (5% of kcal, 10 g protein). The move must
    shrink it; the first best move wins a tie. `check` is final and inclusive at the limits.
  - Planner (#12): no recipe more than twice a week (picks earlier in the same day count); when
    a slot has no recipe left under the cap, the least-used eligible one is allowed. A slot
    with no eligible recipe is skipped; a day with none at all is a −100% gap.
  - Planner (#12): `WeekPlan.emptySlots` lists each skipped slot once, in `req.slots` order
    (two snacks → one "snack"), so the UI can explain the gap.
  - Planner (#12): an LP-infeasible attempt falls back to rounded, repaired base amounts with
    lower-middle pieces. "Closest" gap = smallest overshoot past tolerance as a share of it;
    the earliest attempt wins a tie.
  - Planner (#12): batch cooking pins day 1/3/5 dinners (exact grams and pieces) on days 2/4/6;
    pinned uses count toward the cap. Dates are `startDate` + 0–6 days in UTC; an invalid
    YYYY-MM-DD throws. `mulberry32(1)` starts 0.6270739405881613 (the reference output).
  - Swap (#13): meals are identified by index in the day. Locked, eaten and batch-linked
    (`batchWith`) meals enter the LP pinned and come back as the same object. A locked or eaten
    meal can't be swapped; a recipe outside the slot or the exclusions throws (D8).
  - Swap (#13): `swapCandidates` skips the current recipe and ignores the weekly variety cap. If
    any candidate is on target, only on-target ones (lowest objective first); else all by
    smallest gap. Swapping one meal of a batch pair unlinks both; the partner keeps its amounts.
  - Shopping (#14): the range includes both ends; `from` after `to` gives an empty list, an
    invalid date throws. Bought = edible grams × 100 / `ediblePct` + pieces × piece weight (as
    bought), rounded up to 10 g once per item (float noise within 1e-9 doesn't add a step).
  - Shopping (#14): staples go to `pantry` even when they have grams; a to-taste key also bought
    with an amount is only an item. Sections: produce, meatFish, dairyEggs, breadDry, frozen,
    other; empty sections and 0 g items are left out.
  - Library (#15): coverage counts vegan as vegetarian and every recipe as omnivore; "meat or
    fish" = not vegetarian. Kcal bounds are checked per slot kind a recipe lists, at every
    ranged minimum (smallest piece option) and every maximum.
  - Library (#15): a range passes if it holds a multiple of 5 g or is one whole number (12–12).
    The quality gate uses 4 slots, default protein, case D at maintenance (1,120 kcal).
  - Library (#57): each diet keeps at least 3 recipes per slot with any one allergen left out (lint
    rule `allergen-coverage`). Case A without gluten, and vegan without soy, must each be on target
    on ≥ 90% of days. The library fills every slot for any choice, so the empty-slots notice (#53)
    only shows for a plan already stored with an empty slot.
  - Catalog (#15): a Fineli food under 100% edible needs `nutrientBasis`; `asWeighed` divides
    its nutrients by the edible share (banana, eggs, apple, orange, pear, dates); potatoes are
    `edible`. A fully edible food may not have one.
  - Web (#16): the UI language is the saved one (`localStorage` `ruokarytmi.language`), else
    the first browser language that is fi, sv or en (region ignored: sv-FI → sv), else en;
    `<html lang>` follows it. Every locale has every key (unit test). A blocked `localStorage` counts
    as nothing saved; a choice then lasts for the visit (#63).
  - Web (#16): the top bar shows from 768 px (Tailwind `md`), the tab bar below; no route scrolls
    sideways in any language. e2e files are `apps/web/e2e/*.e2e.ts`; CI runs `desktop` and
    `phone`, e2e-all `firefox` and `webkit`.
  - Food data (#16): the browser imports only `packages/fooddb/data/foods-web.json` (the
    catalog's foods, under 200 KB). After a catalog change, regenerate it with the fooddb
    script `foods:web`, or a test fails.
  - Storage (#17): IndexedDB `ruokarytmi`, schema version 1; `MIGRATIONS[v]` takes v − 1 to v
    and every version has one. Single-record stores (profile, settings, phase) use the key
    `current`; plans by week start, weigh-ins by date, ticks by `[from, to, itemKey]`.
  - Storage (#17): `put` validates and throws on an invalid record (store and first issue named),
    writing nothing. A stored record failing its schema is skipped by `get` and `list` and
    reported; the notice shows once per session, also after a dismiss.
  - Storage (#17): the export is `{ app, schemaVersion, exportedAt, stores, unreadable }`: every
    store a list of readable records, `unreadable` the `{ store, key, value }` (raw value) of each
    record failing validation. Named `ruokarytmi-export-YYYY-MM-DD.json` by local date. Delete
    removes the database (other tabs' connections close for it) but keeps the language in
    `localStorage`.
  - Onboarding (#18): a readable saved profile marks onboarding as done. Without one every route
    goes to `/onboarding`; with one `/onboarding` goes to `/today`. The profile is saved last.
  - Onboarding (#18): under 18 blocks as soon as it is answered "no". Goal + pace map to −5/−10
    (lose), +5/+10 (gain), 0 (maintain, not sure); a direction with no allowed goal is disabled
    with its reason (pregnancy, or the deficit floor); a disabled card keeps full contrast.
  - Onboarding (#18): the phase schedule runs from `previousPhaseToGoal(recent)` to the goal in
    the chosen style; the style is asked only when the goal is more than 5 points from the start.
    Week 1's targets use `schedule[0]`, so they can differ from the panel's target for the goal.
  - Onboarding (#18): 3–5 slots: breakfast, lunch, dinner (each optional), then 0–2 snacks. The
    first plan starts on today's local date; the seed is random.
  - Today (#19): `?date=YYYY-MM-DD` picks the day, else today's local date; the plan with the
    latest week start that holds the date wins. A day no plan holds shows the empty state, whose
    button plans 7 days from that date. Previous and next show only for planned days.
  - Today (#19): eaten and locked meals are `PlanRecord.fixed[date]` indices. An eaten meal hides
    Swap and Lock; a locked one hides Swap. A swap always goes through `swapMealInWeek`.
  - Today (#19): ingredient notes: dry goods show "≈ X g cooked" (`cookedFactor`, to 10 g), gram
    items under 100% edible say "edible part", piece items show pieces × piece weight as bought.
  - Re-plan (#20): `replanWeek` keeps days before `fromDate`; a re-planned day keeps its eaten and
    locked meals exactly and, if it has any, its slots (other days take the new ones). A slot
    left with no recipe moves the kept indices; the returned `fixed` has the new ones.
  - Re-plan (#20): batch pairs stay by position (1→2, 3→4, 5→6); a kept or past first dinner
    still repeats on a re-planned partner, unless that day's dinner is kept. Other links into
    re-planned days go. From the first day with nothing kept, it equals `planWeek`.
  - Week (#20): shows the plan that holds today; New plan and the batch re-plan start at today.
    The grid shows from 1024 px (`lg`), day chips below. A gap card lists only what is outside
    the tolerance (both when on the edge). Toggling batch cooking saves it, then asks.
  - Shopping (#21): the range is `?from`/`?to` when the plan holding `from` has them, else today
    (or the plan's first day) to the plan's last day; with no plan holding today, the next plan
    to start. `to` before `from` becomes the last day. Rows sort by name in the UI language.
  - Shopping (#21): a tick belongs to its exact range (`[from, to, itemKey]`), so it survives a
    re-plan; ticks of items no longer listed are hidden. Under 100% edible, a row says
    "includes inedible parts (85% edible)" (fi "sis. syömäkelvottomat osat", sv "inkl. oätliga
    delar").
  - Shopping (#21): copied text is the title with dates (fi "ma 21.12.", sv "mån 21/12", en
    "Mon 21 Dec"), a blank line, each section as "- name amount", pieces as "2 kpl (380 g)",
    then the pantry lower-cased on one line. Ticks don't change it; Share sends the same text.
  - Progress (#22): `movingAverage7` gives one entry per weigh-in (that date and the 6 calendar days
    before), starting on the 7th day of tracking. `weeklyAverages` weeks start on Monday.
  - Progress (#22): `trendKgPerWeek` compares the latest average with the closest one at least 7 days
    older, scaled to 7 days; null when there is none. `tooFast` needs both of the last two weekly
    losses over 1%; exactly 1% is not.
  - Progress (#22): the weekly update runs when a plan that starts today is made and an earlier plan
    exists, at most once a day (`phase.lastUpdate`). The schedule always moves one week, however long
    the break; the weight changes only with ≥ 3 weigh-ins in the last 7 days (today included).
  - Progress (#22): a week's deficit that lands under the floor gives way to the nearest allowed goal
    (−10 → −5 → 0) in `weekTargets`; the saved goal and schedule stay, and Progress says why.
  - Progress (#22): within 0.25 kg/week of the expected rate counts as "about as estimated". The chart's
    All range is daily up to 30 days of tracking, then weekly; a weekly dot sits on its Monday.
  - Saved (#23, #26): new plans and re-plans pick library recipes only; saved ones go in as
    `keptRecipes`, for meals already planned. Swaps may also pick saved ones. A recipe with a planned
    meal today or later can't be removed. The detail shows base grams and lower-middle pieces.
  - Removed recipes (#26): a past meal whose recipe was removed shows "recipe removed" and hides Swap
    for that day; the shopping list keeps its amounts, without its to-taste items; batch cooking
    doesn't repeat it.
  - Re-plan (#23): exclusions win over kept meals (D8): a locked meal that no longer fits is unlocked
    and replaced, and a dinner that doesn't fit is not repeated by batch cooking. Eaten meals stay.
  - Settings (#23): profile, goal and food save separately. A save re-plans every plan with days left,
    from today, only when the targets, slots, exclusions or batch cooking changed.
  - Settings (#23): a new goal's schedule runs from this week's allowed goal and its first step applies
    now; the same goal and style change nothing. Pregnancy also sets the saved goal to 0, and turning
    it off doesn't bring the old goal back. An unedited weight keeps its full precision.
  - Empty slots (#53): the notice on Week lists the plan's `emptySlots`; Today's leaves out a slot the
    shown day still has a meal for. The food forms compute them live with `eligibleRecipes` on the
    library. When no slot has a recipe, it says the plan has no meals, not that others grow.
  - API (#24): checks run in this order: body over 4,096 bytes → 413, schema → 400, neuron guard or
    visitor limit → 429 `{ fallback: true }`. Only a request that passes is counted, before the AI
    call. If KV or `VISITOR_SECRET` fails, the answer is 429 without `X-Generations-Left`.
  - API (#24): a day is a UTC day, as for the free quotas. The guard refuses a call that would take
    the estimate above 9,000 neurons; the visitor then keeps the generation.
  - AI recipes (#25): before the ranges, one factor scales every amount but the to-taste ones, so the
    base portion is 600 kcal (breakfast, lunch, dinner) or 250 kcal (snack). The model gives only
    proportions; the prompt never mentions kcal (D14).
  - AI recipes (#25): a draft needs a `protein` or `carb` ingredient (honey counts, eggs don't), else
    `no_main_ingredient`; over 500 g of one ingredient after scaling, before rounding, is
    `portion_too_large`.
  - AI recipes (#25): code sets every range: base to 5 g (at least 5), ±50% rounded to 5 g; the role
    is the catalog's `role`. Eggs (`pieces`) become whole pieces: base 2 → `[1, 2, 3]`.
  - AI recipes (#25): the text scan matches whole words from `allergen-words.json` (`*` = any
    letters) after removing the `except` phrases, and covers the diet too: meat and fish for
    vegetarians, also milk, eggs and honey for vegans. When in doubt a word rejects the recipe.
  - AI recipes (#25): a generated recipe must fit the library's kcal bounds for its slot
    (`kcalRangeProblems`, #15). A free-from claim ("gluten-free") counts as naming the food, so it is
    never an `except` phrase.
  - AI recipes (#25): only the request's language is translated; the other keeps the English text.
    So a generated recipe whose name and `steps[lang]` equal the English ones is English, not machine
    translated: `textLanguage` gives "en", and it has no AI-translated label (#26).
  - AI recipes (#25): 0 g is only for `toTaste` ingredients; any other rejects the draft. A generation
    is a 200 with `{ recipe }`, or with `{ fallback: true }` after one retry; both count.
  - AI in the web app (#26): the first plan, "Plan the next 7 days" and New plan ask for recipes on up
    to 3 random days, one request at a time, for at most 20 s in total. Settings changes and the batch
    cooking re-plan don't ask.
  - AI in the web app (#26): the library plan is made first. A generated recipe goes in as
    `preferred`: the day tries it up to 20 times, and drops it when never on target with it.
  - AI in the web app (#26): a request offers a seeded part of the ingredients (5 proteins, 5 carbs, 3
    fats, 6 others, eggs, all to-taste). Proteins already planned that week are left out while at
    least 3 others remain.
  - AI in the web app (#26): the counter is 5 minus the last `X-Generations-Left`, kept in
    `localStorage` `ruokarytmi.generations` with its UTC day, and hidden before the day's first
    response. "Delete all data" removes it.
  - Deploy (#27): one Worker serves `apps/web/dist` and the API. `/api/*` always runs the Worker; any
    other path that is no file opens the app. Pushes to `main` deploy after `lint` and `linux`; a
    docs-only push runs no CI and doesn't deploy.
  - Deploy (#27): stored logs and traces stay off (`observability` in `wrangler.jsonc`), because request
    logs can hold the IP address and the privacy text says it is never stored. Use `wrangler tail`.
  - Raw rule (#10, R10): cooked = Fineli process BAK, BOIL, BOILDR, FRIE, GRIL, ROAS. MASH is
    not (it marks juices). `allowDish` exempts an ingredient (rye bread is BAK).

## Ground rules

- Change only what the issue needs. Report other problems instead of fixing them.
- Never edit CI, hooks, lint/format/tsconfig or wrangler config without asking.
- Never keep a `minimumReleaseAgeExclude` entry that pnpm adds to `pnpm-workspace.yaml`: pick an
  older release instead, and stop and ask if none works.
- Never commit secrets; `.env*` and `.dev.vars` are git-ignored and must not be read.
- Never touch `main` directly.
