# Gutsy Scoring Engine

Internal reference for the deterministic scoring pipeline (v4 + coherence calibration).

## Architecture

```
ProductInfo
  → product-taxonomy (category)
  → health-signals (NOVA, sugar aliases, additives — single source of truth)
  → scoring-engine (five pillars → raw gut_score)
  → health-flags (deterministic risk/benefit flags)
  → score-coherence (cap score when High flags contradict headline number)
  → UI grade + ring color (deterministic, not LLM)
```

## Pillar weights

| Pillar | Weight |
|--------|--------|
| Ingredient quality | 30% |
| Processing level | 25% |
| Nutritional profile | 25% |
| Positive signals | 15% |
| Gut personal hint | 5% |

## Product taxonomy

[`lib/product-taxonomy.ts`](../lib/product-taxonomy.ts) classifies products for category-aware penalties:

| Category | Examples | Notes |
|----------|----------|-------|
| `sweet_breakfast_cereal` | Honey Nut Cheerios, Frosted Flakes | NOVA floor 4; conservative score band ~45–58 |
| `plain_cereal` | Rolled oats, plain muesli | Low sugar; can score 75+ |
| `soda` | Coca-Cola, Sprite | Heavy processing + sugar penalties |
| `energy_drink` | Red Bull, Monster | Same as soda tier |
| `snack_bar` | KIND, Clif | Processed but softer than soda |
| `yogurt`, `bread`, `default` | Greek yogurt, Wonder Bread | Standard pillar rules |

`isUltraProcessedContext()` is shared by health flags and ingredient analysis (fortification downgrade).

## NOVA rules

Computed in [`lib/health-signals.ts`](../lib/health-signals.ts):

| Condition | NOVA |
|-----------|------|
| Taxonomy = sweet breakfast cereal, soda, energy drink | 4 (floor) |
| ≥3 additives OR ≥2 sugar aliases OR seed oils + additives | 4 |
| 1–2 additives + sugar/refined grain first ingredient | 3 |
| Single whole-food ingredient | 1 |
| ≤4 ingredients, no additives | 2 |

Sugar aliases are **deduplicated** across parsed ingredient items and free text.

## Score coherence gate

[`lib/score-coherence.ts`](../lib/score-coherence.ts) prevents a green “Good” ring when material High flags are visible:

- NOVA ≥4 → cap 58
- ≥2 sugar aliases → cap 55
- ≥2 High flags → cap 50
- ≥3 High flags → cap 45

Natural whole fruits (banana, apple) are excluded from added-sugar High flags.

## Grade and ring thresholds

| Score | Grade | Ring color |
|-------|-------|------------|
| 80+ | Excellent | Green |
| 65–79 | Good | Green |
| 45–64 | Okay | Amber |
| 25–44 | Poor | Amber |
| 0–24 | Avoid | Red |

Implemented in [`lib/product-at-a-glance.ts`](../lib/product-at-a-glance.ts) (`gutsyScoreToHealthGrade`) and [`lib/scan-result/risk-colors.ts`](../lib/scan-result/risk-colors.ts) (`scoreToVisualTier`).

## Regression tests

Golden products with expected score bands live in [`test-scores.ts`](../test-scores.ts).

```bash
npm run test:scores
```

Exit code 1 on any band violation — use before release.

### Adding a golden product

1. Add an entry to the `tests` array in `test-scores.ts` with realistic OFF-style nutrition (per 100g) and ingredients.
2. Set `expected` as `"min-max"` (e.g. `"45-58"`).
3. Run `npm run test:scores` and tune taxonomy/pillar rules until the band passes.

## Key files

| File | Role |
|------|------|
| `lib/scoring-engine.ts` | Pillar math, profile adjustments, coherence wiring |
| `lib/health-signals.ts` | Shared NOVA, sugar, additive signals |
| `lib/product-taxonomy.ts` | Category classification |
| `lib/score-coherence.ts` | Post-score caps |
| `lib/health-flags.ts` | Deterministic scan flags |
| `lib/ingredient-analysis.ts` | Fortification downgrade on UPF context |
| `lib/product-insight-generation.ts` | LLM prose only; grade from score |
