import { listHauls } from "@/lib/haul/haul-store";
import { shouldRetryQuery } from "@/lib/network-errors";
import { fetchRecentRecallReports, type BrandReport } from "@/lib/product-recalls";
import { findRecallPhoto, getCachedRecallPhoto, recallPhotoKey } from "@/lib/recall-photos";
import {
  buildRecallStories,
  loadSeenRecallIds,
  markRecallSeen,
  RECALL_WINDOW_DAYS,
  type RecallStory,
} from "@/lib/recall-stories";
import { supabase } from "@/lib/supabase";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useQuery } from "@tanstack/react-query";
import { useFocusEffect } from "expo-router";
import { useCallback, useEffect, useMemo, useState } from "react";

const PHOTO_LOOKUP_CONCURRENCY = 3;
/** Last fetched recall list, shown at once on the next launch while the FDA is asked again. */
const SNAPSHOT_KEY = "recall-stories:snapshot:v1";

export const RECALL_STORIES_QUERY_KEY = ["recall-stories", "v1"] as const;

/** Lower-cased names/brands of everything the user scanned or bought, for "YOU" matching. */
async function fetchUserProductCorpus(userId: string): Promise<string> {
  const [scans, hauls] = await Promise.all([
    supabase
      .from("meal_scans")
      .select("product_name, food_name")
      .eq("user_id", userId)
      .order("created_at", { ascending: false })
      .limit(200)
      .then(({ data }) => data ?? []),
    listHauls(),
  ]);
  const parts: string[] = [];
  for (const s of scans) parts.push(s.product_name ?? "", s.food_name ?? "");
  for (const h of hauls) for (const i of h.items) parts.push(i.brand ?? "", i.name, i.matchedName ?? "");
  return parts.join(" | ").toLowerCase();
}

export function useRecallStories(userId: string | undefined) {
  const recalls = useQuery({
    queryKey: RECALL_STORIES_QUERY_KEY,
    queryFn: () => fetchRecentRecallReports(RECALL_WINDOW_DAYS),
    // The FDA publishes weekly; refetch at most every 6 hours so the 30-day window rolls forward.
    staleTime: 1000 * 60 * 60 * 6,
    gcTime: 1000 * 60 * 60 * 24,
    retry: shouldRetryQuery,
    refetchOnWindowFocus: false,
  });

  const [snapshot, setSnapshot] = useState<BrandReport[] | null>(null);
  useEffect(() => {
    void AsyncStorage.getItem(SNAPSHOT_KEY)
      .then((raw) => raw && setSnapshot(JSON.parse(raw) as BrandReport[]))
      .catch(() => undefined);
  }, []);
  useEffect(() => {
    if (recalls.data) void AsyncStorage.setItem(SNAPSHOT_KEY, JSON.stringify(recalls.data)).catch(() => undefined);
  }, [recalls.data]);
  const reports = recalls.data ?? snapshot;

  const corpus = useQuery({
    queryKey: ["user-product-corpus", userId ?? "anon"],
    queryFn: () => fetchUserProductCorpus(userId!),
    enabled: Boolean(userId),
    staleTime: 1000 * 60 * 10,
  });

  const [seen, setSeen] = useState<Set<string>>(new Set());
  const { isStale, refetch: refetchRecalls } = recalls;
  useFocusEffect(
    useCallback(() => {
      // Home stays mounted as a tab, so roll the 30-day window forward on return too.
      if (isStale) void refetchRecalls();
      let cancelled = false;
      void loadSeenRecallIds().then((ids) => {
        if (!cancelled) setSeen(ids);
      });
      return () => {
        cancelled = true;
      };
    }, [isStale, refetchRecalls]),
  );

  const baseStories: RecallStory[] = useMemo(
    () => buildRecallStories(reports ?? [], corpus.data ?? "", seen),
    [reports, corpus.data, seen],
  );

  // Product photos. Cached answers are applied all at once first, so a slow
  // lookup never holds back a recall we already know. Then the unknown ones
  // are looked up a few at a time in row order (Open Food Facts rate-limits
  // bursts, so not all at once).
  const [photos, setPhotos] = useState<Record<string, string | null>>({});
  useEffect(() => {
    let cancelled = false;
    const apply = (key: string, url: string | null) =>
      setPhotos((prev) => (key in prev && prev[key] === url ? prev : { ...prev, [key]: url }));
    void (async () => {
      const pending: RecallStory[] = [];
      for (const story of baseStories) {
        const key = recallPhotoKey(story.report);
        const cached = await getCachedRecallPhoto(key);
        if (cancelled) return;
        if (cached === undefined) pending.push(story);
        else apply(key, cached);
      }
      let next = 0;
      const worker = async () => {
        while (!cancelled && next < pending.length) {
          const story = pending[next++];
          const url = await findRecallPhoto(story.report, story.brand);
          if (!cancelled) apply(recallPhotoKey(story.report), url);
        }
      };
      await Promise.all(Array.from({ length: PHOTO_LOOKUP_CONCURRENCY }, worker));
    })();
    return () => {
      cancelled = true;
    };
  }, [baseStories]);

  const allStories: RecallStory[] = useMemo(
    () => baseStories.map((s) => ({ ...s, photoUrl: photos[recallPhotoKey(s.report)] })),
    [baseStories, photos],
  );

  // Home shows only recalls with a real product photo (FDA announcement or Open
  // Food Facts); the rest are kept in `unpictured` for a separate place.
  const pictured = useMemo(() => allStories.filter((s) => !!s.photoUrl), [allStories]);
  const unpictured = useMemo(() => allStories.filter((s) => s.photoUrl === null), [allStories]);
  const checkingPhotos = allStories.some((s) => s.photoUrl === undefined);

  const markSeen = useCallback((id: string) => {
    setSeen((prev) => (prev.has(id) ? prev : new Set(prev).add(id)));
    void markRecallSeen(id);
  }, []);

  return {
    stories: pictured,
    unpictured,
    isLoading: (recalls.isLoading && !snapshot) || (checkingPhotos && pictured.length === 0),
    refetch: recalls.refetch,
    markSeen,
  };
}
