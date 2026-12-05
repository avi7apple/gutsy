import { useNavigation } from "expo-router";
import { useEffect } from "react";
import { InteractionManager } from "react-native";

/**
 * Home is the bottom of the app: nothing sits under it.
 *
 * Onboarding, the paywall, create account and sign-in all hand over with
 * `router.replace("/(tabs)")`, which swaps only the top screen. Everything
 * the person went through stayed underneath, so swiping right on Home slid
 * back to the paywall. Whenever the tabs come to the front with screens under
 * them, those screens are dropped (the tabs keep their own state).
 *
 * Call it from the tabs layout: its `useNavigation()` is the root stack.
 */
export function useHomeAtBottom() {
  const navigation = useNavigation();

  useEffect(() => {
    const clear = () => {
      const state = navigation.getState();
      if (!state || state.index === 0) return;
      const top = state.routes[state.index];
      if (top?.name !== "(tabs)") return;
      navigation.reset({ ...state, index: 0, routes: [top] } as never);
    };
    // After the slide-in, so the reset doesn't cut the animation short.
    const run = () => InteractionManager.runAfterInteractions(clear);
    run();
    const offFocus = navigation.addListener("focus", run);
    const offTransition = navigation.addListener("transitionEnd" as never, run);
    return () => {
      offFocus();
      offTransition();
    };
  }, [navigation]);
}
