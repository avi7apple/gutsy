import type { DiscoverNotableCase } from "@/lib/discover-notable-cases";
import type { BrandReport } from "@/lib/product-recalls";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { NativeScrollEvent, NativeSyntheticEvent } from "react-native";

export const DISCOVER_SAFETY_PAGE_SIZE = 10;
const LOAD_MORE_COOLDOWN_MS = 350;

type UseDiscoverSafetyPaginationArgs = {
  activeRecalls: BrandReport[];
  pastRecalls: BrandReport[];
  notableCases: DiscoverNotableCase[];
};

export function useDiscoverSafetyPagination({
  activeRecalls,
  pastRecalls,
  notableCases,
}: UseDiscoverSafetyPaginationArgs) {
  const pageSize = DISCOVER_SAFETY_PAGE_SIZE;

  const [activeVisible, setActiveVisible] = useState(pageSize);
  const [pastVisible, setPastVisible] = useState(pageSize);
  const [casesVisible, setCasesVisible] = useState(pageSize);

  const resetKey = useMemo(
    () =>
      [
        activeRecalls.map((r) => r.recallNumber).join("|"),
        pastRecalls.map((r) => r.recallNumber).join("|"),
        notableCases.map((c) => c.id).join("|"),
      ].join("::"),
    [activeRecalls, pastRecalls, notableCases],
  );

  useEffect(() => {
    setActiveVisible(pageSize);
    setPastVisible(pageSize);
    setCasesVisible(pageSize);
  }, [resetKey, pageSize]);

  const hasMoreActive = activeVisible < activeRecalls.length;
  const hasMorePast = pastVisible < pastRecalls.length;
  const hasMoreCases = casesVisible < notableCases.length;
  const hasMore = hasMoreActive || hasMorePast || hasMoreCases;
  const lastLoadAtRef = useRef(0);

  const loadMore = useCallback(() => {
    const now = Date.now();
    if (now - lastLoadAtRef.current < LOAD_MORE_COOLDOWN_MS) return;

    if (activeVisible < activeRecalls.length) {
      lastLoadAtRef.current = now;
      setActiveVisible((current) =>
        Math.min(current + pageSize, activeRecalls.length),
      );
      return;
    }
    if (pastVisible < pastRecalls.length) {
      lastLoadAtRef.current = now;
      setPastVisible((current) => Math.min(current + pageSize, pastRecalls.length));
      return;
    }
    if (casesVisible < notableCases.length) {
      lastLoadAtRef.current = now;
      setCasesVisible((current) =>
        Math.min(current + pageSize, notableCases.length),
      );
    }
  }, [
    activeRecalls.length,
    activeVisible,
    casesVisible,
    notableCases.length,
    pageSize,
    pastRecalls.length,
    pastVisible,
  ]);

  return {
    visibleActiveRecalls: activeRecalls.slice(0, activeVisible),
    visiblePastRecalls: pastRecalls.slice(0, pastVisible),
    visibleCases: notableCases.slice(0, casesVisible),
    hasMore,
    hasMoreActive,
    hasMorePast,
    hasMoreCases,
    loadMore,
    activeTotal: activeRecalls.length,
    pastTotal: pastRecalls.length,
    casesTotal: notableCases.length,
  };
}

const SCROLL_LOAD_THRESHOLD_PX = 160;

/** Call from the profile ScrollView when the Safety tab is active. */
export function handleDiscoverSafetyScrollLoadMore(
  event: NativeSyntheticEvent<NativeScrollEvent>,
  loadMore: (() => void) | null | undefined,
  enabled: boolean,
): void {
  if (!enabled || !loadMore) return;

  const { layoutMeasurement, contentOffset, contentSize } = event.nativeEvent;
  const distanceFromBottom =
    contentSize.height - (layoutMeasurement.height + contentOffset.y);

  if (distanceFromBottom <= SCROLL_LOAD_THRESHOLD_PX) {
    loadMore();
  }
}
