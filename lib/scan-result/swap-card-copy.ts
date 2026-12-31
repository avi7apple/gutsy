/** Words on the "Better swap" card. On a tie nothing may claim the other product is better. */
export function swapCardCopy(pointsGained: number) {
  return pointsGained > 0
    ? {
        title: "Better swap",
        subtitle: "Easier on your gut, same kind of product",
        action: "See why it's better",
        lockedAction: "Upgrade to see why",
      }
    : {
        title: "Closest match",
        subtitle: "About the same score",
        action: "See details",
        lockedAction: "Upgrade to see details",
      };
}
