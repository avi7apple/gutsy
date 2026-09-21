# Chain menu item photos

Square or 4:3 food photos (~400–600px), optimized PNG or WebP.

Filename = `menuItemId` from `lib/discover-menus/{chain}.ts`, nested under chain id:

```
menu-items/
  chipotle/chicken-bowl.png
  mcdonalds/big-mac.png
  starbucks/caffe-latte-2pct-grande.png
```

After adding a file, run:

```bash
node scripts/sync-menu-item-assets.mjs
```

Or register manually in `lib/menu-item-assets.ts`:

```ts
"chipotle/chicken-bowl": require("@/assets/images/menu-items/chipotle/chicken-bowl.png"),
```

Until a photo is registered, the app shows the **chain logo** as a fallback.

## All curated chains (8 items each)

| Chain | File |
|-------|------|
| arbys | `lib/discover-menus/arbys.ts` |
| burger-king | `lib/discover-menus/burger-king.ts` |
| chick-fil-a | `lib/discover-menus/chick-fil-a.ts` |
| chipotle | `lib/discover-menus/chipotle.ts` |
| dominos | `lib/discover-menus/dominos.ts` |
| dunkin | `lib/discover-menus/dunkin.ts` |
| five-guys | `lib/discover-menus/five-guys.ts` |
| in-n-out | `lib/discover-menus/in-n-out.ts` |
| mcdonalds | `lib/discover-menus/mcdonalds.ts` |
| pizza-hut | `lib/discover-menus/pizza-hut.ts` |
| popeyes | `lib/discover-menus/popeyes.ts` |
| starbucks | `lib/discover-menus/starbucks.ts` |
| subway | `lib/discover-menus/subway.ts` |
| taco-bell | `lib/discover-menus/taco-bell.ts` |
| wendys | `lib/discover-menus/wendys.ts` |

Use licensed or commissioned photography — do not hotlink chain marketing CDN URLs.
