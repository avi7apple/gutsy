#!/bin/bash
# Moves generated images from Cursor assets folder into menu-items layout.
# Naming: {chainId}-{menuItemId}.png -> assets/images/menu-items/{chainId}/{menuItemId}.png

SRC="${1:-/Users/avi/.cursor/projects/Users-avi-Documents-Projects-gutsy/assets}"
DST="$(cd "$(dirname "$0")/.." && pwd)/assets/images/menu-items"

shopt -s nullglob
for file in "$SRC"/*.png; do
  base=$(basename "$file" .png)
  chain="${base%%-*}"
  # Handle multi-segment chain ids (chick-fil-a, in-n-out, taco-bell, five-guys, pizza-hut, burger-king)
  case "$base" in
    chick-fil-a-*) chain="chick-fil-a"; item="${base#chick-fil-a-}" ;;
    in-n-out-*) chain="in-n-out"; item="${base#in-n-out-}" ;;
    taco-bell-*) chain="taco-bell"; item="${base#taco-bell-}" ;;
    five-guys-*) chain="five-guys"; item="${base#five-guys-}" ;;
    pizza-hut-*) chain="pizza-hut"; item="${base#pizza-hut-}" ;;
    burger-king-*) chain="burger-king"; item="${base#burger-king-}" ;;
    quarter-pounder-cheese|chicken-mcnuggets-10|egg-mcmuffin|filet-o-fish|apple-slices|medium-fries|big-mac|mcchicken)
      continue ;;
    *)
      item="${base#${chain}-}"
      ;;
  esac

  # Re-parse: chain is everything before known menu item patterns
  if [[ "$base" == mcdonalds-* ]]; then chain=mcdonalds; item="${base#mcdonalds-}"; fi
  if [[ "$base" == starbucks-* ]]; then chain=starbucks; item="${base#starbucks-}"; fi
  if [[ "$base" == chipotle-* ]]; then chain=chipotle; item="${base#chipotle-}"; fi
  if [[ "$base" == subway-* ]]; then chain=subway; item="${base#subway-}"; fi
  if [[ "$base" == wendys-* ]]; then chain=wendys; item="${base#wendys-}"; fi
  if [[ "$base" == popeyes-* ]]; then chain=popeyes; item="${base#popeyes-}"; fi
  if [[ "$base" == dominos-* ]]; then chain=dominos; item="${base#dominos-}"; fi
  if [[ "$base" == arbys-* ]]; then chain=arbys; item="${base#arbys-}"; fi
  if [[ "$base" == dunkin-* ]]; then chain=dunkin; item="${base#dunkin-}"; fi

  if [[ -z "$item" || "$item" == "$base" ]]; then
    continue
  fi

  mkdir -p "$DST/$chain"
  cp "$file" "$DST/$chain/$item.png"
  echo "Moved $base -> $chain/$item.png"
done
