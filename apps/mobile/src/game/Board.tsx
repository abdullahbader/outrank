import { Icon as Feather } from '../icons';
import { Pressable, StyleSheet, View } from 'react-native';
import { useApp, useLocalized } from '../app-context';
import { color, rankPalette, space } from '../theme';
import { Avatar, ltr, Pop, Txt } from '../ui';
import type { LiveView } from '../useGame';
import { people } from './helpers';

const pts = (n: number) => ltr(n > 0 ? `+${n}` : `${n}`);

/**
 * The 12 ranked answers, in two columns (1–6 and 7–12) so the whole list fits on a phone screen.
 * Host: every answer visible, unclaimed ones are one-tap buttons (no confirmation dialog, brief §10F).
 * Players: only claimed answers are visible (dashed + lock until found).
 *
 * Design 2.0 slot (50 px, radius 14, 30 px rank tile): white when open; mint with a solid rank tile
 * and the finder's avatar on the tile when found; #10 gold wash, #11–12 red wash; gold outline for the
 * suggested match.
 */
export function Board({ view, onPick, disabled, selectedRank }: { view: LiveView; onPick?: (rank: number) => void; disabled?: boolean; selectedRank?: number | null }) {
  const { t } = useApp();
  const L = useLocalized();
  const p = people(view);
  const round = view.round!;
  const host = view.role === 'host';
  const column = (slots: typeof round.slots) => (
    <View style={{ flex: 1, minWidth: 0, gap: 6 }}>
      {slots.map((s) => {
        const claimed = !!s.claimedBy;
        const tappable = host && !claimed && !!onPick && !disabled && !round.finished;
        const pal = rankPalette(s.rank);
        const text = s.text ? L(s.text) : null;
        const hidden = !text;
        const special = s.rank >= 10;
        // Gold outline: the likely match for a typed answer, or (open question) the answer the host picked.
        const suggested = host && !round.finished && (selectedRank != null ? selectedRank === s.rank : round.suggestedRank === s.rank);
        const solidTile = claimed || special || round.finished;
        return (
          <Pressable
            key={s.rank}
            disabled={!tappable}
            onPress={() => onPick?.(s.rank)}
            accessibilityRole={tappable ? 'button' : 'text'}
            accessibilityLabel={`#${s.rank} ${text ?? t('game.hidden')} ${pts(s.points)}`}
            style={({ pressed }) => [
              styles.slot,
              claimed
                ? { backgroundColor: special ? pal.soft : color.tint, borderColor: special ? pal.line : color.surface2 }
                : special ? { backgroundColor: pal.wash, borderColor: pal.line } : null,
              hidden && !claimed ? { borderStyle: 'dashed' } : null,
              suggested ? { borderColor: color.gold, borderWidth: 2, backgroundColor: color.goldSoft } : null,
              { transform: [{ scale: pressed ? 0.98 : 1 }] },
            ]}
          >
            <View>
              <View style={[styles.rank, solidTile
                ? { backgroundColor: pal.base, borderBottomWidth: 3, borderBottomColor: pal.deep }
                : { backgroundColor: color.tint, borderWidth: 1.5, borderColor: color.surface2 }]}>
                <Txt v="number" color={solidTile ? pal.ink : color.accentDeep} style={{ fontSize: 14, lineHeight: 17 }}>{s.rank}</Txt>
              </View>
              {claimed ? (
                <View style={styles.finder}>
                  <Avatar name={p.name(s.claimedBy)} tint={p.tint(s.claimedBy!)} emoji={p.emoji(s.claimedBy)} size={18} />
                </View>
              ) : null}
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              {text ? (
                <Pop trigger={s.claimedBy}>
                  <Txt v="small" numberOfLines={1} color={claimed || host ? color.text : color.textDim} style={[{ fontSize: 13, lineHeight: 17, fontWeight: claimed ? '700' : '600' }, !claimed && round.finished && !host ? { opacity: 0.7 } : null]}>{text}</Txt>
                </Pop>
              ) : (
                <Feather name="lock" size={14} color={color.textFaint} />
              )}
              {s.valueNote && (claimed || host || round.finished) ? <Txt v="small" dim numberOfLines={1} style={{ fontSize: 11, lineHeight: 14 }}>{ltr(s.valueNote)}</Txt> : null}
            </View>
            <Txt v="number" color={pal.points} style={{ fontSize: 13, lineHeight: 16 }}>{pts(s.points)}</Txt>
          </Pressable>
        );
      })}
    </View>
  );
  return (
    <View style={{ flexDirection: 'row', gap: 8 }}>
      {column(round.slots.slice(0, 6))}
      {column(round.slots.slice(6))}
    </View>
  );
}

const styles = StyleSheet.create({
  slot: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 50, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 14, backgroundColor: color.surface, borderWidth: 1.5, borderColor: color.lineSoft },
  rank: { width: 30, height: 30, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  finder: { position: 'absolute', bottom: -5, end: -6, borderRadius: 12, borderWidth: 2, borderColor: color.surface },
});
