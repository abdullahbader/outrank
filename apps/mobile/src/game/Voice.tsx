import { useEffect, useState } from 'react';
import { ActivityIndicator, Modal, Platform, Pressable, StyleSheet, View } from 'react-native';
import { DirectionRoot, useApp } from '../app-context';
import { Icon as Feather } from '../icons';
import { color, radius, shadow, space } from '../theme';
import { Avatar, Banner, Button, Card, Row, Txt } from '../ui';
import type { LiveView } from '../useGame';
import { allowMic, joinVoice, leaveVoice, micNotAllowed, muteOther, toggleMute, useVoice, voiceAvailable, voiceFits } from '../voice';
import { people } from './helpers';

/** True when this game can have voice and the server has it switched on. */
export function useVoiceFits(view: LiveView) {
  const [ok, setOk] = useState(false);
  const fits = voiceFits(view.gameId, view.hostOnly);
  useEffect(() => { if (fits) voiceAvailable().then(setOk); }, [fits]);
  return fits && ok;
}

/** Is this player talking right now (for a glow on their avatar)? */
export function useSpeaking(id: string) {
  const v = useVoice();
  return v.status === 'on' && v.speaking.includes(id);
}

/**
 * Top-bar button during the game. Not in voice: tap to join. In voice: tap to mute / unmute,
 * hold to see who is in voice (and, for the host, mute someone).
 */
export function VoiceButton({ view }: { view: LiveView }) {
  const { t } = useApp();
  const v = useVoice();
  const fits = useVoiceFits(view);
  const [sheet, setSheet] = useState(false);
  if (!fits) return null;
  const on = v.status === 'on' && v.gameId === view.gameId;
  if (view.phase === 'finished' && !on) return null; // the call can carry on over the final scores
  const joining = v.status === 'joining';
  const bg = on ? (v.muted ? color.badSoft : color.accent) : color.surface;
  const tint = on ? (v.muted ? color.badInk : '#FFFFFF') : v.status === 'error' ? color.bad : color.text;
  const label = on ? (v.muted ? t('voice.unmute') : t('voice.mute')) : t('voice.join');
  return (
    <>
      <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityHint={on ? t('voice.holdHint') : undefined}
        onPress={() => (on ? toggleMute() : joinVoice(view.gameId))} onLongPress={on ? () => setSheet(true) : undefined} disabled={joining} hitSlop={6}
        style={({ pressed }) => [styles.btn, { backgroundColor: bg, borderColor: on ? bg : color.line, transform: [{ scale: pressed ? 0.94 : 1 }] }]}>
        {joining ? <ActivityIndicator size="small" color={color.accent} /> : <Feather name={on ? (v.muted ? 'microphone-off' : 'microphone') : 'headset'} size={20} color={tint} />}
      </Pressable>
      <Modal visible={sheet} animationType="slide" transparent onRequestClose={() => setSheet(false)}>
        <DirectionRoot>
          <Pressable style={{ flex: 1, backgroundColor: '#193B2A66' }} onPress={() => setSheet(false)} accessibilityLabel={t('common.close')} />
          <View style={styles.sheet}><VoicePanel view={view} onClose={() => setSheet(false)} /></View>
        </DirectionRoot>
      </Modal>
    </>
  );
}

/**
 * In voice but the phone hasn't allowed the microphone: a red button near the bottom of the screen
 * ("Others can't hear you · Tap to allow the mic"). Tapping it shows the phone's prompt again, or opens
 * the app's page in Settings when the phone won't ask any more. It can be closed with ×.
 */
export function MicPermissionPill({ view, bottom }: { view: LiveView; bottom: number }) {
  const { t } = useApp();
  const v = useVoice();
  const [closed, setClosed] = useState(false);
  const [noSettings, setNoSettings] = useState(false); // a browser: can't open its settings for you
  const show = v.status === 'on' && v.gameId === view.gameId && micNotAllowed(v);
  useEffect(() => { if (!show) { setClosed(false); setNoSettings(false); } }, [show]);
  if (!show || closed) return null;
  const sub = noSettings ? t('voice.allowInBrowser') : v.error === 'MIC_BLOCKED' && Platform.OS !== 'web' ? t('voice.allowInSettings') : t('voice.tapToAllow');
  return (
    <View pointerEvents="box-none" style={[StyleSheet.absoluteFill, { justifyContent: 'flex-end', alignItems: 'center', paddingBottom: bottom, paddingHorizontal: space(4) }]}>
      <View style={styles.pill}>
        <Pressable onPress={() => { allowMic().then((ok) => setNoSettings(!ok)); }} accessibilityRole="button" accessibilityLabel={`${t('voice.notHeard')}. ${sub}`}
          style={({ pressed }) => [{ flexDirection: 'row', alignItems: 'center', gap: 10, flexShrink: 1, opacity: pressed ? 0.8 : 1 }]}>
          <Feather name="microphone-off" size={22} color="#FFFFFF" />
          <View style={{ flexShrink: 1 }}>
            <Txt style={{ color: '#FFFFFF', fontWeight: '800', fontSize: 15, lineHeight: 19 }}>{t('voice.notHeard')}</Txt>
            <Txt style={{ color: '#FFFFFFDD', fontWeight: '600', fontSize: 12.5, lineHeight: 16 }} numberOfLines={2}>{sub}</Txt>
          </View>
        </Pressable>
        <Pressable onPress={() => setClosed(true)} accessibilityRole="button" accessibilityLabel={t('common.close')} hitSlop={10} style={styles.pillX}>
          <Feather name="x" size={16} color="#FFFFFF" />
        </Pressable>
      </View>
    </View>
  );
}

/** Lobby card: join voice before the game starts; mute, leave, see who is in. */
export function VoiceCard({ view }: { view: LiveView }) {
  const fits = useVoiceFits(view);
  if (!fits) return null;
  return <Card style={{ padding: 16, marginTop: space(3) }}><VoicePanel view={view} /></Card>;
}

function VoicePanel({ view, onClose }: { view: LiveView; onClose?: () => void }) {
  const { t, errorText } = useApp();
  const v = useVoice();
  const p = people(view);
  const host = view.role === 'host';
  const on = v.status === 'on' && v.gameId === view.gameId;
  const name = (id: string) => (id === 'host' ? t('voice.host') : p.name(id));
  const err = micNotAllowed(v) ? t('voice.micBlocked') : v.status === 'error' ? (v.error === 'VOICE_OFF' ? t('voice.unavailable') : `${t('voice.failed')} ${errorText(v.error ?? '')}`) : null;
  return (
    <View style={{ gap: 12 }}>
      <Row gap={2.5} style={{ alignItems: 'flex-start' }}>
        <View style={styles.plate}><Feather name="headset" size={22} color={color.accentDeep} /></View>
        <View style={{ flex: 1 }}>
          <Txt v="h2" style={{ fontSize: 18 }}>{t('voice.title')}</Txt>
          <Txt v="small" dim style={{ fontSize: 13, lineHeight: 19, marginTop: 2 }}>{on ? t('voice.inCall', { n: v.inVoice.length }) : t('voice.hint')}</Txt>
        </View>
      </Row>
      {err ? <Banner tone="warn" text={err} /> : null}
      {on && micNotAllowed(v) ? <Button label={v.error === 'MIC_BLOCKED' && Platform.OS !== 'web' ? t('voice.openSettings') : t('voice.allowMic')} icon="microphone" onPress={() => { allowMic(); }} /> : null}
      {on ? (
        <>
          <View style={{ gap: 6 }}>
            {v.inVoice.map((id) => {
              const talking = v.speaking.includes(id);
              const mutedNow = v.mutedIds.includes(id);
              const me = id === v.me;
              return (
                <View key={id} style={[styles.person, talking ? { borderColor: color.accent, backgroundColor: color.tint } : null]}>
                  <Avatar name={name(id)} tint={id === 'host' ? color.text : p.tint(id)} emoji={id === 'host' ? null : p.emoji(id)} size={32} ring={talking ? color.accent : undefined} />
                  <Txt numberOfLines={1} style={{ flex: 1, fontWeight: '700' }}>{name(id)}{me ? ` · ${t('common.you')}` : ''}</Txt>
                  <Feather name={mutedNow ? 'microphone-off' : talking ? 'volume-high' : 'microphone'} size={18} color={mutedNow ? color.badInk : talking ? color.accent : color.textFaint} />
                  {host && !me && !mutedNow ? (
                    <Pressable onPress={() => muteOther(view.gameId, id).catch(() => {})} accessibilityRole="button" accessibilityLabel={t('voice.muteOther', { name: name(id) })}
                      style={({ pressed }) => [styles.muteOther, { opacity: pressed ? 0.6 : 1 }]}>
                      <Txt v="small" color={color.badInk} style={{ fontWeight: '700' }}>{t('voice.mute')}</Txt>
                    </Pressable>
                  ) : null}
                </View>
              );
            })}
          </View>
          <Row gap={2.5}>
            <Button label={v.muted ? t('voice.unmute') : t('voice.mute')} icon={v.muted ? 'microphone' : 'microphone-off'} kind={v.muted ? 'primary' : 'secondary'} style={{ flex: 1 }} onPress={toggleMute} />
            <Button label={t('voice.leave')} icon="phone-hangup" kind="ghost" style={{ flex: 1 }} onPress={() => { leaveVoice(); onClose?.(); }} />
          </Row>
        </>
      ) : (
        <Button label={v.status === 'error' ? t('voice.retry') : t('voice.join')} icon="headset" busy={v.status === 'joining'} onPress={() => joinVoice(view.gameId)} />
      )}
      <Txt v="small" faint style={{ fontSize: 11.5 }}>{t('voice.privacy')}</Txt>
    </View>
  );
}

const styles = StyleSheet.create({
  btn: { width: 44, height: 44, borderRadius: 14, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  plate: { width: 44, height: 44, borderRadius: 14, backgroundColor: color.tint, alignItems: 'center', justifyContent: 'center' },
  person: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 48, paddingHorizontal: 10, borderRadius: 14, borderWidth: 1.5, borderColor: color.lineSoft, backgroundColor: color.surface },
  muteOther: { height: 32, paddingHorizontal: 10, borderRadius: 10, backgroundColor: color.badSoft, alignItems: 'center', justifyContent: 'center' },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 56, maxWidth: 380, paddingStart: 18, paddingEnd: 10, paddingVertical: 8, borderRadius: radius.pill, backgroundColor: color.bad, ...shadow.dock },
  pillX: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: '#FFFFFF33' },
  sheet: { backgroundColor: color.bgRaised, borderTopLeftRadius: radius.sheet, borderTopRightRadius: radius.sheet, padding: space(5), paddingBottom: space(8), ...shadow.dock },
});
