import type { GameEvent } from '@outrank/shared';
import { useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Image, TextInput, View } from 'react-native';
import { io, type Socket } from 'socket.io-client';
import { getApiToken } from '@/api';
import { useApp } from '@/app-context';
import { API_URL } from '@/config';
import { TvScreen } from '@/game/TvScreen';
import { storage } from '@/storage';
import { color, radius, space } from '@/theme';
import { Banner, Button, Gap, Txt } from '@/ui';
import type { LiveView } from '@/useGame';

const KEY = 'outrank.tvCode';

/**
 * The TV page: open it on the TV's browser (or a laptop connected to the TV, or a Chrome tab cast
 * to the TV), type the code from the host's phone, and the game shows up big. Read-only.
 */
export default function TvPage() {
  const { t, errorText, locale, setLocale } = useApp();
  const params = useLocalSearchParams<{ code?: string }>();
  const [code, setCode] = useState((params.code ?? '').toUpperCase());
  const [view, setView] = useState<LiveView | null>(null);
  const [events, setEvents] = useState<{ id: number; events: GameEvent[] }>({ id: 0, events: [] });
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const socketRef = useRef<Socket | null>(null);

  useEffect(() => { if (!params.code) storage.get(KEY).then((c) => { if (c) setCode(c); }); }, [params.code]);
  useEffect(() => () => { socketRef.current?.disconnect(); }, []);

  // The phone sends its game clock with each picture: the TV's countdown keeps in step with it.
  const adapt = (v: LiveView) => ({ ...v, clockOffset: v.serverNow ? v.serverNow - Date.now() : 0 });

  const connect = () => {
    const c = code.trim().toUpperCase();
    if (!c) return;
    setBusy(true);
    setError(null);
    socketRef.current?.disconnect();
    const s = io(API_URL, { auth: { token: getApiToken() }, transports: ['websocket'], reconnectionDelay: 500, reconnectionDelayMax: 4000 });
    socketRef.current = s;
    const watch = () => s.timeout(8000).emit('tv:watch', { code: c }, (err: unknown, res: { ok: boolean; view?: LiveView; error?: string }) => {
      setBusy(false);
      if (err || !res?.ok) { setError(err ? 'OFFLINE' : res?.error ?? 'ERROR'); return; }
      storage.set(KEY, c);
      if (res.view) setView(adapt(res.view));
      else setView((v) => v ?? ({} as LiveView)); // connected, waiting for the first picture
    });
    s.on('connect', watch);
    s.on('tv:view', (m: { view: LiveView; events: GameEvent[] }) => {
      if (m.view) setView(adapt(m.view));
      if (m.events?.length) setEvents((old) => ({ id: old.id + 1, events: m.events }));
    });
    s.on('connect_error', () => { setBusy(false); setError('OFFLINE'); });
  };

  // Same language as the host's phone.
  const hostLocale = (view as { hostLocale?: string } | null)?.hostLocale;
  useEffect(() => { if ((hostLocale === 'ar' || hostLocale === 'en') && hostLocale !== locale) setLocale(hostLocale); }, [hostLocale, locale, setLocale]);

  if (view && view.phase) return <TvScreen view={view} events={events} />;

  return (
    <View style={{ flex: 1, backgroundColor: color.bg, alignItems: 'center', justifyContent: 'center', padding: space(6) }}>
      <View style={{ width: '100%', maxWidth: 520, alignItems: 'center' }}>
        <Image source={require('../assets/brand/logo-mark.png')} style={{ width: 96, height: 96 }} resizeMode="contain" />
        <Gap h={4} />
        <Txt v="hero" center>{t('tv.pageTitle')}</Txt>
        <Txt dim center style={{ marginTop: space(2) }}>{view ? t('tv.waitingPhone') : t('tv.pageHint')}</Txt>
        {!view ? (
          <>
            <Gap h={5} />
            <TextInput
              value={code} onChangeText={(v) => setCode(v.toUpperCase())} onSubmitEditing={connect} autoCapitalize="characters" autoCorrect={false} maxLength={5}
              placeholder="ABCDE" placeholderTextColor={color.textFaint} accessibilityLabel={t('tv.code')}
              style={{ width: '100%', height: 72, borderRadius: radius.lg, borderWidth: 2, borderColor: color.line, backgroundColor: color.surface, color: color.text, fontSize: 36, textAlign: 'center', letterSpacing: 10 }}
            />
            <Gap h={3} />
            <Button label={t('tv.connect')} icon="television" size="lg" busy={busy} disabled={code.trim().length < 5} onPress={connect} />
            {error ? <><Gap h={3} /><Banner tone="bad" text={error === 'TV_NOT_FOUND' ? t('tv.notFound') : errorText(error)} /></> : null}
          </>
        ) : null}
      </View>
    </View>
  );
}
