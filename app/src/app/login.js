import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { useApp } from '../lib/ctx';
import { C, CURRENCIES } from '../lib/theme';
import { Btn, Chips, Err, Field, Logo, Screen, T } from '../lib/ui';

export default function Login() {
  const { api, save, t } = useApp();
  const [mode, setMode] = useState('in'); // in | up | forgot | reset
  const [f, setF] = useState({ name: '', email: '', password: '', code: '', currency: 'AUD' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k) => (v) => setF((x) => ({ ...x, [k]: v }));
  const show = (m) => { setMode(m); setError(''); setF((x) => ({ ...x, password: '', code: '' })); };
  const go = async () => {
    setBusy(true); setError('');
    try {
      if (mode === 'forgot') { await api('/auth/forgot', { body: f }); show('reset'); }
      else save(await api(`/auth/${{ in: 'login', up: 'register', reset: 'reset' }[mode]}`, { body: f }));
    } catch (e) { setError(e.message); }
    setBusy(false);
  };
  const link = (label, to) => (
    <Pressable accessibilityRole="button" onPress={() => show(to)} style={{ padding: 12, alignItems: 'center' }}><T style={{ color: C.lilac }}>{t(label)}</T></Pressable>
  );
  return (
    <Screen>
      <View style={{ alignItems: 'center', gap: 8, marginVertical: 24 }}><Logo size={88} /><T style={{ fontSize: 30, fontWeight: '700' }}>Halfsy</T></View>
      {mode === 'up' && <Field label={t('name')} value={f.name} onChangeText={set('name')} autoComplete="name" />}
      <Field label={t('email')} value={f.email} onChangeText={set('email')} autoCapitalize="none" keyboardType="email-address" autoComplete="email" />
      {mode === 'reset' && <><T muted>{t('codeSent')}</T><Field label={t('emailCode')} value={f.code} onChangeText={set('code')} keyboardType="number-pad" autoComplete="one-time-code" /></>}
      {mode !== 'forgot' && <Field label={t(mode === 'reset' ? 'newPassword' : 'password')} value={f.password} onChangeText={set('password')} secureTextEntry onSubmitEditing={go} />}
      {mode === 'up' && <Chips options={CURRENCIES} value={f.currency} onChange={set('currency')} />}
      <Err>{error}</Err>
      <Btn title={t({ in: 'signIn', up: 'signUp', forgot: 'sendCode', reset: 'resetPassword' }[mode])} onPress={go} disabled={busy} />
      {mode === 'in' && link('forgot', 'forgot')}
      {mode === 'in' ? link('signUp', 'up') : link('signIn', 'in')}
    </Screen>
  );
}
