import { getShoppingList, subscribeToShoppingList, type ShoppingListItem } from "@/lib/shopping-list";
import { useFocusEffect } from "expo-router";
import { useCallback, useEffect, useState } from "react";

/** `undefined` while loading. */
export function useShoppingList(): ShoppingListItem[] | undefined {
  const [items, setItems] = useState<ShoppingListItem[] | undefined>(undefined);

  useEffect(() => subscribeToShoppingList(setItems), []);

  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      void getShoppingList().then((list) => {
        if (!cancelled) setItems(list);
      });
      return () => {
        cancelled = true;
      };
    }, []),
  );

  return items;
}
