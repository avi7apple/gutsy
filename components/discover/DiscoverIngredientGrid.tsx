import { DiscoverIngredientCard } from "@/components/discover/DiscoverIngredientCard";
import { HomeSectionLabel } from "@/components/home/HomeSectionLabel";
import type { DiscoverIngredient } from "@/lib/discover-ingredients";
import { rs } from "@/lib/hooks/use-responsive";
import React from "react";
import { FlatList, StyleSheet, View } from "react-native";

interface DiscoverIngredientGridProps {
  ingredients: DiscoverIngredient[];
  onPress: (name: string) => void;
}

export function DiscoverIngredientGrid({ ingredients, onPress }: DiscoverIngredientGridProps) {
  if (ingredients.length === 0) return null;

  return (
    <View style={styles.section}>
      <HomeSectionLabel title="Ingredients to know" />
      <FlatList
        data={ingredients}
        keyExtractor={(item) => item.name}
        numColumns={2}
        scrollEnabled={false}
        columnWrapperStyle={styles.row}
        contentContainerStyle={styles.list}
        renderItem={({ item, index }) => (
          <DiscoverIngredientCard
            item={item}
            index={index}
            onPress={onPress}
            style={styles.card}
          />
        )}
      />
    </View>
  );
}

const GAP = rs(12);

const styles = StyleSheet.create({
  section: {
    marginBottom: rs(28),
  },
  list: {
    gap: GAP,
  },
  row: {
    gap: GAP,
  },
  card: {
    flex: 1,
    maxWidth: "48%",
  },
});
