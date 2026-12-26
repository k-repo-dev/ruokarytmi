# Decision log

Every decision the issues refer to, as agreed during planning on 19–20 December 2026.

| ID      | Decision                                                                                                                                                                                      |
| ------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| D1–D3   | Purpose: learning, portfolio, maybe a product. UI in fi, sv, en. Zero running cost in v1                                                                                                      |
| D4      | Goal discovery → Mifflin-St Jeor TDEE → intake target                                                                                                                                         |
| D5–D6   | Week plan tracked per day; weight logging                                                                                                                                                     |
| D7–D8   | Safety rules; allergies and diets enforced in code                                                                                                                                            |
| D9–D11  | ±5% kcal and ±10 g protein; swaps rebalance; save favourites                                                                                                                                  |
| D12–D13 | Local data in v1, Google sign-in later; desktop-first, phone-ready                                                                                                                            |
| D14     | Macros always computed by code, never by the AI                                                                                                                                               |
| S1–S3   | TypeScript core; React + Vite SPA; Hono on Cloudflare Workers                                                                                                                                 |
| S4      | IndexedDB in v1; D1 or Postgres with accounts                                                                                                                                                 |
| S5      | Fineli for v1; Open Food Facts later                                                                                                                                                          |
| S6      | Curated template library as the base, Workers AI on top; Gemini’s free tier ruled out (EEA terms)                                                                                             |
| S7      | pnpm monorepo                                                                                                                                                                                 |
| T1–T10  | Node 26; strict tsc; ESLint strictTypeChecked + Prettier; Vitest; fast-check + Zod; Playwright with an e2e-all label; lean CI (lint, linux); .githooks; Claude settings; project-template-ts  |
| E1–E3   | Formula sex male/female/average; 5 activity levels; goals −10, −5, 0, +5, +10%                                                                                                                |
| E4      | Transitions: gradual (recommended) or via maintenance, user’s choice                                                                                                                          |
| E5      | Deficit floor 1,200 / 1,500 / 1,350 kcal; deficits only; maintenance always offered                                                                                                           |
| E6–E7   | Under 18 blocked; pregnant/breastfeeding maintenance only; professional notice. Age 18–100, 130–230 cm, 35–250 kg                                                                             |
| E8      | Weekly BMR recompute from the 7-day average                                                                                                                                                   |
| E9      | Protein 2.2 / 1.8 / 1.6 g/kg by goal; BMI ≥ 30 uses BMI-25 weight; fat 25% (min 0.6 g/kg); carbs the rest; carbs from rounded protein and fat, so totals land within ±2 kcal (revised 21 Dec) |
| E10–E11 | Round only final values, halves up; reference cases A–F                                                                                                                                       |
| F1–F4   | Manual zip → committed JSON; 7 nutrients + alcohol; FOOD-type ingredients only, a DISH with a written allowDish reason (revised 25 Dec); curated short names                                  |
| F5      | kcal from Fineli grams with EU factors                                                                                                                                                        |
| F6–F7   | Grams internally; shopping adds the inedible part back; as-bought entries (F7b); nutrients Fineli gives per weighed gram are divided by the edible share (revised 25 Dec)                     |
| F8      | Manual EU-14 and diet tags, THL flags as cross-check; AI limited to tagged IDs; over-tags and diet tags on THL-unflagged foods go to review (revised 25 Dec)                                  |
| F9–F12  | Attribution line; lazy static JSON; fixture tests; no-data foods as 0 kcal “to taste”                                                                                                         |
| P1–P3   | Per-ingredient ranges with roles; 3–5 slots; hard tolerances, then minimise weighted deviation (protein 12/g, kcal 2/kcal, fat 12/g, carbs 4/g) and distance from base 0.5/g (revised 25 Dec) |
| P4      | Own simplex, mature solver as test reference                                                                                                                                                  |
| P5–P8   | Per-day solving; 5 g and whole-piece rounding; gaps reported honestly; swaps re-solve the day                                                                                                 |
| P9–P11  | Batch-cooking setting; seeded plans; property, differential and speed tests                                                                                                                   |
| R1–R4   | Derived tags; ≥ 5 recipes per slot per diet; library written by you with AI help; per-language reviewed flags                                                                                 |
| R5–R7   | AI drafts from allowed IDs only, then code validates and scales; retry once then library; English then machine translation, labelled                                                          |
| R8–R11  | No personal data in prompts, per-visitor limit; allergen text scan; raw weights, no Fineli BAK/BOIL/BOILDR/FRIE/GRIL/ROAS unless allowDish (revised 25 Dec); library lint and fixture tests   |
| L1–L6   | Date range; round up to 10 g; pantry box; store sections; persistent ticks; copy, print, share                                                                                                |
| G1–G7   | Weight + eaten ticks; 7-day average; ≥ 3 weigh-ins to recompute; expected vs actual; > 1%/week for 2 weeks warning; export and delete; ranges Week to All                                     |
| U1–U8   | react-i18next; browser language; Intl formatting; locale test; Tailwind + headless; React Router + IndexedDB; 7 screens; WCAG 2.2 AA with axe                                                 |
| U9–U11  | Mockups before UI issues; Cloudflare free plan; name Ruokarytmi                                                                                                                               |
| U12–U13 | Phone first-class, Playwright phone project; warm grocery-app look, no K-Ruoka branding                                                                                                       |
| G7      | Progress ranges; weekly averages beyond a month                                                                                                                                               |
