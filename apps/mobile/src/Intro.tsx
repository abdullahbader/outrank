import { useEffect, useState } from 'react';
import { Modal, Pressable, StyleSheet, View } from 'react-native';
import { DirectionRoot, useApp } from './app-context';
import { Icon3D, type Icon3DName } from './icons3d';
import { storage } from './storage';
import { color, radius, space } from './theme';
import { Button, Gap, Row, Txt } from './ui';

const SEEN = 'outrank.introSeen';

const STEPS: { key: string; emoji: Icon3DName; tint: string }[] = [
  { key: 's1', emoji: 'glowstar', tint: color.accent },
  { key: 's2', emoji: 'mic', tint: color.streak },
  { key: 's3', emoji: 'sparkles', tint: color.gold },
  { key: 's4', emoji: 'joker', tint: color.wild },
  { key: 's5', emoji: 'trophy', tint: color.good },
];

/**
 * The first time the app opens: "how to play" in five short pages (the same steps as Home's
 * "How it works"). Shown once per phone; Skip or the last page's button closes it for good.
 */
export function Intro() {
  const { t, ready } = useApp();
  const [open, setOpen] = useState(false);
  const [i, setI] = useState(0);
  useEffect(() => {
    if (!ready) return;
    storage.get(SEEN).then((v) => { if (!v) setOpen(true); });
  }, [ready]);
  const close = () => { setOpen(false); storage.set(SEEN, '1'); };
  if (!open) return null;
  const s = STEPS[i];
  const last = i === STEPS.length - 1;
  return (
    <Modal visible transparent animationType="fade" onRequestClose={close}>
      <DirectionRoot>
        <View style={styles.page}>
          <View style={{ width: '100%', maxWidth: 460, alignItems: 'center' }}>
            <Row style={{ alignSelf: 'stretch', justifyContent: 'space-between' }}>
              <Txt v="small" dim style={{ fontWeight: '700' }}>{t('intro.title')}</Txt>
              {last ? <View /> : (
                <Pressable onPress={close} accessibilityRole="button" hitSlop={12}>
                  <Txt v="small" color={color.accentDeep} style={{ fontWeight: '700' }}>{t('intro.skip')}</Txt>
                </Pressable>
              )}
            </Row>
            <Gap h={8} />
            <View style={[styles.icon, { backgroundColor: s.tint + '1F' }]}><Icon3D name={s.emoji} size={84} /></View>
            <Gap h={6} />
            <Txt v="hero" center style={{ fontSize: 28, lineHeight: 36 }}>{t(`how.${s.key}t`)}</Txt>
            <Gap h={3} />
            <Txt center dim style={{ fontSize: 16, lineHeight: 25 }}>{t(`how.${s.key}b`)}</Txt>
            <Gap h={8} />
            <Row gap={2} style={{ justifyContent: 'center' }}>
              {STEPS.map((x, k) => <View key={x.key} style={[styles.dot, k === i ? { width: 22, backgroundColor: color.accent } : null]} />)}
            </Row>
            <Gap h={6} />
            <Row gap={3} style={{ alignSelf: 'stretch' }}>
              {i > 0 ? <Button label={t('common.back')} kind="secondary" style={{ flex: 1 }} onPress={() => setI(i - 1)} /> : null}
              <Button label={last ? t('intro.start') : t('intro.next')} icon={last ? 'play' : undefined} style={{ flex: 2 }}
                onPress={() => (last ? close() : setI(i + 1))} />
            </Row>
          </View>
        </View>
      </DirectionRoot>
    </Modal>
  );
}

const styles = StyleSheet.create({
  page: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: color.bg, alignItems: 'center', justifyContent: 'center', padding: space(6) },
  icon: { width: 150, height: 150, borderRadius: 75, alignItems: 'center', justifyContent: 'center' },
  dot: { width: 8, height: 8, borderRadius: radius.pill, backgroundColor: color.line },
});
