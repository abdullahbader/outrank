import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, TextInput, View } from 'react-native';
import { api } from '@/api';
import { useApp } from '@/app-context';
import { color, radius, space } from '@/theme';
import { Banner, Button, Card, FadeIn, Gap, Row, Screen, SectionTitle, Txt, TopBar } from '@/ui';

type Mode = 'new' | 'signin';
type Gender = 'male' | 'female';

/**
 * Create an account or sign in (optional; guests can play without one). No password: we email a
 * 6-digit code. A new account also asks for name, gender and (optionally) a phone number.
 */
export default function Account() {
  const router = useRouter();
  const { t, profile, saveProfile, locale, errorText } = useApp();
  const [mode, setMode] = useState<Mode>('new');
  const [email, setEmail] = useState('');
  const [name, setName] = useState(profile.name);
  const [gender, setGender] = useState<Gender | null>(null);
  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const [sent, setSent] = useState(false);
  const [devCode, setDevCode] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const emailOk = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim());
  const phoneOk = !phone.trim() || /^\+?[0-9 ()-]{6,20}$/.test(phone.trim());
  const detailsOk = mode === 'signin' || (!!name.trim() && !!gender && phoneOk);
  const input = { height: 52, borderRadius: radius.md, backgroundColor: color.surface, borderWidth: 1, borderColor: color.line, color: color.text, paddingHorizontal: space(4), fontSize: 16 } as const;

  const start = async () => {
    setBusy(true); setError(''); setNote('');
    try {
      const r = await api<{ ok: boolean; exists: boolean; devCode?: string }>('POST', '/auth/email/start', { email: email.trim(), locale });
      setSent(true);
      setDevCode(r.devCode ?? '');
      if (mode === 'new' && r.exists) { setMode('signin'); setNote(t('account.alreadyHave')); }
      if (mode === 'signin' && !r.exists) { setMode('new'); setNote(t('account.noAccountYet')); }
    } catch (e) { setError(errorText(e)); }
    setBusy(false);
  };

  const verify = async () => {
    setBusy(true); setError('');
    try {
      const r = await api<{ ok: boolean; created: boolean; profile: { displayName: string; avatarColor: string | null; avatarEmoji: string | null } }>('POST', '/auth/email/verify', {
        email: email.trim(), code: code.trim(),
        ...(mode === 'new' ? { name: name.trim(), gender: gender ?? undefined, phone: phone.trim() } : {}),
      });
      await saveProfile({ name: r.profile.displayName, ...(r.profile.avatarColor ? { color: r.profile.avatarColor } : {}), ...(r.profile.avatarEmoji ? { emoji: r.profile.avatarEmoji } : {}) });
      if (router.canGoBack()) router.back(); else router.replace('/profile');
    } catch (e) { setError(errorText(e)); }
    setBusy(false);
  };

  return (
    <Screen>
      <TopBar title={t('account.title')} onBack={() => (router.canGoBack() ? router.back() : router.replace('/profile'))} />
      <FadeIn>
        <Txt dim style={{ marginBottom: space(4) }}>{t('account.why')}</Txt>
        <Row gap={2}>
          {(['new', 'signin'] as const).map((m) => (
            <Pressable key={m} disabled={sent} onPress={() => setMode(m)} accessibilityRole="radio" accessibilityState={{ selected: mode === m }}
              style={{ flex: 1, height: 46, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center', backgroundColor: mode === m ? color.accent : color.surface, borderWidth: 1, borderColor: mode === m ? color.accent : color.line, opacity: sent && mode !== m ? 0.5 : 1 }}>
              <Txt color={mode === m ? color.accentInk : color.text} style={{ fontWeight: '700' }}>{m === 'new' ? t('account.new') : t('account.signin')}</Txt>
            </Pressable>
          ))}
        </Row>
      </FadeIn>

      <Gap h={5} />
      <FadeIn index={1}>
        <SectionTitle title={t('account.email')} />
        <TextInput value={email} onChangeText={(v) => { setEmail(v); setSent(false); setCode(''); }} editable={!busy} autoCapitalize="none" autoComplete="email"
          keyboardType="email-address" placeholder="name@example.com" placeholderTextColor={color.textFaint} style={[input, { textAlign: 'left' }]} />

        {mode === 'new' ? (
          <>
            <Gap h={4} />
            <SectionTitle title={t('profile.name')} />
            <TextInput value={name} onChangeText={setName} maxLength={20} placeholder={t('profile.name')} placeholderTextColor={color.textFaint}
              style={[input, { textAlign: locale === 'ar' ? 'right' : 'left' }]} />
            <Gap h={4} />
            <SectionTitle title={t('account.gender')} />
            <Row gap={2}>
              {(['male', 'female'] as const).map((g) => (
                <Pressable key={g} onPress={() => setGender(g)} accessibilityRole="radio" accessibilityState={{ selected: gender === g }}
                  style={{ flex: 1, height: 46, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center', backgroundColor: gender === g ? color.surface2 : color.surface, borderWidth: gender === g ? 2 : 1, borderColor: gender === g ? color.accent : color.line }}>
                  <Txt style={{ fontWeight: '700' }}>{t(`account.${g}`)}</Txt>
                </Pressable>
              ))}
            </Row>
            <Gap h={4} />
            <SectionTitle title={t('account.phone')} />
            <TextInput value={phone} onChangeText={setPhone} keyboardType="phone-pad" autoComplete="tel" placeholder="+962 7X XXX XXXX" placeholderTextColor={color.textFaint}
              style={[input, { textAlign: 'left' }]} />
            {!phoneOk ? <Txt v="small" color={color.bad} style={{ marginTop: space(1) }}>{t('account.phoneBad')}</Txt> : null}
          </>
        ) : null}
      </FadeIn>

      <Gap h={5} />
      {note ? <><Banner tone="info" icon="info" text={note} /><Gap h={3} /></> : null}
      {!sent ? (
        <Button label={t('account.sendCode')} icon="mail" busy={busy} disabled={!emailOk || !detailsOk} onPress={start} />
      ) : (
        <Card>
          <Txt>{t('account.codeSent', { email: email.trim() })}</Txt>
          {devCode ? <Txt v="small" color={color.streak} style={{ marginTop: space(1) }}>{t('account.testCode', { code: devCode })}</Txt> : null}
          <Gap h={3} />
          <TextInput value={code} onChangeText={(v) => setCode(v.replace(/[^0-9]/g, '').slice(0, 6))} keyboardType="number-pad" autoComplete="one-time-code"
            placeholder="••••••" placeholderTextColor={color.textFaint} style={[input, { textAlign: 'center', fontSize: 24, letterSpacing: 8 }]} />
          <Gap h={3} />
          <Button label={mode === 'new' ? t('account.create') : t('account.signin')} icon="check" busy={busy} disabled={code.length !== 6 || !detailsOk} onPress={verify} />
          <View style={{ alignItems: 'center', marginTop: space(2) }}>
            <Pressable onPress={start} disabled={busy} accessibilityRole="button" hitSlop={8}><Txt v="small" color={color.accent}>{t('account.resend')}</Txt></Pressable>
          </View>
        </Card>
      )}
      {error ? <Txt v="small" color={color.bad} style={{ marginTop: space(2) }}>{error}</Txt> : null}
      <Gap h={4} />
      <Txt v="small" faint center>{t('account.privacy')}</Txt>
    </Screen>
  );
}
