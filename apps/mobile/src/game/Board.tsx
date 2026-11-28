import { Icon as Feather } from '../icons';
import { Pressable, StyleSheet, View } from 'react-native';
import { useApp, useLocalized } from '../app-context';
import { color, inkOn, radius, rankColor, space } from '../theme';
import { Avatar, ltr, Pop, Txt } from '../ui';
import type { LiveView } from '../useGame';
import { people } from './helpers';

const pts = (n: number) => ltr(n > 0 ? `+${n}` : `${n}`);

/**
 * The 12 ranked answers, in two columns (1–6 and 7–12) so the whole list fits on a phone screen
 * without scrolling. Host: every answer visible, unclaimed ones are one-tap buttons (no
 * confirmation dialog, brief §10F). Players: only claimed answers are visible.
 */
export function Board({ view, onPick, disabled, selectedRank }: { view: LiveView; onPick?: (rank: number) => void; disabled?: boolean; selectedRank?: number | null }) {
  const { t } = useApp();
  const L = useLocalized();
  const p = people(view);
  const round = view.round!;
  const host = view.role === 'host';
  const column = (slots: typeof round.slots) => (
    <View style={{ flex: 1, gap: space(1.5) }}>
      {slots.map((s) => {
        const claimed = !!s.claimedBy;
        const tappable = host && !claimed && !!onPick && !disabled && !round.finished;
        const tint = rankColor(s.rank);
        const text = s.text ? L(s.text) : null;
        // Gold outline: the likely match for a typed answer, or (open question) the answer the host picked.
        const suggested = host && !round.finished && (selectedRank != null ? selectedRank === s.rank : round.suggestedRank === s.rank);
        return (
          <Pressable
            key={s.rank}
            disabled={!tappable}
            onPress={() => onPick?.(s.rank)}
            accessibilityRole={tappable ? 'button' : 'text'}
            accessibilityLabel={`#${s.rank} ${text ?? t('game.hidden')} ${pts(s.points)}`}
            style={({ pressed }) => [
              styles.slot,
              claimed ? { backgroundColor: color.surface2 + '88', borderColor: tint + '88' } : null,
              host && !claimed && !round.finished ? { borderColor: color.line, borderStyle: 'dashed' } : null,
              suggested ? { borderColor: color.gold, borderStyle: 'solid', borderWidth: 2, backgroundColor: color.gold + '1A' } : null,
              { opacity: pressed ? 0.75 : 1 },
            ]}
          >
            <View style={[styles.rank, { backgroundColor: claimed || round.finished ? tint : 'transparent', borderColor: tint }]}>
              <Txt v="number" color={claimed || round.finished ? inkOn(tint) : tint} style={{ fontSize: 12, lineHeight: 15 }}>{s.rank}</Txt>
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              {text ? (
                <Pop trigger={s.claimedBy}>
                  <Txt v="small" numberOfLines={2} color={claimed || host ? color.text : color.textDim} style={[{ fontSize: 13, lineHeight: 16 }, !claimed && round.finished ? { opacity: 0.6 } : null]}>{text}</Txt>
                </Pop>
              ) : (
                <Feather name="lock" size={13} color={color.textFaint} />
              )}
              {s.valueNote && (claimed || host || round.finished) ? <Txt v="small" faint numberOfLines={1} style={{ fontSize: 10, lineHeight: 13 }}>{ltr(s.valueNote)}</Txt> : null}
            </View>
            {claimed ? <Avatar name={p.name(s.claimedBy)} tint={p.tint(s.claimedBy!)} emoji={p.emoji(s.claimedBy)} size={20} /> : null}
            <Txt v="number" color={tint} style={{ fontSize: 12, lineHeight: 15 }}>{pts(s.points)}</Txt>
          </Pressable>
        );
      })}
    </View>
  );
  return (
    <View style={{ flexDirection: 'row', gap: space(1.5) }}>
      {column(round.slots.slice(0, 6))}
      {column(round.slots.slice(6))}
    </View>
  );
}

const styles = StyleSheet.create({
  slot: { flexDirection: 'row', alignItems: 'center', gap: space(1.5), minHeight: 46, paddingHorizontal: space(1.5), paddingVertical: space(1), borderRadius: radius.sm, backgroundColor: color.surface, borderWidth: 1, borderColor: color.line },
  rank: { width: 24, height: 24, borderRadius: 12, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
});
