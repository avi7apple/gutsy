# Better Alternatives

How Gutsy finds and ranks swap suggestions on scan results (Yuka-grade quality bar).

## Taxonomy layers

| Layer | Role |
|-------|------|
| **Leaf subcategories** (`FOOD_CATEGORIES`) | Discover browse + aisle lock |
| **Alternative archetypes** (`lib/alternative-archetypes.ts`) | Quality tiers within a leaf for matching |
| **Brand trust** (`meetsAlternativeBrandTrust`) | Household + wellness brands only |

### Archetypes (examples)

| Leaf | Archetypes |
|------|------------|
| `soda` | `conventional_soda`, `diet_zero_soda`, `functional_soda` |
| `cereals` | `sweet_cereal`, `plain_cereal` |
| `yogurt` | `flavored_yogurt`, `plain_greek_yogurt` |
| `chips` | `fried_chips`, `baked_air_popped` |
| `cookies` | `conventional_cookie`, `better_for_you_cookie` |

## Pipeline

1. **Detect leaf + archetype** — e.g. Olipop → `soda` + `functional_soda`
2. **Source candidates** (in order):
   - Curated **archetype leader pool** (`getCuratedAlternativesForArchetype`)
   - US OFF search with archetype-specific terms
   - Cross-archetype fallback only if same-tier yields zero eligible (+15)
3. **Quality gates** — US market, readable English name, trusted brand, image, leaf match
4. **Eligibility (+15 rule)** — `isEligibleAlternative()`:
   - **+15 Gutsy points minimum** vs scanned product
   - Prefer same archetype; cross-tier only at +15 and never a tier downgrade (e.g. functional → conventional blocked)
   - **Nutrition downgrade guard** — never suggest much higher sugar when current is low-sugar / high-fiber
5. **Rank category leaders** — same tier first, then absolute gut score, fame, completeness
6. **Peer fallback (top-tier only)** — when strict +15 yields zero and the product is in the highest archetype tier for its leaf (e.g. `functional_soda`), load same-tier curated peers via `isPeerEligibleAlternative()` (candidate gut ≥ normalized current; no tier downgrade). Results are tagged `mode: "peer"`.
7. **Return 0–6 results** — strict empty if neither strict nor peer paths pass

## Scoring spread (beverages)

Sodas previously clustered at ~26 gut, breaking the +15 rule. `detectBeverageQualityTier()` in [`lib/scoring-engine.ts`](lib/scoring-engine.ts) separates:

- **Conventional SSB** — capped ~30
- **Diet/zero** — floor ~48
- **Functional** (Olipop, Poppi, prebiotic) — floor ~58

The scanned product's comparison gut score uses the same floors (`normalizeComparisonGutScore`) so deltas are fair vs floored candidates.

This makes Diet Coke → regular Coke alternatives viable while keeping Olipop above conventional sodas.

## UI

- Strict mode subhead: "Top picks in this category · +15 or higher Gutsy score"
- Peer mode subhead: "Other top picks in this category"
- Empty: "Already one of the better choices…" (score ≥80) or "No clearly better US options…"
- Single score delta badge; nutrient-only reason text

## Adding curated leaders

1. Add to `ARCHETYPE_EXTRA` in [`lib/discover-category-seeds.ts`](lib/discover-category-seeds.ts) with `archetype` tag
2. Use verified US barcode + OFF image URL
3. Run `node scripts/validate-category-seeds.mjs`
4. Regenerate scores: `node scripts/build-category-scores.mjs`

## Tests

```bash
npm run test:alternatives
```

Golden cases: Olipop tier, Coke blocked at +6, +15 spread for diet vs conventional, brand trust, functional pool, peer fallback for top-tier functional soda.
