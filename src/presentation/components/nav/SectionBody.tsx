import React, { useEffect, useRef } from "react";
import { Animated, Easing, Platform, StyleSheet } from "react-native";
import { useReducedMotion } from "../ui/useReducedMotion";

/** Keep maps and forms mounted. Only animate changes of the active section. */
export function SectionBody({ section, children }: React.PropsWithChildren<{ section: string }>) {
  const reduced = useReducedMotion();
  const previous = useRef(section);
  const progress = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    const switched = previous.current !== section;
    previous.current = section;
    if (reduced || !switched) {
      progress.setValue(1);
      return;
    }
    progress.setValue(0);
    const transition = Animated.timing(progress, {
      toValue: 1,
      duration: 210,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: Platform.OS !== "web",
    });
    transition.start();
    return () => transition.stop();
  }, [progress, reduced, section]);

  return (
    <Animated.View
      style={[
        styles.content,
        {
          opacity: progress.interpolate({ inputRange: [0, 1], outputRange: [0.45, 1] }),
          transform: [
            { translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [8, 0] }) },
          ],
        },
      ]}
    >
      {children}
    </Animated.View>
  );
}

const styles = StyleSheet.create({ content: { flex: 1 } });
