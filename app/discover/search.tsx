import { DiscoverBrandReportRow } from "@/components/discover/DiscoverBrandReportRow";
import { track } from "@/lib/analytics";
import {
  SEARCH_FILTERS,
  SearchFilterChips,
  SearchMessageCard,
  SearchResultRow,
  SearchResultsSkeleton,
  SectionLabel,
  passesSearchFilter,
  searchFlag,
  type SearchFilterId,
} from "@/components/discover/v2/SearchParts";
import { ShelfColors } from "@/components/discover/v2/ShelfParts";
import { Shimmer } from "@/components/SkeletonCard";
import { Fonts } from "@/constants/theme";
import { getCachedCanonicalProduct, recentlyFailed } from "@/lib/canonical-product";
import { DISCOVER_AISLES, type AisleId } from "@/lib/discover-shelves";
import { getCuratedHomeBrandReports } from "@/lib/home-brand-reports";
import { useBrandReportSearchQuery } from "@/lib/hooks/use-brand-report-search-query";
import { useCanonicalScores } from "@/lib/hooks/use-canonical-scores";
import { useDiscoverShelves } from "@/lib/hooks/use-discover-shelves";
import { usePaidAccess } from "@/lib/hooks/use-paid-access";
import {
  fillSearchRecords,
  getThinSearchRecord,
  hasThinData,
  productRecordKey,
  isSearchPhotoReady,
  warmUpSearchPhotos,
  productMatchesQuery,
  searchDisplayUrl,
  subscribeSearchFill,
  useProductSearchQuery,
} from "@/lib/hooks/use-product-search-query";
import { useRecentScans } from "@/lib/hooks/use-recent-scans-query";
import { loadMyProducts, mergeMyProducts, type MyProduct } from "@/lib/live-search";
import { warmUpProductSearch, type ProductInfo } from "@/lib/product-lookup";
import { rp, rf, rs } from "@/lib/hooks/use-responsive";
import type { BrandReport } from "@/lib/product-recalls";
import { buildRecallDetailRouteParams } from "@/lib/recall-detail-params";
import {
  addRecentSearch,
  clearRecentSearches,
  getRecentSearches,
  removeRecentSearch,
} from "@/lib/recent-searches-storage";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { StatusBar } from "expo-status-bar";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, FlatList, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

/** Just enough to skip the letters of a fast burst; each pause in typing searches. */
const DEBOUNCE_MS = 100;
/** Scores load only for results still on screen this long after typing stops (OFF read limits). */
const FILL_AFTER_MS = 300;
/** How many results get their scores filled per settled search (the visible screen and a bit). */
const FILL_COUNT = 12;
/** A search counts as "performed" (analytics) once typing has stopped this long. */
const SETTLED_MS = 1_500;
/** Your own matching products at the top. */
const MAX_MY_PRODUCTS = 4;
const BG = "#FAF8F3";

/** Suggested searches, each tied to a Discover shelf so the "Top rated" line is real data. */
const SUGGESTED: { term: string; aisle: AisleId; leaf: string }[] = [
  { term: "kombucha", aisle: "drinks", leaf: "kombucha" },
  { term: "peanut butter", aisle: "pantry", leaf: "peanutButter" },
  { term: "crackers", aisle: "snacks", leaf: "crackers" },
  { term: "pasta sauce", aisle: "pantry", leaf: "pastaSauce" },
  { term: "protein bars", aisle: "snacks", leaf: "proteinBars" },
];

function ReportGap() {
  return <View style={styles.reportGap} />;
}

export default function DiscoverProductSearchScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const inputRef = useRef<TextInput>(null);

  const [inputValue, setInputValue] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [recentSearches, setRecentSearches] = useState<string[]>([]);
  const [filters, setFilters] = useState<Set<SearchFilterId>>(() => new Set());
  const [recalls, setRecalls] = useState(false);

  const trimmed = debouncedQuery.trim();
  const filterList = useMemo(() => [...filters], [filters]);
  const {
    results,
    parsed,
    isLoading,
    isUpdating,
    isFetchingNextPage,
    hasNextPage,
    fetchNextPage,
    isBarcode,
    didYouMean,
    error,
    refetch,
  } = useProductSearchQuery(trimmed, filterList);

  useEffect(() => {
    // Connect to the search engine now, so the first letter doesn't pay for it.
    warmUpProductSearch();
    warmUpSearchPhotos();
    const t = setTimeout(() => inputRef.current?.focus(), 50);
    return () => clearTimeout(t);
  }, []);

  // Products this user scanned or opened: matched on the phone, shown first, no network.
  const [storedMine, setStoredMine] = useState<MyProduct[]>([]);
  useEffect(() => {
    void loadMyProducts().then(setStoredMine);
  }, []);
  const { data: recentScans } = useRecentScans(50);
  const myProducts = useMemo(
    () =>
      mergeMyProducts(
        storedMine,
        (recentScans ?? [])
          .filter((r) => r.barcode && (r.product_name || r.food_name))
          .map((r) => ({
            barcode: r.barcode!,
            name: (r.product_name || r.food_name)!,
            brand: r.brand ?? "",
            imageUrl: r.image_url ?? undefined,
            at: Date.parse(r.created_at) || 0,
          })),
      ),
    [storedMine, recentScans],
  );

  // Re-render when a record or sharp photo lands.
  const [, setFillVersion] = useState(0);
  useEffect(() => subscribeSearchFill(() => setFillVersion((v) => v + 1)), []);

  useEffect(() => {
    void getRecentSearches().then(setRecentSearches);
  }, []);

  const typedAt = useRef(0);
  useEffect(() => {
    typedAt.current = Date.now();
    const t = setTimeout(() => setDebouncedQuery(inputValue), DEBOUNCE_MS);
    return () => clearTimeout(t);
  }, [inputValue]);

  const rememberSearch = useCallback((term: string) => {
    const t = term.trim();
    if (!t) return;
    void addRecentSearch(t).then(() => getRecentSearches().then(setRecentSearches));
  }, []);

  const runSearch = useCallback((term: string) => {
    setInputValue(term);
    setDebouncedQuery(term);
    inputRef.current?.blur();
  }, []);

  const clearQuery = () => {
    setInputValue("");
    setDebouncedQuery("");
    inputRef.current?.focus();
  };

  const toggleFilter = (id: SearchFilterId) => {
    setRecalls(false);
    setFilters((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  // Read through a ref: openProduct is defined before the sorted rows exist.
  const positionOf = useRef<(barcode: string) => number | null>(() => null);
  const openProduct = useCallback(
    (barcode: string, hint?: ProductInfo) => {
      rememberSearch(inputValue);
      track("search_result_opened", { query: inputValue.trim().toLowerCase(), position: positionOf.current(barcode) });
      router.push({
        pathname: "/scan-result",
        params: {
          barcode,
          viewOnly: "1",
          // Display only: lets the page name the product if it can't load.
          ...(hint?.name ? { hintName: hint.name } : {}),
          ...(hint?.brand ? { hintBrand: hint.brand } : {}),
          ...(hint?.imageUrl ? { hintImage: hint.imageUrl } : {}),
        },
      });
    },
    [router, inputValue, rememberSearch],
  );

  const hasQuery = trimmed.length >= 2;

  const myMatches = useMemo(() => {
    if (!hasQuery || isBarcode) return [] as MyProduct[];
    return myProducts.filter((p) => productMatchesQuery(p, parsed.terms)).slice(0, MAX_MY_PRODUCTS);
  }, [hasQuery, isBarcode, myProducts, parsed.terms]);

  // Scores come from the canonical record — the same one the result page shows —
  // never from the sparse search hit. Records load once typing pauses (below).
  const resultBarcodes = useMemo(
    () => [...myMatches.map((p) => p.barcode), ...results.map((r) => r.barcode)],
    [myMatches, results],
  );
  const canonicalScores = useCanonicalScores(resultBarcodes, { resolveMissing: false });

  const fillKey = resultBarcodes.slice(0, FILL_COUNT).join(",");
  useEffect(() => {
    if (!fillKey) return;
    const t = setTimeout(() => {
      const mine: ProductInfo[] = myMatches.map(
        (p) => ({ barcode: p.barcode, name: p.name, brand: p.brand, imageUrl: p.imageUrl, nutrition: {}, source: "openfoodfacts" }) as ProductInfo,
      );
      void fillSearchRecords([...mine, ...results.map((r) => r.product)].slice(0, FILL_COUNT));
    }, FILL_AFTER_MS);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `fillKey` captures the visible results
  }, [fillKey]);

  // Scrolling loaded more: fill those too once the list settles.
  const moreKey = results.slice(FILL_COUNT).map((r) => r.barcode).join(",");
  useEffect(() => {
    if (!moreKey) return;
    const t = setTimeout(() => void fillSearchRecords(results.slice(FILL_COUNT).map((r) => r.product)), FILL_AFTER_MS);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `moreKey` captures the extra results
  }, [moreKey]);

  // Diet words in the query switch on their chips ("granola no added sugar").
  const queryFilterKey = parsed.filters.join(",");
  useEffect(() => {
    if (!queryFilterKey) return;
    setRecalls(false);
    setFilters((prev) => new Set([...prev, ...(queryFilterKey.split(",") as SearchFilterId[])]));
  }, [queryFilterKey]);

  type Row = {
    barcode: string;
    product: ProductInfo;
    index: number;
    mine: boolean;
    hasPhoto: boolean;
    scoring: boolean;
    pending: boolean;
    score: number | null;
    thin: boolean;
  };
  const toRow = (hit: ProductInfo, index: number, mine: boolean): Row => {
    const record = getCachedCanonicalProduct(hit.barcode) ?? getThinSearchRecord(hit.barcode);
    const s = canonicalScores[hit.barcode]?.gut_score;
    const score = typeof s === "number" ? Math.round(s) : null;
    // The search photo shows at once; the sharp record photo replaces it once downloaded.
    const hitUrl = searchDisplayUrl(hit.imageUrl);
    const recordUrl = searchDisplayUrl(record?.imageUrl);
    const imageUrl = recordUrl && isSearchPhotoReady(recordUrl) ? recordUrl : (hitUrl ?? undefined);
    const product = { ...(record ?? hit), imageUrl };
    // Still being looked up, unless the lookup already gave up (then there's no score to wait for).
    const scoring = score === null && !recentlyFailed(hit.barcode);
    const thin = Boolean(record && hasThinData(record));
    return {
      barcode: hit.barcode,
      product,
      index,
      mine,
      hasPhoto: Boolean(hitUrl),
      scoring: scoring && !thin,
      pending: !record && scoring,
      score: thin ? null : score,
      thin,
    };
  };

  const rows = (() => {
    const mineKeys = new Set(myMatches.map((p) => p.barcode));
    const mine = myMatches.map((p, i) =>
      toRow({ barcode: p.barcode, name: p.name, brand: p.brand, imageUrl: p.imageUrl, nutrition: {}, source: "openfoodfacts" } as ProductInfo, i, true),
    );
    // One product under several barcodes and names: once records load, keep the first.
    const seenRecords = new Set<string>();
    for (const r of mine) {
      const key = productRecordKey(r.product);
      if (key) seenRecords.add(key);
    }
    const found = results
      .filter((r) => !mineKeys.has(r.barcode))
      .map((r, i) => toRow(r.product, i, false))
      .filter((r) => {
        const key = r.pending ? null : productRecordKey(r.product);
        if (!key) return true;
        if (seenRecords.has(key)) return false;
        seenRecords.add(key);
        return true;
      });
    // A card whose record hasn't arrived can't be checked yet: keep it until it can.
    const keep = (r: Row) =>
      [...filters].every((f) => (r.pending || (f === "top" && r.scoring) ? true : passesSearchFilter(f, r.product, r.score)));
    const healthiest = filters.has("top");
    const order = (a: Row, b: Row) => {
      if (healthiest) {
        // Scores slide in as they land: scored first (best first), then the rest in search order.
        if (a.score !== null && b.score !== null) return b.score - a.score || a.index - b.index;
        if (a.score !== null) return -1;
        if (b.score !== null) return 1;
      }
      // Products we can't score properly sink below the rest.
      if (a.thin !== b.thin) return a.thin ? 1 : -1;
      // Real packaged products (with a photo) before bare database entries; otherwise best
      // match, then most scanned, as the search returned them.
      if (a.hasPhoto !== b.hasPhoto) return a.hasPhoto ? -1 : 1;
      return a.index - b.index;
    };
    return {
      mine: mine.filter(keep).sort((a, b) => (healthiest ? order(a, b) : a.index - b.index)),
      found: found.filter(keep).sort(order),
    };
  })();
  const allRows = [...rows.mine, ...rows.found];

  // One event per settled search (typing stopped). Searches with no results show which
  // products and words the catalog is missing; first_results_ms is how long the list took.
  const firstResultsMs = useRef<number | null>(null);
  useEffect(() => {
    firstResultsMs.current = null;
  }, [trimmed]);
  useEffect(() => {
    if (firstResultsMs.current === null && !isUpdating && !isLoading && results.length > 0) {
      firstResultsMs.current = Date.now() - typedAt.current;
    }
  }, [results, isUpdating, isLoading]);
  const lastTrackedSearch = useRef<string | null>(null);
  const rowCount = allRows.length;
  useEffect(() => {
    if (!trimmed || isLoading || isUpdating) return;
    const key = `${trimmed.toLowerCase()}|${filterList.slice().sort().join(",")}`;
    if (lastTrackedSearch.current === key) return;
    const t = setTimeout(() => {
      lastTrackedSearch.current = key;
      track("search_performed", {
        query: trimmed.toLowerCase(),
        results: rowCount,
        filters: filterList,
        is_barcode: isBarcode,
        failed: Boolean(error),
        did_you_mean: didYouMean,
        first_results_ms: firstResultsMs.current,
        your_products: myMatches.length,
      });
    }, SETTLED_MS);
    return () => clearTimeout(t);
  }, [trimmed, isLoading, isUpdating, filterList, rowCount, isBarcode, error, didYouMean, myMatches.length]);

  positionOf.current = (barcode: string) => {
    const i = allRows.findIndex((r) => r.barcode === barcode);
    return i < 0 ? null : i + 1;
  };

  // Discover shelves power the suggested searches and aisle counts.
  const { ready: shelvesReady, shelfFor } = useDiscoverShelves();
  const suggestions = useMemo(
    () =>
      SUGGESTED.map((s) => {
        const top = shelfFor(s.aisle)?.ranked.find((r) => r.product.leaf === s.leaf);
        return {
          ...s,
          note: top ? `Top rated: ${top.product.brand} · ${top.score}` : null,
        };
      }),
    [shelfFor],
  );

  // Brand reports (FDA recalls).
  const { hasPaidAccess } = usePaidAccess();
  const teaserReports = useMemo(
    () =>
      getCuratedHomeBrandReports()
        .filter((r) => {
          const c = r.classification.toLowerCase();
          return c.includes("class i") && !c.includes("class ii");
        })
        .slice(0, 3),
    [],
  );
  const { results: brandReportResults, isLoading: brandReportsLoading } = useBrandReportSearchQuery(
    recalls ? trimmed : "",
  );
  const openReport = useCallback(
    (report: BrandReport) => {
      if (!hasPaidAccess) {
        router.push("/paywall");
        return;
      }
      router.push({ pathname: "/recall-detail", params: buildRecallDetailRouteParams(report) });
    },
    [router, hasPaidAccess],
  );
  const openRecalls = () => {
    setRecalls(true);
    inputRef.current?.focus();
  };

  const bottomPad = { paddingBottom: insets.bottom + rs(32) };

  const renderBody = () => {
    // ── Recalls mode ──
    if (recalls) {
      if (!hasQuery) {
        return (
          <ScrollView
            style={styles.body}
            contentContainerStyle={[styles.content, bottomPad]}
            keyboardDismissMode="on-drag"
            keyboardShouldPersistTaps="handled"
          >
            <SectionLabel>Serious recalls (Class I)</SectionLabel>
            <View style={styles.reports}>
              {teaserReports.map((report) => (
                <DiscoverBrandReportRow
                  key={report.id}
                  report={report}
                  locked={!hasPaidAccess}
                  onPress={() => openReport(report)}
                />
              ))}
            </View>
            <Text style={styles.hint}>Type a brand or product to search active FDA food recalls.</Text>
          </ScrollView>
        );
      }
      if (brandReportsLoading) {
        return (
          <View style={[styles.body, styles.content]}>
            <Shimmer width={rs(120)} height={rs(12)} />
            {Array.from({ length: 4 }).map((_, i) => (
              <Shimmer key={i} width="100%" height={rs(76)} borderRadius={rs(16)} />
            ))}
          </View>
        );
      }
      if (brandReportResults.length === 0) {
        return (
          <View style={[styles.body, styles.content]}>
            <SearchMessageCard
              icon="shield-checkmark-outline"
              title="No active recalls found"
              body={`No ongoing FDA food recalls match “${trimmed}”.`}
            />
          </View>
        );
      }
      return (
        <FlatList
          style={styles.body}
          contentContainerStyle={[styles.listContent, bottomPad]}
          data={brandReportResults}
          keyExtractor={(item) => item.id + item.recallNumber}
          keyboardDismissMode="on-drag"
          ListHeaderComponentStyle={styles.reportsHead}
          ListHeaderComponent={
            <SectionLabel>
              {brandReportResults.length === 1 ? "1 recall" : `${brandReportResults.length} recalls`}
            </SectionLabel>
          }
          renderItem={({ item }) => (
            <DiscoverBrandReportRow report={item} locked={!hasPaidAccess} onPress={() => openReport(item)} />
          )}
          ItemSeparatorComponent={ReportGap}
        />
      );
    }

    // ── Empty query ──
    if (!hasQuery) {
      return (
        <ScrollView
          style={styles.body}
          contentContainerStyle={[styles.content, styles.sections, bottomPad]}
          keyboardDismissMode="on-drag"
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {recentSearches.length > 0 ? (
            <View style={styles.section}>
              <SectionLabel
                action={
                  <Pressable
                    onPress={() => void clearRecentSearches().then(() => setRecentSearches([]))}
                    hitSlop={8}
                    accessibilityRole="button"
                    accessibilityLabel="Clear recent searches"
                  >
                    <Text style={styles.labelAction}>Clear</Text>
                  </Pressable>
                }
              >
                Recent
              </SectionLabel>
              <View style={styles.recentWrap}>
                {recentSearches.map((term) => (
                  <View key={term} style={styles.recentChip}>
                    <Pressable
                      style={styles.recentMain}
                      onPress={() => runSearch(term)}
                      accessibilityRole="button"
                      accessibilityLabel={`Search ${term}`}
                    >
                      <Ionicons name="time-outline" size={rs(14)} color={ShelfColors.secondary} />
                      <Text style={styles.recentText} numberOfLines={1}>
                        {term}
                      </Text>
                    </Pressable>
                    <Pressable
                      onPress={() =>
                        void removeRecentSearch(term).then(() => getRecentSearches().then(setRecentSearches))
                      }
                      hitSlop={8}
                      accessibilityRole="button"
                      accessibilityLabel={`Remove ${term}`}
                    >
                      <Ionicons name="close" size={rs(14)} color={ShelfColors.secondary} />
                    </Pressable>
                  </View>
                ))}
              </View>
            </View>
          ) : null}

          <View style={styles.section}>
            <SectionLabel>Try searching</SectionLabel>
            <View>
              {suggestions.map((s, i) => (
                <Pressable
                  key={s.term}
                  style={({ pressed }) => [
                    styles.suggestRow,
                    i === suggestions.length - 1 && styles.suggestLast,
                    pressed && styles.pressed,
                  ]}
                  onPress={() => runSearch(s.term)}
                  accessibilityRole="button"
                  accessibilityLabel={`Search ${s.term}`}
                >
                  <Text style={styles.suggestRank}>{i + 1}</Text>
                  <View style={styles.suggestText}>
                    <Text style={styles.suggestTerm}>{s.term.charAt(0).toUpperCase() + s.term.slice(1)}</Text>
                    {s.note ? (
                      <Text style={styles.suggestNote} numberOfLines={1}>
                        {s.note}
                      </Text>
                    ) : !shelvesReady ? (
                      <Shimmer width={rs(130)} height={rs(11)} style={styles.suggestShimmer} />
                    ) : null}
                  </View>
                  <Ionicons name="arrow-forward" size={rs(16)} color={ShelfColors.secondary} />
                </Pressable>
              ))}
            </View>
          </View>

          <View style={styles.section}>
            <SectionLabel>Browse aisles</SectionLabel>
            <View style={styles.aisleGrid}>
              {DISCOVER_AISLES.map((aisle) => {
                const count = shelfFor(aisle.id)?.ranked.length;
                return (
                  <Pressable
                    key={aisle.id}
                    style={({ pressed }) => [styles.aisleTile, pressed && styles.pressed]}
                    onPress={() => router.push({ pathname: "/discover/shelf", params: { aisle: aisle.id } })}
                    accessibilityRole="button"
                    accessibilityLabel={`Browse ${aisle.label}`}
                  >
                    <View style={[styles.aisleIcon, { backgroundColor: aisle.tint }]}>
                      <Ionicons
                        name={aisle.icon as keyof typeof Ionicons.glyphMap}
                        size={rs(18)}
                        color={ShelfColors.primary}
                      />
                    </View>
                    <Text style={styles.aisleLabel} numberOfLines={1}>
                      {aisle.label}
                    </Text>
                    {count !== undefined ? (
                      <Text style={styles.aisleCount}>{count} products</Text>
                    ) : (
                      <Shimmer width={rs(56)} height={rs(11)} style={styles.aisleShimmer} />
                    )}
                  </Pressable>
                );
              })}
            </View>
          </View>

          {teaserReports.length > 0 ? (
            <Pressable
              style={({ pressed }) => [styles.safety, pressed && styles.pressed]}
              onPress={openRecalls}
              accessibilityRole="button"
              accessibilityLabel="Search brand safety reports"
            >
              <View style={styles.safetyIcon}>
                <Ionicons name="shield-checkmark-outline" size={rs(18)} color="#A32D2D" />
              </View>
              <View style={styles.safetyText}>
                <Text style={styles.safetyTitle}>Brand safety</Text>
                <Text style={styles.safetyBody}>Search active FDA food recalls by brand</Text>
              </View>
              {!hasPaidAccess ? (
                <View style={styles.proPill}>
                  <Text style={styles.proText}>Pro</Text>
                </View>
              ) : (
                <Ionicons name="chevron-forward" size={rs(16)} color={ShelfColors.secondary} />
              )}
            </Pressable>
          ) : null}
        </ScrollView>
      );
    }

    // ── Products ──
    const didYouMeanRow = didYouMean ? (
      <Pressable
        style={({ pressed }) => [styles.didYouMean, pressed && styles.pressed]}
        onPress={() => {
          track("search_did_you_mean_tapped", { query: trimmed.toLowerCase(), suggestion: didYouMean });
          setInputValue(didYouMean);
          setDebouncedQuery(didYouMean);
        }}
        accessibilityRole="button"
        accessibilityLabel={`Did you mean ${didYouMean}?`}
      >
        <Ionicons name="sparkles-outline" size={rs(15)} color={ShelfColors.primary} />
        <Text style={styles.didYouMeanText}>
          Did you mean <Text style={styles.didYouMeanTerm}>{didYouMean}</Text>?
        </Text>
      </Pressable>
    ) : null;

    if (isLoading && allRows.length === 0) {
      return (
        <View style={[styles.body, styles.content]}>
          <SearchResultsSkeleton />
        </View>
      );
    }
    if (error && allRows.length === 0) {
      return (
        <View style={[styles.body, styles.content]}>
          <SearchMessageCard
            icon="cloud-offline-outline"
            title="Search didn't load"
            body="Check your connection and try again."
            action="Try again"
            onAction={() => void refetch()}
          />
        </View>
      );
    }
    if (results.length === 0 && rows.mine.length === 0 && !isUpdating) {
      return (
        <View style={[styles.body, styles.content]}>
          {didYouMeanRow}
          {!didYouMean ? (
            <SearchMessageCard icon="search-outline" title="No products found" body={`Nothing matches “${trimmed}” yet.`} />
          ) : null}
        </View>
      );
    }

    const filterNames = SEARCH_FILTERS.filter((f) => filters.has(f.id))
      .map((f) => f.label.toLowerCase())
      .join(", ");
    const renderRow = (item: Row, index: number, count: number) => (
      <SearchResultRow
        key={item.barcode}
        product={item.product}
        score={item.score}
        flag={searchFlag(item.product, item.score)}
        thin={item.thin}
        first={index === 0}
        last={index === count - 1}
        scoring={item.scoring}
        onPress={() => openProduct(item.barcode, item.product)}
      />
    );
    return (
      <FlatList
        style={styles.body}
        contentContainerStyle={[styles.listContent, bottomPad]}
        data={rows.found}
        keyExtractor={(item) => item.barcode}
        keyboardDismissMode="on-drag"
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        initialNumToRender={10}
        maxToRenderPerBatch={8}
        windowSize={10}
        onEndReached={() => {
          if (hasNextPage && !isFetchingNextPage) fetchNextPage();
        }}
        onEndReachedThreshold={0.4}
        ListHeaderComponent={
          <View style={styles.resultsHead}>
            {isBarcode ? (
              <View style={styles.exactPill}>
                <Ionicons name="barcode-outline" size={rs(13)} color={ShelfColors.primary} />
                <Text style={styles.exactText}>Exact match</Text>
              </View>
            ) : null}
            {didYouMeanRow}
            {rows.mine.length > 0 ? (
              <View style={styles.mineBlock}>
                <SectionLabel>Your products</SectionLabel>
                <View>{rows.mine.map((r, i) => renderRow(r, i, rows.mine.length))}</View>
              </View>
            ) : null}
            {rows.found.length > 0 && rows.mine.length > 0 ? <SectionLabel>More results</SectionLabel> : null}
          </View>
        }
        renderItem={({ item, index }) => renderRow(item, index, rows.found.length)}
        ListEmptyComponent={
          allRows.length === 0 && results.length > 0 ? (
            <SearchMessageCard
              icon="options-outline"
              title="No matches with these filters"
              body={
                [...filters].some((f) => f !== "top")
                  ? `None of the ${results.length} results are confirmed ${filterNames}. Products without an ingredient list are left out.`
                  : `None of the ${results.length} results score 75 or higher yet.`
              }
              action="Clear filters"
              onAction={() => setFilters(new Set())}
            />
          ) : null
        }
        ListFooterComponent={
          isFetchingNextPage ? (
            <ActivityIndicator size="small" color={ShelfColors.primary} style={styles.footerSpinner} />
          ) : null
        }
      />
    );
  };

  return (
    <View style={styles.screen}>
      <StatusBar style="dark" />
      <View style={[styles.header, { paddingTop: insets.top + rs(8) }]}>
        <View style={styles.searchRow}>
          <Pressable
            onPress={() => router.back()}
            style={({ pressed }) => [styles.back, pressed && styles.pressed]}
            hitSlop={6}
            accessibilityRole="button"
            accessibilityLabel="Back"
          >
            <Ionicons name="chevron-back" size={rs(20)} color={ShelfColors.text} />
          </Pressable>
          <View style={styles.field}>
            <Ionicons
              name={recalls ? "shield-checkmark-outline" : "search"}
              size={rs(18)}
              color={ShelfColors.primary}
            />
            <TextInput
              ref={inputRef}
              style={styles.input}
              value={inputValue}
              onChangeText={setInputValue}
              onSubmitEditing={() => rememberSearch(inputValue)}
              placeholder={recalls ? "Search a brand for recalls" : "Try “granola no added sugar”"}
              placeholderTextColor="#8A9A8D"
              returnKeyType="search"
              autoCorrect={false}
              autoCapitalize="none"
              clearButtonMode="never"
              accessibilityLabel={recalls ? "Search recalls" : "Search products and brands"}
            />
            {inputValue.length > 0 ? (
              <Pressable
                onPress={clearQuery}
                style={styles.clear}
                hitSlop={8}
                accessibilityRole="button"
                accessibilityLabel="Clear search"
              >
                <Ionicons name="close" size={rs(14)} color={ShelfColors.text} />
              </Pressable>
            ) : null}
          </View>
        </View>
        <SearchFilterChips
          active={filters}
          onToggle={toggleFilter}
          recalls={recalls}
          onToggleRecalls={() => setRecalls((r) => !r)}
        />
      </View>
      {renderBody()}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: BG },
  pressed: { opacity: 0.6 },
  header: { paddingHorizontal: rs(20), paddingBottom: rs(14), gap: rs(14), backgroundColor: BG },
  searchRow: { flexDirection: "row", alignItems: "center", gap: rs(10) },
  back: {
    width: rs(40),
    height: rs(40),
    borderRadius: rs(20),
    borderWidth: 1,
    borderColor: ShelfColors.border,
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
  },
  field: {
    flex: 1,
    height: rs(50),
    flexDirection: "row",
    alignItems: "center",
    gap: rs(10),
    paddingLeft: rs(14),
    paddingRight: rs(11),
    borderRadius: rs(16),
    borderWidth: 2,
    borderColor: ShelfColors.primary,
    backgroundColor: "#FFFFFF",
  },
  input: {
    flex: 1,
    fontFamily: Fonts.cardTitle,
    fontSize: rf(15),
    color: ShelfColors.text,
    paddingVertical: 0,
  },
  clear: {
    width: rs(28),
    height: rs(28),
    borderRadius: rs(14),
    backgroundColor: ShelfColors.divider,
    alignItems: "center",
    justifyContent: "center",
  },

  body: { flex: 1 },
  content: { paddingHorizontal: rs(20), paddingTop: rs(6), gap: rs(12) },
  // FlatList cells are siblings, so no `gap` here — it would split the results card.
  listContent: { paddingHorizontal: rs(20), paddingTop: rs(6) },
  reportsHead: { marginBottom: rs(12) },
  reportGap: { height: rs(8) },
  sections: { gap: rs(26) },
  section: { gap: rs(12) },
  labelAction: { fontFamily: Fonts.cardTitle, fontSize: rf(13), color: ShelfColors.primary },

  recentWrap: { flexDirection: "row", flexWrap: "wrap", gap: rs(8) },
  recentChip: {
    height: rs(36),
    maxWidth: "100%",
    flexDirection: "row",
    alignItems: "center",
    gap: rs(8),
    paddingHorizontal: rs(12),
    borderRadius: rp(999),
    borderWidth: 1,
    borderColor: ShelfColors.border,
    backgroundColor: "#FFFFFF",
  },
  recentMain: { flexDirection: "row", alignItems: "center", gap: rs(6), flexShrink: 1 },
  recentText: { fontFamily: Fonts.cardTitle, fontSize: rf(14), color: ShelfColors.text, flexShrink: 1 },

  suggestRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: rs(14),
    paddingVertical: rs(12),
    borderBottomWidth: 1,
    borderBottomColor: ShelfColors.divider,
  },
  suggestLast: { borderBottomWidth: 0 },
  suggestRank: { width: rs(16), fontFamily: Fonts.pageTitle, fontSize: rf(16), color: ShelfColors.primary },
  suggestText: { flex: 1, minWidth: 0 },
  suggestTerm: { fontFamily: Fonts.cardTitle, fontSize: rf(15), color: ShelfColors.text },
  suggestNote: { fontFamily: Fonts.body, fontSize: rf(12), color: ShelfColors.secondary, marginTop: rs(2) },
  suggestShimmer: { marginTop: rs(5) },

  aisleGrid: { flexDirection: "row", flexWrap: "wrap", gap: rs(10) },
  aisleTile: {
    width: "31.5%",
    flexGrow: 1,
    padding: rs(12),
    borderRadius: rs(16),
    borderWidth: 1,
    borderColor: ShelfColors.border,
    backgroundColor: "#FFFFFF",
  },
  aisleIcon: {
    width: rs(36),
    height: rs(36),
    borderRadius: rs(11),
    alignItems: "center",
    justifyContent: "center",
    marginBottom: rs(10),
  },
  aisleLabel: { fontFamily: Fonts.cardTitle, fontSize: rf(14), color: ShelfColors.text },
  aisleCount: { fontFamily: Fonts.body, fontSize: rf(12), color: ShelfColors.secondary, marginTop: rs(2) },
  aisleShimmer: { marginTop: rs(5) },

  safety: {
    flexDirection: "row",
    alignItems: "center",
    gap: rs(12),
    padding: rs(14),
    borderRadius: rs(18),
    borderWidth: 1,
    borderColor: ShelfColors.border,
    backgroundColor: "#FFFFFF",
  },
  safetyIcon: {
    width: rs(36),
    height: rs(36),
    borderRadius: rs(11),
    backgroundColor: "#FCEBEB",
    alignItems: "center",
    justifyContent: "center",
  },
  safetyText: { flex: 1, minWidth: 0 },
  safetyTitle: { fontFamily: Fonts.cardTitle, fontSize: rf(14), color: ShelfColors.text },
  safetyBody: { fontFamily: Fonts.body, fontSize: rf(12), color: ShelfColors.secondary, marginTop: rs(2) },
  proPill: { backgroundColor: "#FCEBEB", borderRadius: rp(999), paddingHorizontal: rs(9), paddingVertical: rs(3) },
  proText: { fontFamily: Fonts.pageTitle, fontSize: rf(11), color: "#A32D2D" },

  reports: { gap: rs(8) },
  hint: { fontFamily: Fonts.body, fontSize: rf(12), color: ShelfColors.secondary, textAlign: "center" },

  didYouMean: {
    flexDirection: "row",
    alignItems: "center",
    gap: rs(8),
    paddingVertical: rs(10),
    paddingHorizontal: rs(14),
    borderRadius: rs(14),
    backgroundColor: "#FFFFFF",
    marginBottom: rs(10),
  },
  didYouMeanText: { fontFamily: Fonts.body, fontSize: rf(14), color: ShelfColors.text },
  didYouMeanTerm: { fontFamily: Fonts.cardTitle, color: ShelfColors.primary },
  mineBlock: { gap: rs(10), marginBottom: rs(14) },
  resultsHead: { gap: rs(12), marginBottom: rs(12) },
  exactPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: rs(5),
    alignSelf: "flex-start",
    backgroundColor: ShelfColors.goodBg,
    paddingHorizontal: rs(10),
    paddingVertical: rs(4),
    borderRadius: rp(999),
  },
  exactText: { fontFamily: Fonts.cardTitle, fontSize: rf(12), color: ShelfColors.primary },
  footerSpinner: { paddingVertical: rs(20) },
});
