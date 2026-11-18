import { DiscoverBrandReportRow } from "@/components/discover/DiscoverBrandReportRow";
import { track } from "@/lib/analytics";
import {
  BestMatchCard,
  SEARCH_FILTERS,
  SearchFilterChips,
  SearchMessageCard,
  SearchResultRow,
  SearchResultsSkeleton,
  SectionLabel,
  passesSearchFilter,
  searchFlag,
  searchReason,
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
import { nameMatchCount, useProductSearchQuery } from "@/lib/hooks/use-product-search-query";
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

const DEBOUNCE_MS = 350;
const BG = "#FAF8F3";
const BEST_MATCH_MIN = 75;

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
  const { results, parsed, isLoading, isFetchingNextPage, hasNextPage, fetchNextPage, isBarcode, error, refetch } =
    useProductSearchQuery(trimmed, filterList);

  useEffect(() => {
    const t = setTimeout(() => inputRef.current?.focus(), 50);
    return () => clearTimeout(t);
  }, []);

  useEffect(() => {
    void getRecentSearches().then(setRecentSearches);
  }, []);

  useEffect(() => {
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
    (barcode: string) => {
      rememberSearch(inputValue);
      track("search_result_opened", { query: inputValue.trim().toLowerCase(), position: positionOf.current(barcode) });
      router.push({ pathname: "/scan-result", params: { barcode, viewOnly: "1" } });
    },
    [router, inputValue, rememberSearch],
  );

  // Scores come from the canonical record — the same one the result page shows —
  // never from the sparse search hit.
  const resultBarcodes = useMemo(() => results.map((r) => r.barcode), [results]);
  const canonicalScores = useCanonicalScores(resultBarcodes);

  // Diet words in the query switch on their chips ("granola no added sugar").
  const queryFilterKey = parsed.filters.join(",");
  useEffect(() => {
    if (!queryFilterKey) return;
    setRecalls(false);
    setFilters((prev) => new Set([...prev, ...(queryFilterKey.split(",") as SearchFilterId[])]));
  }, [queryFilterKey]);

  const rows = useMemo(() => {
    const queryWords = parsed.terms.split(" ").filter((w) => w.length > 0).length;
    const scored = results.map((r, index) => {
      const s = canonicalScores[r.barcode]?.gut_score;
      // A resolved result already carries its canonical record with the photo URL that was
      // warmed; a late one picks up its record from the cache once it lands.
      const late = r.resolved ? null : getCachedCanonicalProduct(r.barcode);
      const product = late ? { ...late, imageUrl: late.imageUrl ?? r.product.imageUrl } : r.product;
      const exact = nameMatchCount(product, parsed.terms) >= queryWords;
      const score = typeof s === "number" ? Math.round(s) : null;
      // Still being looked up, unless the lookup already gave up (then there's no score to wait for).
      const scoring = score === null && !recentlyFailed(r.barcode);
      const photo = Boolean(product.imageUrl);
      return { barcode: r.barcode, product, index, batch: r.batch, exact, photo, onTime: r.resolved, scoring, score };
    });
    const kept = scored.filter((r) => [...filters].every((f) => passesSearchFilter(f, r.product, r.score)));
    // Within each batch: real packaged products (with a photo) before bare database entries like
    // a store's generic "Tortilla Chips", then products named for the query, then best score;
    // unscored keep search order. Batches stay in arrival order and complete results stay above
    // late ones, so nothing already on screen moves when more arrive.
    return kept.sort((a, b) => {
      if (a.batch !== b.batch) return a.batch - b.batch;
      if (a.onTime !== b.onTime) return a.onTime ? -1 : 1;
      if (a.photo !== b.photo) return a.photo ? -1 : 1;
      if (a.exact !== b.exact) return a.exact ? -1 : 1;
      if (a.score !== null && b.score !== null) return b.score - a.score || a.index - b.index;
      if (a.score !== null) return -1;
      if (b.score !== null) return 1;
      return a.index - b.index;
    });
  }, [results, canonicalScores, filters, parsed.terms]);

  // One event per settled search. Searches with no results show which
  // products and words the catalog is missing.
  const lastTrackedSearch = useRef<string | null>(null);
  useEffect(() => {
    if (!trimmed || isLoading) return;
    const key = `${trimmed.toLowerCase()}|${filterList.slice().sort().join(",")}`;
    if (lastTrackedSearch.current === key) return;
    lastTrackedSearch.current = key;
    track("search_performed", {
      query: trimmed.toLowerCase(),
      results: rows.length,
      filters: filterList,
      is_barcode: isBarcode,
      failed: Boolean(error),
    });
  }, [trimmed, isLoading, filterList, rows.length, isBarcode, error]);

  positionOf.current = (barcode: string) => {
    const i = rows.findIndex((r) => r.barcode === barcode);
    return i < 0 ? null : i + 1;
  };

  const best = rows[0] && rows[0].exact && rows[0].score !== null && rows[0].score >= BEST_MATCH_MIN ? rows[0] : null;
  const listRows = best ? rows.slice(1) : rows;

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

  const hasQuery = trimmed.length >= 2;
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
    if (isLoading && results.length === 0) {
      return (
        <View style={[styles.body, styles.content]}>
          <SearchResultsSkeleton />
        </View>
      );
    }
    if (error && results.length === 0) {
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
    if (results.length === 0) {
      return (
        <View style={[styles.body, styles.content]}>
          <SearchMessageCard
            icon="barcode-outline"
            title="Not rated yet"
            body={`We couldn't find “${trimmed}”. Scan the barcode and we'll score it in seconds.`}
            action="Scan it now"
            onAction={() => router.replace("/(tabs)/scan")}
          />
        </View>
      );
    }

    const filterNames = SEARCH_FILTERS.filter((f) => filters.has(f.id))
      .map((f) => f.label.toLowerCase())
      .join(", ");
    return (
      <FlatList
        style={styles.body}
        contentContainerStyle={[styles.listContent, bottomPad]}
        data={listRows}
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
            {rows.length > 0 ? (
              <SectionLabel>{`${rows.length} ${rows.length === 1 ? "result" : "results"} · best score first`}</SectionLabel>
            ) : null}
            {best ? (
              <BestMatchCard
                product={best.product}
                score={best.score!}
                why={searchReason(best.product)}
                onPress={() => openProduct(best.barcode)}
              />
            ) : null}
          </View>
        }
        renderItem={({ item, index }) => (
          <SearchResultRow
            product={item.product}
            score={item.score}
            flag={searchFlag(item.product, item.score)}
            first={index === 0}
            last={index === listRows.length - 1}
            scoring={item.scoring}
            onPress={() => openProduct(item.barcode)}
          />
        )}
        ListEmptyComponent={
          rows.length === 0 ? (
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
