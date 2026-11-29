import { useEffect, useState } from 'react';
import { Modal, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { DirectionRoot, useApp } from '../app-context';
import { color, radius, space } from '../theme';
import { loadWebUrl, startTv, stopTv, tvLink, useTv } from '../tv';
import { Banner, Button, Gap, IconButton, ltr, Row, Txt } from '../ui';
import type { LiveView } from '../useGame';

/** Host only: show the game on a TV (its own picture: question, answers found, turns). */
export function TvButton({ view, label = false }: { view: LiveView; label?: boolean }) {
  const { t, errorText } = useApp();
  const insets = useSafeAreaInsets();
  const tv = useTv();
  const [open, setOpen] = useState(false);
  const [, setLink] = useState<string | null>(null);
  useEffect(() => { if (open) loadWebUrl().then(setLink); }, [open]);
  if (view.role !== 'host') return null;
  const onPress = () => { setOpen(true); if (!tv.code) startTv(view); };
  const link = tvLink();
  return (
    <>
      {label
        ? <Button label={tv.code ? t('tv.onTv') : t('tv.show')} icon="e:tv" size="sm" kind={tv.code ? 'primary' : 'ghost'} onPress={onPress} />
        : <IconButton icon="television" label={t('tv.show')} onPress={onPress} tint={tv.code ? '#FFFFFF' : color.accent} bg={tv.code ? color.accent : color.bg + 'AA'} />}
      <Modal visible={open} animationType="slide" transparent onRequestClose={() => setOpen(false)}>
        <DirectionRoot>
          <Pressable style={styles.backdrop} onPress={() => setOpen(false)} />
          <View style={[styles.sheet, { paddingBottom: insets.bottom + space(4) }]}>
            <Row style={{ justifyContent: 'space-between', marginBottom: space(3) }}>
              <Txt v="h2">{t('tv.title')}</Txt>
              <IconButton icon="x" label={t('common.close')} onPress={() => setOpen(false)} />
            </Row>
            <Txt dim>{t('tv.how')}</Txt>
            <Gap h={3} />
            <View style={styles.box}>
              <Txt v="label" faint>{t('tv.open')}</Txt>
              <Txt v="h2" center style={{ marginTop: 2 }}>{ltr(link)}</Txt>
              <Gap h={3} />
              <Txt v="label" faint>{t('tv.code')}</Txt>
              <Txt v="hero" style={{ letterSpacing: 8 }}>{tv.code ? ltr(tv.code) : '· · · · ·'}</Txt>
            </View>
            <Gap h={3} />
            {tv.error ? <Banner tone="bad" text={errorText(tv.error)} /> : tv.code ? (
              <Banner tone={tv.watching ? 'good' : 'info'} icon={tv.watching ? 'check' : 'television'} text={tv.watching ? t('tv.connected') : t('tv.waiting')} />
            ) : null}
            <Gap h={2} />
            <Txt v="small" faint>{t('tv.private')}</Txt>
            <Gap h={4} />
            {tv.code
              ? <Button label={t('tv.stop')} icon="television-off" kind="ghost" onPress={() => { stopTv(); setOpen(false); }} />
              : <Button label={t('tv.show')} icon="television" busy={tv.busy} onPress={() => startTv(view)} />}
          </View>
        </DirectionRoot>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: '#193B2A66' },
  sheet: { backgroundColor: color.bgRaised, borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl, padding: space(4), borderTopWidth: 1, borderColor: color.line },
  box: { alignItems: 'center', padding: space(4), borderRadius: radius.lg, backgroundColor: color.surface, borderWidth: 1, borderColor: color.line },
});
