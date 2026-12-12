import { useState } from 'react';
import { Modal, Pressable, Share, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { DirectionRoot, useApp } from '../app-context';
import { color, radius, space } from '../theme';
import { pairTv, stopTv, tvLink, tvLinkShort, useTv } from '../tv';
import { Banner, Button, Gap, IconButton, ltr, Row, Txt } from '../ui';
import type { LiveView } from '../useGame';

/**
 * Host only: show the game on a TV. Two steps: open the TV page once on the TV's browser (it shows a
 * 4-letter code), then type that code here. Nothing to type on the TV but the address.
 */
export function TvButton({ view, label = false }: { view: LiveView; label?: boolean }) {
  const { t, errorText } = useApp();
  const insets = useSafeAreaInsets();
  const tv = useTv();
  const [open, setOpen] = useState(false);
  const [code, setCode] = useState('');
  if (view.role !== 'host') return null;
  const connect = () => { if (code.trim().length === 4) pairTv(code, view).then((ok) => { if (ok) setCode(''); }); };
  const err = tv.error === 'TV_NOT_FOUND' ? t('tv.wrongCode') : tv.error ? errorText(tv.error) : null;
  return (
    <>
      {label
        ? <Button label={tv.code ? t('tv.onTv') : t('tv.show')} icon="e:tv" size="sm" kind={tv.code ? 'primary' : 'ghost'} onPress={() => setOpen(true)} />
        : <IconButton icon="television" label={t('tv.show')} onPress={() => setOpen(true)} tint={tv.code ? '#FFFFFF' : color.accent} bg={tv.code ? color.accent : color.bg + 'AA'} />}
      <Modal visible={open} animationType="slide" transparent onRequestClose={() => setOpen(false)}>
        <DirectionRoot>
          <Pressable style={styles.backdrop} onPress={() => setOpen(false)} />
          <View style={[styles.sheet, { paddingBottom: insets.bottom + space(4) }]}>
            <Row style={{ justifyContent: 'space-between', marginBottom: space(3) }}>
              <Txt v="h2">{t('tv.title')}</Txt>
              <IconButton icon="x" label={t('common.close')} onPress={() => setOpen(false)} />
            </Row>
            {tv.code ? (
              <>
                <Banner tone="good" icon="check" text={t('tv.connected')} />
                <Gap h={3} />
                <Txt v="small" faint>{t('tv.private')}</Txt>
                <Gap h={4} />
                <Button label={t('tv.stop')} icon="television-off" kind="ghost" onPress={() => { stopTv(); setOpen(false); }} />
              </>
            ) : (
              <>
                <View style={styles.step}>
                  <View style={styles.num}><Txt v="number" color="#FFFFFF">1</Txt></View>
                  <View style={{ flex: 1 }}>
                    <Txt style={{ fontWeight: '700' }}>{t('tv.step1')}</Txt>
                    <Pressable onPress={() => Share.share({ message: tvLink() }).catch(() => {})} accessibilityRole="button" accessibilityHint={t('tv.shareLink')}>
                      <Txt v="h2" color={color.accentDeep} style={{ marginTop: 4, fontSize: 19 }}>{ltr(tvLinkShort())}</Txt>
                    </Pressable>
                    <Txt v="small" dim style={{ marginTop: 2 }}>{t('tv.step1Hint')}</Txt>
                  </View>
                </View>
                <Gap h={3} />
                <View style={styles.step}>
                  <View style={styles.num}><Txt v="number" color="#FFFFFF">2</Txt></View>
                  <View style={{ flex: 1 }}>
                    <Txt style={{ fontWeight: '700' }}>{t('tv.step2')}</Txt>
                    <Gap h={2} />
                    <TextInput
                      value={code} onChangeText={(v) => setCode(v.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4))} onSubmitEditing={connect}
                      autoCapitalize="characters" autoCorrect={false} maxLength={4} placeholder="ABCD" placeholderTextColor={color.textFaint}
                      accessibilityLabel={t('tv.code')} style={styles.input}
                    />
                  </View>
                </View>
                {err ? <><Gap h={3} /><Banner tone="bad" text={err} /></> : null}
                <Gap h={4} />
                <Button label={t('tv.connect')} icon="television" busy={tv.busy} disabled={code.length !== 4} onPress={connect} />
                <Gap h={3} />
                <Txt v="small" faint>{t('tv.cable')}</Txt>
              </>
            )}
          </View>
        </DirectionRoot>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: '#193B2A66' },
  sheet: { backgroundColor: color.bgRaised, borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl, padding: space(4), borderTopWidth: 1, borderColor: color.line },
  step: { flexDirection: 'row', gap: 12, alignItems: 'flex-start', padding: space(3), borderRadius: radius.lg, backgroundColor: color.surface, borderWidth: 1, borderColor: color.line },
  num: { width: 30, height: 30, borderRadius: 15, backgroundColor: color.accent, alignItems: 'center', justifyContent: 'center' },
  input: { height: 60, borderRadius: radius.md, borderWidth: 2, borderColor: color.line, backgroundColor: color.bg, color: color.text, fontSize: 30, fontWeight: '800', textAlign: 'center', letterSpacing: 10 },
});
