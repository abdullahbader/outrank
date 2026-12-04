import { useRouter } from 'expo-router';
import Constants from 'expo-constants';
import { useEffect, useState } from 'react';
import { Linking, Pressable, TextInput, View } from 'react-native';
import { api } from '@/api';
import { API_URL } from '@/config';
import { useApp } from '@/app-context';
import { avatarColors, color, radius, space } from '@/theme';
import { Avatar, Button, Card, FadeIn, Gap, IconPlate, Row, Screen, SectionTitle, Txt, TopBar } from '@/ui';

interface AppConfig { support: { whatsapp: string | null; email: string | null } }

export default function Profile() {
  const router = useRouter();
  const { t, profile, saveProfile, locale, setLocale, deleteMyData, errorText } = useApp();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState('');
  const [name, setName] = useState(profile.name);
  const [tint, setTint] = useState(profile.color);
  const [emoji, setEmoji] = useState(profile.emoji);
  const [saved, setSaved] = useState(false);
  const [cfg, setCfg] = useState<AppConfig | null>(null);

  useEffect(() => { api<AppConfig>('GET', '/app-config').then(setCfg).catch(() => {}); }, []);
  const dirty = name.trim() !== profile.name || tint !== profile.color || emoji !== profile.emoji;

  const save = async () => {
    await saveProfile({ name: name.trim(), color: tint, emoji });
    setSaved(true);
    setTimeout(() => setSaved(false), 1500);
  };

  const wa = cfg?.support.whatsapp;
  const mail = cfg?.support.email;

  return (
    <Screen>
      <TopBar title={t('profile.title')} onBack={() => (router.canGoBack() ? router.back() : router.replace('/'))} />
      <Gap h={1} />
      <FadeIn>
        <Card style={{ alignItems: 'center', paddingVertical: space(6) }} glow={tint}>
          <Avatar name={name || '?'} tint={tint} emoji={emoji} size={92} />
          <Gap h={3} />
          <Txt v="title">{name || '—'}</Txt>
        </Card>
      </FadeIn>

      <Gap h={6} />
      <FadeIn index={1}>
        <SectionTitle title={t('profile.name')} />
        <TextInput value={name} onChangeText={setName} maxLength={20} placeholderTextColor={color.textFaint} placeholder={t('profile.name')}
          style={{ height: 52, borderRadius: radius.md, backgroundColor: color.surface, borderWidth: 1, borderColor: color.line, color: color.text, paddingHorizontal: space(4), fontSize: 16, textAlign: locale === 'ar' ? 'right' : 'left' }} />
        <Gap h={5} />
        <SectionTitle title={t('profile.picture')} />
        <Txt v="small" dim style={{ marginTop: -space(2), marginBottom: space(3) }}>{t('profile.pictureHint')}</Txt>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space(2) }}>
          <Pressable onPress={() => setEmoji('')} accessibilityRole="radio" accessibilityState={{ selected: !emoji }} accessibilityLabel={t('profile.initials')}
            style={{ width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', backgroundColor: tint, borderWidth: !emoji ? 3 : 0, borderColor: color.text }}>
            <Txt v="small" color="#FFFFFF">{(name || '?').slice(0, 2).toUpperCase()}</Txt>
          </Pressable>
          {'😎 🤓 🥳 🤩 😺 🦊 🐼 🦁 🐯 🐸 🐵 🦉 🐨 🐙 🦄 🐲 🐫 🦅 👑 🚀 ⚽ 🎮 🎯 🧠 🔥 🌟 🍕 🎸'.split(' ').map((e) => (
            <Pressable key={e} onPress={() => setEmoji(e)} accessibilityRole="radio" accessibilityState={{ selected: emoji === e }} accessibilityLabel={e}
              style={({ pressed }) => ({ width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', backgroundColor: emoji === e ? tint + '33' : color.surface, borderWidth: emoji === e ? 3 : 1, borderColor: emoji === e ? tint : color.line, transform: [{ scale: pressed ? 1.15 : 1 }] })}>
              <Txt style={{ fontSize: 26, lineHeight: 34 }}>{e}</Txt>
            </Pressable>
          ))}
        </View>
        <Gap h={5} />
        <SectionTitle title={t('profile.color')} />
        <Row wrap gap={3}>
          {avatarColors.map((c) => (
            <Pressable key={c} accessibilityRole="radio" accessibilityState={{ selected: c === tint }} accessibilityLabel={c} onPress={() => setTint(c)}
              style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: c, borderWidth: c === tint ? 3 : 0, borderColor: color.text, alignItems: 'center', justifyContent: 'center' }} />
          ))}
        </Row>
        <Gap h={4} />
        <Button label={saved ? t('profile.saved') : t('profile.save')} icon={saved ? 'check' : 'save'} onPress={save} disabled={!name.trim() || (!dirty && !saved)} />
      </FadeIn>

      <Gap h={8} />
      <FadeIn index={2}>
        <SectionTitle title={t('profile2.language')} />
        <Row gap={2}>
          {(['ar', 'en'] as const).map((l) => (
            <Pressable key={l} onPress={() => setLocale(l)} accessibilityRole="radio" accessibilityState={{ selected: locale === l }}
              style={{ flex: 1, height: 48, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center', backgroundColor: locale === l ? color.accent : color.surface, borderWidth: 1, borderColor: locale === l ? color.accent : color.line }}>
              <Txt color={locale === l ? color.accentInk : color.text}>{l === 'ar' ? 'العربية' : 'English'}</Txt>
            </Pressable>
          ))}
        </Row>
      </FadeIn>

      {wa || mail ? (
        <>
          <Gap h={8} />
          <FadeIn index={3}>
            <SectionTitle title={t('profile2.support')} />
            <Card style={{ padding: space(2) }}>
              {wa ? (
                <Pressable onPress={() => Linking.openURL(`https://wa.me/${wa.replace(/[^0-9]/g, '')}`)} accessibilityRole="link" style={{ padding: space(2) }}>
                  <Row gap={3}><IconPlate icon="message-circle" tint={color.good} size={40} /><Txt>{t('profile2.whatsapp')}</Txt></Row>
                </Pressable>
              ) : null}
              {mail ? (
                <Pressable onPress={() => Linking.openURL(`mailto:${mail}`)} accessibilityRole="link" style={{ padding: space(2) }}>
                  <Row gap={3}><IconPlate icon="mail" tint={color.streak} size={40} /><Txt>{t('profile2.email')}</Txt></Row>
                </Pressable>
              ) : null}
            </Card>
          </FadeIn>
        </>
      ) : null}

      <Gap h={8} />
      <FadeIn index={4}>
        <SectionTitle title={t('legal.title')} />
        <Card style={{ padding: space(2) }}>
          <Pressable onPress={() => Linking.openURL(`${API_URL}/privacy#${locale}`)} accessibilityRole="link" style={{ padding: space(2) }}>
            <Row gap={3}><IconPlate icon="shield-account" tint={color.accent} size={40} /><Txt>{t('legal.privacy')}</Txt></Row>
          </Pressable>
          <Pressable onPress={() => Linking.openURL(`${API_URL}/terms#${locale}`)} accessibilityRole="link" style={{ padding: space(2) }}>
            <Row gap={3}><IconPlate icon="file-document-outline" tint={color.streak} size={40} /><Txt>{t('legal.terms')}</Txt></Row>
          </Pressable>
          <Pressable onPress={() => { setDeleteError(''); setConfirmDelete(true); }} accessibilityRole="button" style={{ padding: space(2) }}>
            <Row gap={3}><IconPlate icon="trash-2" tint={color.bad} size={40} /><Txt color={color.bad}>{t('legal.delete')}</Txt></Row>
          </Pressable>
          {confirmDelete ? (
            <View style={{ padding: space(2), gap: space(2) }}>
              <Txt v="small" dim>{t('legal.deleteWarn')}</Txt>
              {deleteError ? <Txt v="small" color={color.bad}>{deleteError}</Txt> : null}
              <Row gap={2}>
                <View style={{ flex: 1 }}><Button label={t('common.cancel')} kind="secondary" size="sm" onPress={() => setConfirmDelete(false)} /></View>
                <View style={{ flex: 1 }}>
                  <Button label={t('legal.deleteYes')} kind="danger" size="sm" busy={deleting} onPress={async () => {
                    setDeleting(true);
                    try { await deleteMyData(); router.replace('/'); } catch (e) { setDeleteError(errorText(e)); }
                    setDeleting(false);
                  }} />
                </View>
              </Row>
            </View>
          ) : null}
        </Card>
      </FadeIn>

      <Gap h={6} />
      <Txt v="small" faint center>{t('profile2.version', { v: Constants.expoConfig?.version ?? '0.1.0' })}</Txt>
    </Screen>
  );
}
