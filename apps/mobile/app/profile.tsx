import { useFocusEffect, useRouter } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import Constants from 'expo-constants';
import { useCallback, useEffect, useState } from 'react';
import { Linking, Pressable, TextInput, View } from 'react-native';
import { api } from '@/api';
import { API_URL } from '@/config';
import { useApp } from '@/app-context';
import { avatarColors, color, radius, space } from '@/theme';
import { Avatar, Button, Card, FadeIn, Gap, IconPlate, photoUrl, Row, Screen, SectionTitle, Txt, TopBar } from '@/ui';

interface AppConfig { support: { whatsapp: string | null; email: string | null } }
interface AccountInfo { email: string; name: string; gender: 'male' | 'female' | null; phone: string | null }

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

  // Account (optional): shown when signed in, otherwise an invitation to create one.
  const [account, setAccount] = useState<AccountInfo | null | undefined>(undefined);
  const [phone, setPhone] = useState('');
  const [accBusy, setAccBusy] = useState(false);
  const [accMsg, setAccMsg] = useState('');
  useFocusEffect(useCallback(() => {
    api<{ account: AccountInfo | null }>('GET', '/account').then((r) => { setAccount(r.account); setPhone(r.account?.phone ?? ''); }).catch(() => setAccount(null));
    setName(profile.name); setEmoji(profile.emoji); setTint(profile.color);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profile.name, profile.emoji, profile.color]));
  const updateAccount = async (patch: Partial<Pick<AccountInfo, 'gender' | 'phone'>>) => {
    setAccBusy(true); setAccMsg('');
    try { const r = await api<{ account: AccountInfo }>('PATCH', '/account', patch); setAccount(r.account); setAccMsg(t('profile.saved')); }
    catch (e) { setAccMsg(errorText(e)); }
    setAccBusy(false);
  };
  const signOut = async () => {
    setAccBusy(true);
    try { await api('POST', '/auth/logout'); setAccount(null); } catch (e) { setAccMsg(errorText(e)); }
    setAccBusy(false);
  };

  // Profile photo: pick or take one, crop square, shrink to 256 px, upload.
  const [photoBusy, setPhotoBusy] = useState(false);
  const [photoError, setPhotoError] = useState('');
  const pickPhoto = async (camera: boolean) => {
    setPhotoError('');
    try {
      if (camera) {
        const perm = await ImagePicker.requestCameraPermissionsAsync();
        if (!perm.granted) { setPhotoError(t('photo.cameraDenied')); return; }
      }
      const opts: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], quality: 1 };
      const r = camera ? await ImagePicker.launchCameraAsync(opts) : await ImagePicker.launchImageLibraryAsync(opts);
      if (r.canceled || !r.assets?.[0]) return;
      setPhotoBusy(true);
      const a = r.assets[0];
      const ctx = ImageManipulator.manipulate(a.uri);
      if (a.width && a.height && a.width !== a.height) {
        const side = Math.min(a.width, a.height);
        ctx.crop({ originX: (a.width - side) / 2, originY: (a.height - side) / 2, width: side, height: side });
      }
      ctx.resize({ width: 256, height: 256 });
      const img = await ctx.renderAsync();
      const out = await img.saveAsync({ compress: 0.72, format: SaveFormat.JPEG, base64: true });
      if (!out.base64) throw new Error('ERROR');
      const up = await api<{ avatarEmoji: string }>('PUT', '/devices/me/photo', { jpegBase64: out.base64 });
      setEmoji(up.avatarEmoji);
      await saveProfile({ emoji: up.avatarEmoji });
    } catch (e) { setPhotoError(errorText(e)); }
    setPhotoBusy(false);
  };
  // Deletes the photo from the server; the picture goes back to initials.
  const removePhoto = async () => {
    setPhotoError('');
    setPhotoBusy(true);
    try {
      await api('DELETE', '/devices/me/photo');
      setEmoji('');
      await saveProfile({ emoji: '' });
    } catch (e) { setPhotoError(errorText(e)); }
    setPhotoBusy(false);
  };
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
        <Row gap={2} style={{ marginBottom: space(3) }}>
          <View style={{ flex: 1 }}><Button label={t('photo.choose')} icon="image" kind="secondary" size="sm" busy={photoBusy} onPress={() => pickPhoto(false)} /></View>
          <View style={{ flex: 1 }}><Button label={t('photo.take')} icon="camera" kind="secondary" size="sm" disabled={photoBusy} onPress={() => pickPhoto(true)} /></View>
        </Row>
        {photoUrl(profile.emoji) ? (
          <View style={{ alignItems: 'flex-start', marginBottom: space(3) }}>
            <Button label={t('photo.remove')} icon="trash-2" kind="ghost" size="sm" disabled={photoBusy} onPress={removePhoto} />
          </View>
        ) : null}
        {photoError ? <Txt v="small" color={color.bad} style={{ marginBottom: space(2) }}>{photoError}</Txt> : null}
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space(2) }}>
          {photoUrl(profile.emoji) ? (
            <Pressable onPress={() => setEmoji(profile.emoji)} accessibilityRole="radio" accessibilityState={{ selected: emoji === profile.emoji }} accessibilityLabel={t('photo.mine')}
              style={{ borderRadius: 26, borderWidth: emoji === profile.emoji ? 3 : 0, borderColor: color.text, padding: emoji === profile.emoji ? 0 : 3 }}>
              <Avatar name={name || '?'} tint={tint} emoji={profile.emoji} size={42} />
            </Pressable>
          ) : null}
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
        <SectionTitle title={t('account.title')} />
        {account === undefined ? null : account ? (
          <Card style={{ gap: space(3) }}>
            <Row gap={3}><IconPlate icon="mail" tint={color.accent} size={40} /><View style={{ flex: 1, minWidth: 0 }}><Txt v="small" dim>{t('account.signedInAs')}</Txt><Txt numberOfLines={1} style={{ textAlign: 'left' }}>{account.email}</Txt></View></Row>
            <Row gap={2}>
              {(['male', 'female'] as const).map((g) => (
                <Pressable key={g} disabled={accBusy} onPress={() => updateAccount({ gender: g })} accessibilityRole="radio" accessibilityState={{ selected: account.gender === g }}
                  style={{ flex: 1, height: 42, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center', backgroundColor: account.gender === g ? color.surface2 : color.surface, borderWidth: account.gender === g ? 2 : 1, borderColor: account.gender === g ? color.accent : color.line }}>
                  <Txt style={{ fontWeight: '700' }}>{t(`account.${g}`)}</Txt>
                </Pressable>
              ))}
            </Row>
            <Row gap={2}>
              <TextInput value={phone} onChangeText={setPhone} keyboardType="phone-pad" placeholder={t('account.phone')} placeholderTextColor={color.textFaint}
                style={{ flex: 1, height: 46, borderRadius: radius.md, backgroundColor: color.surface, borderWidth: 1, borderColor: color.line, color: color.text, paddingHorizontal: space(3), fontSize: 15, textAlign: 'left' }} />
              <Button label={t('profile.save')} size="sm" kind="secondary" disabled={accBusy || phone.trim() === (account.phone ?? '')} onPress={() => updateAccount({ phone: phone.trim() })} />
            </Row>
            {accMsg ? <Txt v="small" color={color.textDim}>{accMsg}</Txt> : null}
            <Button label={t('account.signOut')} icon="log-out" kind="ghost" size="sm" busy={accBusy} onPress={signOut} />
          </Card>
        ) : (
          <Card style={{ gap: space(3) }}>
            <Txt dim>{t('account.why')}</Txt>
            <Button label={t('account.cta')} icon="user-check" onPress={() => router.push('/account')} />
          </Card>
        )}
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
