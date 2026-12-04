import * as Haptics from 'expo-haptics';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Animated, PanResponder, Platform, View } from 'react-native';

const HOLD_MS = 280;
const SLOP = 8;

/**
 * A vertical list the host re-orders by holding a row and dragging it up or down (no arrows).
 * A quick swipe still scrolls the page; a hold lifts the row, and the rows it passes make room.
 * `onDragging` tells the screen to stop scrolling while a row is held.
 */
export function DragList<T>({ items, keyOf, render, onMove, enabled, gap = 8, onDragging, a11y }: {
  items: T[];
  keyOf: (item: T) => string;
  render: (item: T, index: number, lifted: boolean) => ReactNode;
  onMove: (from: number, to: number) => void;
  enabled: boolean;
  gap?: number;
  onDragging?: (on: boolean) => void;
  a11y?: { earlier: string; later: string };
}) {
  const [pitch, setPitch] = useState(68); // row height + gap, measured from the first row
  const [drag, setDrag] = useState<{ from: number; to: number } | null>(null);
  const dy = useRef(new Animated.Value(0)).current;

  // Live values for the responders (they are created once per row).
  const live = useRef({ pitch, drag, count: items.length, onMove, onDragging });
  live.current = { pitch, drag, count: items.length, onMove, onDragging };

  const responders = useMemo(() => items.map((_, index) => {
    let timer: ReturnType<typeof setTimeout> | null = null;
    let active = false;
    const clear = () => { if (timer) clearTimeout(timer); timer = null; };
    const finish = (commit: boolean) => {
      clear();
      if (!active) return;
      active = false;
      const d = live.current.drag;
      setDrag(null);
      dy.setValue(0);
      live.current.onDragging?.(false);
      if (commit && d && d.to !== d.from) live.current.onMove(d.from, d.to);
    };
    return PanResponder.create({
      onStartShouldSetPanResponder: () => enabled,
      onPanResponderGrant: () => {
        active = false;
        clear();
        timer = setTimeout(() => {
          active = true;
          if (Platform.OS !== 'web') Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
          live.current.onDragging?.(true);
          setDrag({ from: index, to: index });
        }, HOLD_MS);
      },
      onPanResponderMove: (_, g) => {
        if (!active) {
          if (Math.abs(g.dy) > SLOP || Math.abs(g.dx) > SLOP) clear(); // a swipe, not a hold
          return;
        }
        dy.setValue(g.dy);
        const { pitch: p, count } = live.current;
        const to = Math.max(0, Math.min(count - 1, index + Math.round(g.dy / p)));
        setDrag((old) => {
          if (!old || old.to === to) return old;
          if (Platform.OS !== 'web') Haptics.selectionAsync().catch(() => {});
          return { ...old, to };
        });
      },
      onPanResponderRelease: () => finish(true),
      onPanResponderTerminate: () => finish(false),
      onPanResponderTerminationRequest: () => !active,
      onShouldBlockNativeResponder: () => false,
    });
  }), [items.length, enabled]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => () => onDragging?.(false), []); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <View style={{ gap }}>
      {items.map((item, i) => {
        const lifted = drag?.from === i;
        // Rows between the held row and where it is going slide one place to make room.
        let shift = 0;
        if (drag && !lifted) {
          if (drag.from < drag.to && i > drag.from && i <= drag.to) shift = -pitch;
          if (drag.from > drag.to && i < drag.from && i >= drag.to) shift = pitch;
        }
        return (
          <Animated.View
            key={keyOf(item)}
            {...(responders[i]?.panHandlers ?? {})}
            onLayout={i === 0 ? (e) => setPitch(Math.round(e.nativeEvent.layout.height) + gap) : undefined}
            accessibilityActions={enabled && a11y ? [{ name: 'earlier', label: a11y.earlier }, { name: 'later', label: a11y.later }] : undefined}
            onAccessibilityAction={(e) => {
              if (e.nativeEvent.actionName === 'earlier' && i > 0) onMove(i, i - 1);
              if (e.nativeEvent.actionName === 'later' && i < items.length - 1) onMove(i, i + 1);
            }}
            style={{
              zIndex: lifted ? 10 : 0,
              transform: lifted ? [{ translateY: dy }, { scale: 1.03 }] : [{ translateY: shift }],
              ...(lifted ? { shadowColor: '#000', shadowOpacity: 0.18, shadowRadius: 14, shadowOffset: { width: 0, height: 6 }, elevation: 8 } : null),
            }}
          >
            {render(item, i, lifted)}
          </Animated.View>
        );
      })}
    </View>
  );
}
