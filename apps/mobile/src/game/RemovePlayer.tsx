import { Modal, Pressable, StyleSheet } from 'react-native';
import { DirectionRoot, useApp } from '../app-context';
import { color, radius, space } from '../theme';
import { Avatar, Button, Gap, Row, Txt } from '../ui';
import type { LiveView } from '../useGame';
import { people } from './helpers';

/**
 * "Remove Sara from the game?" The host confirms before a player is taken out (in the waiting room
 * or during the game, when someone had to leave).
 */
export function RemovePlayerDialog({ view, playerId, onCancel, onConfirm, busy }: {
  view: LiveView; playerId: string | null; onCancel: () => void; onConfirm: (id: string) => void; busy?: boolean;
}) {
  const { t } = useApp();
  const p = people(view);
  const playing = view.phase !== 'lobby';
  return (
    <Modal visible={!!playerId} transparent animationType="fade" onRequestClose={onCancel}>
      <DirectionRoot>
        <Pressable style={styles.backdrop} onPress={onCancel}>
          <Pressable style={styles.dialog} onPress={() => {}}>
            {playerId ? (
              <>
                <Row gap={3}>
                  <Avatar name={p.name(playerId)} tint={p.tint(playerId)} emoji={p.emoji(playerId)} size={48} />
                  <Txt v="h2" style={{ flex: 1 }}>{t('remove.title', { name: p.name(playerId) })}</Txt>
                </Row>
                <Gap h={3} />
                <Txt dim>{playing ? t('remove.bodyPlaying') : t('remove.bodyLobby')}</Txt>
                <Gap h={5} />
                <Button label={t('remove.yes')} icon="user-x" kind="danger" busy={busy} onPress={() => onConfirm(playerId)} />
                <Gap h={2} />
                <Button label={t('common.cancel')} kind="ghost" onPress={onCancel} />
              </>
            ) : null}
          </Pressable>
        </Pressable>
      </DirectionRoot>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: '#193B2A66', alignItems: 'center', justifyContent: 'center', padding: space(4) },
  dialog: { width: '100%', maxWidth: 420, backgroundColor: color.bgRaised, borderRadius: radius.xl, padding: space(5), borderWidth: 1, borderColor: color.line },
});
