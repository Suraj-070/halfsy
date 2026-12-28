import { useCallback, useState } from 'react';
import { Platform, Switch, View } from 'react-native';
import { Stack, useFocusEffect, useLocalSearchParams } from 'expo-router';
import * as Picker from 'expo-image-picker';
import * as LocalAuth from 'expo-local-authentication';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { unlockPrompt, useApp } from '../lib/ctx';
import { CatTile } from '../lib/expense-row';
import { Avatar } from '../lib/avatar';
import { C, CURRENCIES } from '../lib/theme';
import { day } from '../lib/money';
import { clearReminders } from '../lib/reminders';
import { Btn, Card, Chips, confirm, Err, Field, Screen, T, tap } from '../lib/ui';

// Cells starting with = + - @ are quoted so spreadsheets do not run them as formulas.
const cell = (v) => `"${String(v).replace(/^([=+\-@\t\r])/, "'$1").replace(/"/g, '""')}"`;

export default function Settings() {
  const { section } = useLocalSearchParams();
  const { api, t, lang, setLang, session, save, home, themeMode, setTheme, showAs, setShowAs, lockOn, setLock, version, simple, setSimple } = useApp();
  const [avatar, setAvatar] = useState(null);
  const [canLock, setCanLock] = useState(false);
  const [form, setForm] = useState({ name: '', email: '', emailPassword: '', current: '', next: '' });
  const [note, setNote] = useState('');
  const field = (k) => (v) => setForm((x) => ({ ...x, [k]: v }));
  const keep = (user) => { const { avatar: a, ...rest } = user; save({ ...session, user: rest }); };
  useFocusEffect(useCallback(() => {
    setForm((x) => ({ ...x, name: session.user.name, email: session.user.email }));
    api('/me').then((u) => setAvatar(u.avatar)).catch(() => {});
    if (Platform.OS !== 'web') Promise.all([LocalAuth.hasHardwareAsync(), LocalAuth.isEnrolledAsync()]).then(([h, e]) => setCanLock(h && e)).catch(() => {});
  }, [api, version]));
  const attempt = async (fn) => { setError(''); setNote(''); try { await fn(); setNote(t('saved')); tap(); } catch (e) { setError(e.message); } };
  const pickAvatar = () => attempt(async () => {
    const r = await Picker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], quality: 1 });
    if (r.canceled) return;
    const image = await ImageManipulator.manipulate(r.assets[0].uri).resize({ width: 256, height: 256 }).renderAsync();
    const out = await image.saveAsync({ format: SaveFormat.JPEG, compress: 0.6, base64: true });
    const user = await api('/me', { method: 'PATCH', body: { avatar: `data:image/jpeg;base64,${out.base64}` } });
    setAvatar(user.avatar);
  });
  const toggleLock = async (on) => { if (!on || await unlockPrompt()) setLock(on); };
  const [error, setError] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [password, setPassword] = useState('');
  const deleteAccount = () => confirm(t('deleteSure'), async () => {
    try { await api('/me', { method: 'DELETE', body: { password } }); clearReminders(); save(null); } catch (e) { setError(e.message); }
  });
  const setCurrency = async (currency) => {
    try { keep(await api('/me', { method: 'PATCH', body: { currency } })); } catch (e) { setError(e.message); }
  };
  const exportCsv = async () => {
    try {
      const rows = [['date', 'title', 'category', 'currency', 'total', 'your_share', 'type', 'note']];
      for (const e of await api('/expenses')) rows.push([day(e.date), e.title, e.category, e.currency, (e.amount / 100).toFixed(2), (e.myShare / 100).toFixed(2), e.room ? 'room' : 'personal', e.note || '']);
      const csv = rows.map((r) => r.map(cell).join(',')).join('\n');
      if (Platform.OS === 'web') {
        const a = document.createElement('a');
        a.href = URL.createObjectURL(new Blob(['\ufeff' + csv], { type: 'text/csv' })); a.download = 'halfsy.csv'; a.click();
        URL.revokeObjectURL(a.href);
      } else {
        const file = new File(Paths.cache, 'halfsy.csv');
        file.create({ overwrite: true }); file.write('\ufeff' + csv);
        await Sharing.shareAsync(file.uri, { mimeType: 'text/csv' });
      }
    } catch (e) { setError(e.message); }
  };
  return (
    <Screen top={false}>
      <Stack.Screen options={{ title: t({ edit: 'editProfile', prefs: 'preferences', account: 'account' }[section] || 'preferences') }} />
      {section === 'edit' && (<>
        <View style={{ alignItems: 'center' }}><Avatar name={session.user.name} uri={avatar} size={88} /></View>
          <Card>
            <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
              <Btn small quiet title={t('changePhoto')} onPress={pickAvatar} />
              {avatar && <Btn small quiet title={t('remove')} onPress={() => attempt(async () => { await api('/me', { method: 'PATCH', body: { avatar: '' } }); setAvatar(null); })} />}
            </View>
            <Field label={t('name')} value={form.name} onChangeText={field('name')} />
            <Btn small title={t('save')} onPress={() => attempt(async () => keep(await api('/me', { method: 'PATCH', body: { name: form.name } })))} />
          </Card>
          <Card>
            <Field label={t('email')} value={form.email} onChangeText={field('email')} autoCapitalize="none" keyboardType="email-address" />
            <Field label={t('currentPassword')} value={form.emailPassword} onChangeText={field('emailPassword')} secureTextEntry />
            <Btn small title={t('changeEmail')} onPress={() => attempt(async () => keep(await api('/me/email', { body: { email: form.email, password: form.emailPassword } })))} />
          </Card>
          <Card>
            <Field label={t('currentPassword')} value={form.current} onChangeText={field('current')} secureTextEntry />
            <Field label={t('newPassword')} value={form.next} onChangeText={field('next')} secureTextEntry />
            <Btn small title={t('changePassword')} onPress={() => attempt(async () => { save(await api('/me/password', { body: { password: form.current, newPassword: form.next } })); setForm((x) => ({ ...x, current: '', next: '' })); })} />
          </Card>
          {note ? <T style={{ color: C.green }}>{note}</T> : null}
      </>)}
      {section === 'prefs' && (<>
      <Card><T muted>{t('appearance')}</T><Chips options={['system', 'dark', 'light']} value={themeMode} onChange={setTheme} label={t} /></Card>
      <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <View style={{ flex: 1 }}><T style={{ fontWeight: '600' }}>{t('simpleMode')}</T><T muted>{t('simpleHelp')}</T></View>
        <Switch accessibilityLabel={t('simpleMode')} value={simple} onValueChange={setSimple} trackColor={{ true: C.violet, false: C.chip }} thumbColor="#fff" />
      </Card>
      {canLock && (
        <Card style={{ flexDirection: 'row', alignItems: 'center' }}>
          <View style={{ flex: 1 }}><T style={{ fontWeight: '600' }}>{t('appLock')}</T><T muted>{t('appLockHelp')}</T></View>
          <Switch accessibilityLabel={t('appLock')} value={lockOn} onValueChange={toggleLock} trackColor={{ true: C.violet, false: C.chip }} thumbColor="#fff" />
        </Card>
      )}
      {session.user.categories?.length > 0 && (
        <Card>
          <T muted>{t('myCategories')}</T>
          {session.user.categories.map((name) => (
            <View key={name} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <CatTile name={name} size={38} />
              <View style={{ flex: 1 }}><T style={{ fontWeight: '600' }}>{name}</T></View>
              <Btn small quiet title={t('remove')} onPress={() => confirm(`${t('remove')} ${name}?`, () => attempt(async () => keep(await api('/me', { method: 'PATCH', body: { categories: session.user.categories.filter((x) => x !== name) } }))))} />
            </View>
          ))}
        </Card>
      )}
      <Card><T muted>{t('homeCurrency')}</T><Chips options={CURRENCIES} value={home} onChange={setCurrency} /></Card>
      <Card><T muted>{t('showAs')}</T><Chips options={['both', 'mine', 'posted']} value={showAs} onChange={setShowAs} label={(o) => t(`as_${o}`)} /></Card>
      <Card><T muted>{t('language')}</T><Chips options={['en', 'ne']} value={lang} onChange={setLang} label={(l) => (l === 'en' ? 'English' : 'नेपाली')} /></Card>
      </>)}
      <Err>{error}</Err>
      {section === 'account' && (<>
        <Btn quiet title={t('export')} onPress={exportCsv} />
      {deleting ? (
        <Card>
          <T>{t('deleteInfo')}</T>
          <Field label={t('currentPassword')} value={password} onChangeText={setPassword} secureTextEntry />
          <Btn title={t('deleteAccount')} onPress={deleteAccount} />
          <Btn quiet title={t('cancel')} onPress={() => { setDeleting(false); setPassword(''); setError(''); }} />
        </Card>
      ) : <Btn quiet title={t('deleteAccount')} onPress={() => setDeleting(true)} />}
      </>)}
    </Screen>
  );
}
