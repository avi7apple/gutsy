import { PreloadProduct } from "@/components/preload/PreloadProduct";
import { useCartBarSpace } from "@/components/trip/CartBar";
import { FadeIn, HistorySkeleton } from "@/components/SkeletonCard";
import { AnimatedListItem } from "@/components/SmoothUpdate";
import { CachedImage } from "@/components/ui/CachedImage";
import { getScoreRiskBadgeStyles } from "@/lib/scan-result/risk-colors";
import { listSavedProducts, unsaveProduct } from "@/lib/saved-products";
import { getScoreTierKey, SCORE_TIER_LABEL } from "@/lib/scan-result/score-tiers";
import { resolveProductImageUrl } from "@/lib/product-image-recovery";
import {
    BorderRadius,
    Colors,
    Fonts,
    Spacing,
} from "@/constants/theme";
import { useAuthUserQuery } from "@/lib/hooks/use-auth-user-query";
import { useGutScore } from "@/lib/hooks/use-gut-score-query";
import { rp, rf, rs } from "@/lib/hooks/use-responsive";
import { shouldRetryQuery } from "@/lib/network-errors";
import { supabase } from "@/lib/supabase";
import { capitalizeWords } from "@/lib/utils/text-formatting";
import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect } from "expo-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
    Alert,
    RefreshControl,
    ScrollView,
    StyleSheet,
    Text,
    TextInput,
    TouchableOpacity,
    View,
} from "react-native";
import { SwipeToDeleteRow } from "@/components/history/SwipeToDeleteRow";
import { ThisWeekCard } from "@/components/history/ThisWeekCard";
import { summarizeWeek } from "@/lib/history/week-summary";
import * as Haptics from "expo-haptics";
import Animated, { FadeInDown, FadeOutDown } from "react-native-reanimated";

const UNDO_WINDOW_MS = 4500;

interface ScanItem {
  id: string;
  food_name: string;
  product_name?: string | null;
  image_url: string | null;
  barcode?: string | null;
  bloat_score: number | null;
  gut_score?: number | null;
  created_at: string;
  scan_type: "photo" | "barcode" | "manual";
  is_favorite?: boolean | null;
  analysis?: unknown;
}

const SCANS_PAGE_SIZE = 100;

function mapScanRows(data: any[] | null): ScanItem[] {
  return (data || []).map((scan) => {
    const gutScore =
      scan.gut_score ??
      (scan.analysis && typeof scan.analysis === "object"
        ? (scan.analysis as any).gut_score ?? scan.bloat_score ?? null
        : scan.bloat_score ?? null);
    return { ...scan, gut_score: gutScore } as ScanItem;
  });
}

async function fetchAllScans(userId: string): Promise<ScanItem[]> {
  if (!userId) return [];

  try {
    const { data, error } = await supabase
      .from("meal_scans")
      .select("id, food_name, product_name, image_url, barcode, bloat_score, gut_score, created_at, scan_type, analysis, is_favorite")
      .eq("user_id", userId)
      .order("created_at", { ascending: false })
      .range(0, SCANS_PAGE_SIZE - 1);

    if (error) {
      console.error("[History] Error fetching scans:", error);
      throw error;
    }

    console.log(`[History] Fetched ${data?.length || 0} scans for user ${userId}`);
    return mapScanRows(data);
  } catch (error) {
    console.error("[History] Failed to fetch scans:", error);
    throw error;
  }
}

/** Fetch the next page of scans, offset past what's already loaded. */
async function fetchMoreScans(userId: string, offset: number): Promise<ScanItem[]> {
  const { data, error } = await supabase
    .from("meal_scans")
    .select("id, food_name, product_name, image_url, barcode, bloat_score, gut_score, created_at, scan_type, analysis, is_favorite")
    .eq("user_id", userId)
    .order("created_at", { ascending: false })
    .range(offset, offset + SCANS_PAGE_SIZE - 1);

  if (error) {
    console.error("[History] Error fetching more scans:", error);
    throw error;
  }
  return mapScanRows(data);
}

function ScanItemCard({
  item,
  onPress,
  formatTime,
  savedProduct = false,
}: {
  item: ScanItem;
  /** Saved without a scan: opens by barcode. */
  savedProduct?: boolean;
  onPress: () => void;
  formatTime: (d: string) => string;
}) {
  const score = item.gut_score ?? item.bloat_score ?? null;
  const [imageUri, setImageUri] = useState<string | null>(item.image_url);

  useEffect(() => {
    setImageUri(item.image_url);
    if (item.image_url || !item.barcode) return;
    let cancelled = false;
    void resolveProductImageUrl({
      barcode: item.barcode,
      name: item.product_name ?? item.food_name,
    }).then((url) => {
      if (!cancelled && url) setImageUri(url);
    });
    return () => { cancelled = true; };
  }, [item.id, item.image_url, item.barcode, item.product_name, item.food_name]);

  const manufacturer = (item.analysis as { manufacturer?: unknown } | null | undefined)?.manufacturer;
  const brand = typeof manufacturer === "string" ? manufacturer.trim() : "";
  const time = formatTime(item.created_at);
  const badge = score !== null ? getScoreRiskBadgeStyles(score) : null;

  return (
    <TouchableOpacity style={styles.scanItem} onPress={onPress} activeOpacity={0.7}>
      {savedProduct ? <PreloadProduct barcode={item.barcode} /> : <PreloadProduct scanId={item.id} />}
      <View style={styles.scanThumb}>
        {imageUri ? (
          <CachedImage
            source={{ uri: imageUri }}
            style={styles.scanThumbImage}
            contentFit="contain"
            recyclingKey={item.id}
            priority="low"
          />
        ) : (
          <Ionicons name="camera" size={rp(22)} color={Colors.textMuted} />
        )}
      </View>
      <View style={styles.scanContent}>
        <Text style={styles.scanFoodName} numberOfLines={1}>
          {capitalizeWords(item.product_name ?? item.food_name)}
        </Text>
        <Text style={styles.scanTime} numberOfLines={1}>
          {brand ? `${brand} · ${time}` : time}
        </Text>
      </View>
      {badge && score !== null ? (
        <View style={[styles.scorePill, { backgroundColor: badge.bg }]}>
          <View style={[styles.scorePillDot, { backgroundColor: badge.accent }]} />
          <Text style={[styles.scorePillText, { color: badge.text }]}>{Math.round(score)}</Text>
        </View>
      ) : null}
    </TouchableOpacity>
  );
}

/** Scans half of the History tab. `header` is the shared History title + toggle. */
export function ScanHistory({
  header,
  requestedFilter,
}: {
  header: React.ReactNode;
  /** Set by a link (Discover's bookmark opens "favorites"). */
  requestedFilter?: "favorites";
}) {
  const cartBarSpace = useCartBarSpace();
  const router = useRouter();
  const { user } = useAuthUserQuery();
  const { refetch: refetchGutScore } = useGutScore();
  const queryClient = useQueryClient();

  const { data: scans = [], isLoading, error, refetch: refetchScans } = useQuery({
    queryKey: ["allScans", user?.id ?? "anon"],
    queryFn: () => fetchAllScans(user!.id),
    enabled: Boolean(user?.id),
    staleTime: 1000 * 60 * 2,
    gcTime: 1000 * 60 * 15,
    retry: shouldRetryQuery,
    refetchOnWindowFocus: false,
    refetchOnMount: false,
    refetchOnReconnect: true,
    refetchInterval: 1000 * 60 * 3,
    placeholderData: (previousData) => previousData,
  });

  useFocusEffect(
    React.useCallback(() => {
      console.log("[History] Focus effect - refetching scans");
      refetchGutScore();
      refetchScans();
    }, [refetchGutScore, refetchScans])
  );
  
  // Debug logging
  React.useEffect(() => {
    console.log("[History] Scans data updated:", {
      scansCount: scans.length,
      isLoading,
      error: error instanceof Error ? error.message : String(error),
      userId: user?.id
    });
  }, [scans, isLoading, error, user?.id]);
  
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [filter, setFilter] = useState<"all" | "great" | "good" | "okay" | "poor" | "favorites">(
    requestedFilter ?? "all",
  );
  // A link can ask for a filter while the tab is already mounted; clear the
  // param once applied so the same link works again next time.
  useEffect(() => {
    if (!requestedFilter) return;
    setFilter(requestedFilter);
    router.setParams({ filter: undefined });
  }, [requestedFilter, router]);

  // Older scans beyond the first page, loaded on demand via "Load more".
  const [additionalScans, setAdditionalScans] = useState<ScanItem[]>([]);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  // Whether the last page fetched (beyond the first) was full — null means
  // "haven't loaded a second page yet, go off the first page's size instead".
  const [morePagesAvailable, setMorePagesAvailable] = useState<boolean | null>(null);
  const [paginationUserId, setPaginationUserId] = useState<string | null>(null);

  // Reset pagination when switching users — but NOT on every automatic
  // refetch (focus, interval), so loading more doesn't get silently undone
  // every time the user leaves and returns to this tab.
  useEffect(() => {
    if ((user?.id ?? null) !== paginationUserId) {
      setAdditionalScans([]);
      setMorePagesAvailable(null);
      setPaginationUserId(user?.id ?? null);
    }
  }, [user?.id, paginationUserId]);

  const allScans = useMemo(() => [...scans, ...additionalScans], [scans, additionalScans]);
  const hasMoreScans =
    additionalScans.length > 0 ? morePagesAvailable === true : scans.length === SCANS_PAGE_SIZE;

  const handleLoadMoreScans = useCallback(async () => {
    if (!user?.id || isLoadingMore || !hasMoreScans) return;
    setIsLoadingMore(true);
    try {
      const next = await fetchMoreScans(user.id, scans.length + additionalScans.length);
      setAdditionalScans((prev) => [...prev, ...next]);
      setMorePagesAvailable(next.length === SCANS_PAGE_SIZE);
    } catch (e) {
      console.error("[History] Failed to load more scans:", e);
      Alert.alert("Couldn't load more", "We weren't able to load older scans. Please try again.");
    } finally {
      setIsLoadingMore(false);
    }
  }, [user?.id, isLoadingMore, hasMoreScans, scans.length, additionalScans.length]);

  // Scans deleted but still inside their Undo window.
  const [hiddenIds, setHiddenIds] = useState<ReadonlySet<string>>(new Set());

  // Products saved without scanning them; they show only under the ★ Saved filter.
  const { data: savedProducts = [] } = useQuery({
    queryKey: ["savedProducts", user?.id ?? "anon"],
    queryFn: () => listSavedProducts(user!.id),
    enabled: Boolean(user?.id),
    staleTime: 1000 * 60,
    retry: false,
  });
  const visibleSaved = useMemo<ScanItem[]>(() => {
    if (filter !== "favorites") return [];
    const q = searchQuery.trim().toLowerCase();
    return savedProducts
      .filter((p) => !q || `${p.product_name} ${p.brand_name ?? ""}`.toLowerCase().includes(q))
      .map((p) => ({
        id: `saved-${p.id}`,
        food_name: p.product_name,
        product_name: p.product_name,
        image_url: p.image_url,
        barcode: p.barcode,
        bloat_score: null,
        gut_score: p.gut_score,
        created_at: p.created_at,
        scan_type: "barcode" as const,
        analysis: { manufacturer: p.brand_name },
      }));
  }, [filter, savedProducts, searchQuery]);

  const handleUnsaveProduct = useCallback(
    async (item: ScanItem) => {
      if (!item.barcode) return;
      try {
        await unsaveProduct(item.barcode);
      } catch (e) {
        console.error("[History] Failed to remove saved product:", e);
        Alert.alert("Couldn't remove", "We weren't able to remove that product. Please try again.");
      }
      void queryClient.invalidateQueries({ queryKey: ["savedProducts"] });
    },
    [queryClient],
  );

  const filteredScans = useMemo(() => {
    let filtered = allScans.filter((scan) => !hiddenIds.has(scan.id));

    // Apply search filter
    if (searchQuery.trim()) {
      const query = searchQuery.toLowerCase();
      const displayName = (s: ScanItem) =>
        (s.product_name ?? s.food_name ?? "").toLowerCase();
      filtered = filtered.filter((scan) => displayName(scan).includes(query));
    }

    // Apply score / favorites filter
    if (filter === "favorites") {
      filtered = filtered.filter((scan) => scan.is_favorite);
    } else if (filter !== "all") {
      filtered = filtered.filter((scan) => {
        const score = scan.gut_score ?? scan.bloat_score ?? 50;
        return getScoreTierKey(score) === filter;
      });
    }

    return filtered;
  }, [allScans, hiddenIds, searchQuery, filter]);

  // Delete = hide at once, then really delete after a short Undo window.
  const [undoId, setUndoId] = useState<string | null>(null);
  const pendingDeletes = React.useRef(new Map<string, ReturnType<typeof setTimeout>>());

  const unhide = useCallback((scanId: string) => {
    setHiddenIds((prev) => {
      const next = new Set(prev);
      next.delete(scanId);
      return next;
    });
  }, []);

  const commitDelete = useCallback(
    async (scanId: string) => {
      pendingDeletes.current.delete(scanId);
      if (!user?.id) return;
      const { error } = await supabase.from("meal_scans").delete().eq("id", scanId).eq("user_id", user.id);
      if (error) {
        console.error("Failed to delete scan:", error);
        unhide(scanId);
        Alert.alert("Couldn't delete", "We weren't able to delete that scan. Please try again.");
        return;
      }
      void queryClient.invalidateQueries({ queryKey: ["recentScans"] });
      await refetchScans();
      unhide(scanId);
    },
    [queryClient, refetchScans, unhide, user?.id],
  );

  const handleDeleteScan = useCallback(
    (scanId: string) => {
      setHiddenIds((prev) => new Set(prev).add(scanId));
      setUndoId(scanId);
      pendingDeletes.current.set(
        scanId,
        setTimeout(() => {
          setUndoId((current) => (current === scanId ? null : current));
          void commitDelete(scanId);
        }, UNDO_WINDOW_MS),
      );
    },
    [commitDelete],
  );

  const handleUndo = useCallback(() => {
    if (!undoId) return;
    const timer = pendingDeletes.current.get(undoId);
    if (timer) clearTimeout(timer);
    pendingDeletes.current.delete(undoId);
    unhide(undoId);
    setUndoId(null);
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => undefined);
  }, [undoId, unhide]);

  // Leaving the screen shouldn't lose a delete that is still in its Undo window.
  const commitDeleteRef = React.useRef(commitDelete);
  commitDeleteRef.current = commitDelete;
  useEffect(() => {
    const pending = pendingDeletes.current;
    return () => {
      for (const [scanId, timer] of pending) {
        clearTimeout(timer);
        void commitDeleteRef.current(scanId);
      }
    };
  }, []);

  // Uses every loaded scan, not the search or filter, so the week stays put while browsing.
  const weekSummary = useMemo(
    () =>
      summarizeWeek(
        allScans
          .filter((scan) => !hiddenIds.has(scan.id))
          .map((scan) => ({ created_at: scan.created_at, score: scan.gut_score ?? scan.bloat_score ?? null })),
        new Date(),
        hasMoreScans,
      ),
    [allScans, hiddenIds, hasMoreScans],
  );

  const scansByDate = useMemo(() => {
    const map = new Map<string, ScanItem[]>();
    for (const scan of filteredScans) {
      const key = getDateKey(scan.created_at);
      if (!map.has(key)) map.set(key, []);
      map.get(key)!.push(scan);
    }
    return Array.from(map.entries())
      .sort(([a], [b]) => (a > b ? -1 : a < b ? 1 : 0))
      .map(([key, items]) => [
        key,
        [...items].sort((first, second) => {
          const firstTs = new Date(first.created_at).getTime();
          const secondTs = new Date(second.created_at).getTime();
          return secondTs - firstTs;
        }),
      ] as [string, ScanItem[]]);
  }, [filteredScans]);

  async function handleRefresh() {
    setIsRefreshing(true);
    await refetchScans();
    setIsRefreshing(false);
  }

  function getDateKey(dateString: string): string {
    const d = new Date(dateString);
    const month = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${d.getFullYear()}-${month}-${day}`;
  }

  function getSectionLabel(dateString: string): string {
    const date = new Date(dateString);
    const now = new Date();
    const sy = date.getFullYear();
    const sm = date.getMonth();
    const sd = date.getDate();
    const ny = now.getFullYear();
    const nm = now.getMonth();
    const nd = now.getDate();
    if (sy === ny && sm === nm && sd === nd) return "Today";
    const yesterday = new Date(now);
    yesterday.setDate(yesterday.getDate() - 1);
    if (sy === yesterday.getFullYear() && sm === yesterday.getMonth() && sd === yesterday.getDate()) return "Yesterday";
    return date.toLocaleDateString("en-US", {
      weekday: "short",
      month: "short",
      day: "numeric",
      year: sy !== ny ? "numeric" : undefined,
    });
  }

  function formatTime(dateString: string): string {
    const date = new Date(dateString);
    return date.toLocaleTimeString("en-US", {
      hour: "numeric",
      minute: "2-digit",
    });
  }

  function renderScanItem(item: ScanItem) {
    return <ScanItemCard key={item.id} item={item} onPress={() => router.push(`/scan-result?id=${item.id}`)} formatTime={formatTime} />;
  }

  const showInitialLoading = isLoading && !isRefreshing;

  return (
    <View style={styles.container}>

      {showInitialLoading ? (
        <View style={{ flex: 1 }}>
          <View style={styles.header}>{header}</View>
          <HistorySkeleton />
        </View>
      ) : (
        <FadeIn visible={!showInitialLoading} style={{ flex: 1 }}>
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={[styles.scrollContent, { paddingBottom: rp(140) + cartBarSpace }]}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={isRefreshing}
              onRefresh={handleRefresh}
              tintColor={Colors.primary}
            />
          }
        >
          {/* Header */}
          <View style={styles.header}>
            {header}
            {allScans.length > 0 ? <ThisWeekCard summary={weekSummary} /> : null}
          </View>

          {/* Search and Filters */}
          <View style={styles.searchContainer}>
            <View style={styles.searchBar}>
              <Ionicons name="search" size={rp(20)} color={Colors.textMuted} />
              <TextInput
                style={styles.searchInput}
                placeholder="Search your scans"
                accessibilityLabel="Search your scans"
                placeholderTextColor={Colors.textMuted}
                value={searchQuery}
                onChangeText={setSearchQuery}
              />
              {searchQuery.length > 0 && (
                <TouchableOpacity onPress={() => setSearchQuery("")}>
                  <Ionicons name="close-circle" size={rp(20)} color={Colors.textMuted} />
                </TouchableOpacity>
              )}
            </View>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              style={styles.filterScroll}
              contentContainerStyle={styles.filterContainer}
            >
              {(["all", "favorites", "great", "good", "okay", "poor"] as const).map((filterOption) => (
                <TouchableOpacity
                  key={filterOption}
                  accessibilityRole="button"
                  accessibilityState={{ selected: filter === filterOption }}
              style={[
                styles.filterButton,
                filter === filterOption && styles.filterButtonActive,
              ]}
              onPress={() => setFilter(filterOption)}
            >
              <Text
                style={[
                  styles.filterButtonText,
                  filter === filterOption && styles.filterButtonTextActive,
                ]}
              >
                    {filterOption === "all"
                      ? "All"
                      : filterOption === "favorites"
                      ? "★ Saved"
                      : SCORE_TIER_LABEL[filterOption]}
                  </Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
          </View>

          {/* Scans List */}
          {/* Offline, the scans already on the phone stay up. */}
          {error && scans.length === 0 ? (
            <View style={styles.emptyState}>
              <Ionicons name="warning-outline" size={rp(64)} color={Colors.error} />
              <Text style={styles.emptyStateText}>Error loading scans</Text>
              <Text style={styles.emptyStateSubtext}>
                {error instanceof Error ? error.message : "Please try again"}
              </Text>
              <TouchableOpacity
                style={styles.emptyStateButton}
                onPress={() => refetchScans()}
              >
                <Text style={styles.emptyStateButtonText}>Retry</Text>
              </TouchableOpacity>
            </View>
          ) : filteredScans.length === 0 && visibleSaved.length === 0 ? (
            <View style={styles.emptyState}>
              <Ionicons name="list-outline" size={rp(64)} color={Colors.textMuted} />
              <Text style={styles.emptyStateText}>
                {searchQuery || filter !== "all"
                  ? "No scans match your filters"
                  : "No scans yet"}
              </Text>
              <Text style={styles.emptyStateSubtext}>
                {searchQuery || filter !== "all"
                  ? "Try adjusting your search or filters"
                  : "Start scanning foods to see your history here"}
              </Text>
            </View>
          ) : (
            <View style={styles.listContent}>
              {scansByDate.map(([dateKey, items]) => (
                <View key={dateKey} style={styles.section}>
                  <Text style={styles.sectionHeader}>
                    {getSectionLabel(items[0].created_at)}
                  </Text>
                  {items.map((item, index) => (
                    <AnimatedListItem 
                      key={item.id} 
                      isEntering={true} 
                      delay={index * 30}
                    >
                      <SwipeToDeleteRow onDeleted={() => handleDeleteScan(item.id)}>
                        {renderScanItem(item)}
                      </SwipeToDeleteRow>
                    </AnimatedListItem>
                  ))}
                </View>
              ))}
              {visibleSaved.length > 0 ? (
                <View style={styles.section}>
                  <Text style={styles.sectionHeader}>Saved products</Text>
                  {visibleSaved.map((item, index) => (
                    <AnimatedListItem key={item.id} isEntering={true} delay={index * 30}>
                      <SwipeToDeleteRow onDeleted={() => void handleUnsaveProduct(item)}>
                        <ScanItemCard
                          item={item}
                          savedProduct
                          onPress={() =>
                            router.push(`/scan-result?barcode=${encodeURIComponent(item.barcode ?? "")}&viewOnly=1`)
                          }
                          formatTime={formatTime}
                        />
                      </SwipeToDeleteRow>
                    </AnimatedListItem>
                  ))}
                </View>
              ) : null}
              {hasMoreScans && (
                <TouchableOpacity
                  style={styles.loadMoreBtn}
                  onPress={handleLoadMoreScans}
                  disabled={isLoadingMore}
                >
                  <Text style={styles.loadMoreBtnText}>
                    {isLoadingMore ? "Loading…" : "Load older scans"}
                  </Text>
                </TouchableOpacity>
              )}
            </View>
          )}
        </ScrollView>
        </FadeIn>
      )}
      {undoId ? (
        <Animated.View entering={FadeInDown.duration(220)} exiting={FadeOutDown.duration(180)} style={[styles.undoBar, { bottom: rp(100) + cartBarSpace }]}>
          <Ionicons name="checkmark-circle" size={rp(18)} color="#FFFFFF" />
          <Text style={styles.undoText}>Scan deleted</Text>
          <TouchableOpacity onPress={handleUndo} hitSlop={{ top: 10, bottom: 10, left: 12, right: 12 }}>
            <Text style={styles.undoAction}>Undo</Text>
          </TouchableOpacity>
        </Animated.View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
  },
  loadMoreBtn: {
    alignSelf: "center",
    marginTop: Spacing.lg,
    paddingVertical: rs(Spacing.md),
    paddingHorizontal: rs(Spacing.xl),
    borderRadius: BorderRadius.md,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
  },
  loadMoreBtnText: {
    fontFamily: Fonts.smallLabel,
    fontSize: rf(14),
    fontWeight: "600",
    color: Colors.primary,
  },
  header: {
    paddingHorizontal: rs(Spacing.xxl),
    paddingTop: rs(16),
    paddingBottom: rs(Spacing.md),
  },
  searchContainer: {
    paddingHorizontal: Spacing.xxl,
    paddingBottom: Spacing.md,
  },
  searchBar: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: Colors.surface,
    borderRadius: rp(14),
    minHeight: rp(48),
    paddingHorizontal: rp(14),
    marginBottom: Spacing.md,
    borderWidth: 1,
    borderColor: Colors.border,
    gap: Spacing.sm,
  },
  searchInput: {
    flex: 1,
    fontFamily: Fonts.body,
    fontSize: rf(15),
    color: Colors.text,
    padding: 0,
  },
  // Chips scroll sideways to the screen edges instead of wrapping onto a second line.
  filterScroll: { marginHorizontal: -Spacing.xxl },
  filterContainer: {
    flexDirection: "row",
    gap: rp(8),
    paddingHorizontal: Spacing.xxl,
  },
  filterButton: {
    minHeight: rp(36),
    justifyContent: "center",
    paddingHorizontal: rp(14),
    borderRadius: rp(18),
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  filterButtonActive: {
    backgroundColor: Colors.primary,
    borderColor: Colors.primary,
  },
  filterButtonText: {
    fontFamily: Fonts.smallLabel,
    fontSize: rf(13),
    color: Colors.text,
  },
  filterButtonTextActive: {
    color: "#FFFFFF",
  },
  listContent: {
    paddingHorizontal: Spacing.xxl,
    paddingBottom: Spacing.massive,
  },
  undoBar: {
    position: "absolute",
    left: Spacing.xxl,
    right: Spacing.xxl,
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.sm,
    paddingVertical: rp(14),
    paddingHorizontal: Spacing.lg,
    borderRadius: BorderRadius.lg,
    backgroundColor: "#1F2A22",
    shadowColor: "#000",
    shadowOpacity: 0.22,
    shadowRadius: rp(14),
    shadowOffset: { width: 0, height: rp(6) },
    elevation: 8,
  },
  undoText: { flex: 1, fontFamily: Fonts.button, fontSize: rf(14), color: "#FFFFFF" },
  undoAction: { fontFamily: Fonts.button, fontSize: rf(14), color: "#A8D88A" },
  section: {
    marginBottom: Spacing.xl,
  },
  sectionHeader: {
    fontFamily: Fonts.sectionHeader,
    fontSize: rf(13),
    color: Colors.textSecondary,
    textTransform: "uppercase",
    letterSpacing: rp(0.6),
    marginBottom: Spacing.sm,
    marginTop: Spacing.xs,
  },
  // Same look as the Home "Recently scanned" rows, but each scan is its own card so one can be swiped away.
  scanItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: rp(12),
    backgroundColor: "#FFFFFF",
    borderRadius: rp(20),
    paddingVertical: rp(10),
    paddingHorizontal: rp(14),
    marginBottom: Spacing.md,
    borderWidth: 1,
    borderColor: "#E8EDEA",
  },
  scanThumb: {
    width: rp(52),
    height: rp(52),
    borderRadius: rp(12),
    backgroundColor: "#F4F7F4",
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  scanThumbImage: { width: "86%", height: "86%", backgroundColor: "transparent" },
  scanContent: { flex: 1, minWidth: 0 },
  scanFoodName: { fontFamily: Fonts.button, fontSize: rf(15), lineHeight: rf(19), color: Colors.text },
  scanTime: { fontFamily: Fonts.body, fontSize: rf(12), color: "#6B7A6D", marginTop: rp(1) },
  scorePill: { flexDirection: "row", alignItems: "center", gap: rp(5), height: rp(24), paddingHorizontal: rp(9), borderRadius: rp(999) },
  scorePillDot: { width: rp(7), height: rp(7), borderRadius: rp(4) },
  scorePillText: { fontFamily: Fonts.scoreNumber, fontSize: rp(12) },
  loadingContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
  },
  emptyState: {
    justifyContent: "center",
    alignItems: "center",
    padding: Spacing.xxl,
    minHeight: rp(200),
  },
  emptyStateText: {
    fontFamily: Fonts.cardTitle,
    fontSize: rf(18),
    color: Colors.text,
    marginTop: Spacing.lg,
    marginBottom: Spacing.xs,
  },
  emptyStateSubtext: {
    fontFamily: Fonts.body,
    fontSize: rf(14),
    color: Colors.textSecondary,
    textAlign: "center",
  },
  emptyStateButton: {
    backgroundColor: Colors.primary,
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md,
    borderRadius: BorderRadius.md,
    marginTop: Spacing.lg,
  },
  emptyStateButtonText: {
    fontFamily: Fonts.body,
    fontSize: rf(16),
    color: "#FFFFFF",
    textAlign: "center",
  },
});
