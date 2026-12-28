import { useCallback, useState } from 'react';
import { View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { MONTHS } from '../../lib/calendar';
import { useApp, useLive } from '../../lib/ctx';
import { C, CATS } from '../../lib/theme';
import { fmt, toMinor } from '../../lib/money';
import { budgetRows, byMonth, lastMonths, personal } from '../../lib/stats';
import { reportHtml, saveReport } from '../../lib/report';
import { Bar, Btn, Card, Chips, Err, Field, H, Screen, Segmented, Skeleton, T, tap } from '../../lib/ui';

export default function Insights() {
  const { api, t, lang, home, session, save, version } = useApp();
  const [reportMonth, setReportMonth] = useState(() => lastMonths(1)[0]);
  const [tab, setTab] = useState('overview');
  const [edit, setEdit] = useState(null); // text values while editing budgets
  const [error, setError] = useState('');
  const { data: [expenses, r], error: loadError } = useLive(['/expenses', '/rates']);
  const data = expenses ? { expenses: personal(expenses), rates: r?.rates } : null;
  // Budgets may have been changed on another device.
  useFocusEffect(useCallback(() => {
    api('/me').then((user) => {
      const { avatar, ...me } = user;
      if (JSON.stringify(me) !== JSON.stringify(session.user)) save({ ...session, user: me });
    }).catch(() => {});
  }, [api, version]));

  if (!data) return <Screen><H>{t('insights')}</H><Err>{loadError}</Err>{!loadError && <Skeleton />}</Screen>;

  const months = lastMonths(6), all = byMonth(data.expenses, home, data.rates);
  const now = all[months[5]] || { total: 0, cats: {} }, before = all[months[4]]?.total || 0;
  const max = Math.max(1, ...months.map((m) => all[m]?.total || 0));
  const change = before ? Math.round(((now.total - before) / before) * 100) : null;
  const rows = budgetRows(session.user, now, home, data.rates);
  const startEdit = () => {
    // Show saved limits converted into the current home currency.
    setEdit(Object.fromEntries(rows.map((r) => [r.key, String(r.max / 100)])));
  };
  const saveBudgets = async () => {
    const budgets = {};
    for (const [k, v] of Object.entries(edit)) {
      if (!v.trim()) continue;
      const minor = toMinor(v);
      if (!(minor > 0)) return setError('Enter a valid amount');
      budgets[k] = minor;
    }
    try { const user = await api('/me', { method: 'PATCH', body: { budgets, budgetCurrency: home } }); save({ ...session, user }); setEdit(null); setError(''); tap(); } catch (e) { setError(e.message); }
  };

  return (
    <Screen>
      <H>{t('insights')}</H>
      <Segmented options={['overview', 'budgetTab', 'reportTab']} value={tab} onChange={setTab} label={t} />
      <T muted>{t('yourShare')}</T>
      {tab === 'overview' && (<>
      <Card>
        <T muted>{t('spent')}</T>
        <T style={{ fontSize: 34, fontWeight: '700' }}>{fmt(now.total, home)}</T>
        {change !== null && <T style={{ color: change > 0 ? C.red : C.green }}>{change > 0 ? '▲' : '▼'} {Math.abs(change)}% · {t('vsLast')}</T>}
        <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 10, height: 140 }}>
          {months.map((m, i) => (
            <View key={m} style={{ flex: 1, alignItems: 'center', gap: 6 }}>
              <Animated.View entering={FadeInDown.delay(i * 60)} accessibilityLabel={`${m} ${fmt(all[m]?.total || 0, home)}`} style={{ width: '100%', height: Math.max(4, ((all[m]?.total || 0) / max) * 110), borderRadius: 8, backgroundColor: i === 5 ? C.violet : C.chip }} />
              <T muted>{MONTHS[lang][Number(m.slice(5)) - 1].slice(0, lang === 'en' ? 3 : undefined)}</T>
            </View>
          ))}
        </View>
      </Card>

      {Object.keys(now.cats).length > 0 && (
        <Card i={2}>
          <T muted>{t('byCategory')}</T>
          {Object.entries(now.cats).sort((a, b) => b[1] - a[1]).map(([cat, v]) => (
            <View key={cat} style={{ gap: 4 }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><T>{t(cat)}</T><T>{fmt(v, home)} · {Math.round((v / now.total) * 100)}%</T></View>
              <Bar part={v / now.total} color={C.cats[cat] || C.cats.other} />
            </View>
          ))}
        </Card>
      )}
      </>)}

      {tab === 'budgetTab' && (<>
      <Card i={1}>
        <T style={{ fontWeight: '700' }}>{t('budgets')}</T>
        <Err>{error}</Err>
        {edit ? (
          <>
            {['total', ...CATS].map((k) => <Field key={k} label={`${t(k)} (${home})`} value={edit[k] || ''} keyboardType="decimal-pad" onChangeText={(v) => setEdit({ ...edit, [k]: v })} />)}
            <Btn title={t('save')} onPress={saveBudgets} />
            <Btn quiet title={t('cancel')} onPress={() => { setEdit(null); setError(''); }} />
          </>
        ) : (
          <>
            {!rows.length && <T muted>{t('noBudget')}</T>}
            {rows.map((r) => (
              <View key={r.key} style={{ gap: 4 }}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><T>{t(r.key)}</T><T>{fmt(r.used, home)} / {fmt(r.max, home)}</T></View>
                <Bar part={Math.min(1, r.part)} color={r.part > 1 ? C.red : r.part >= 0.8 ? C.amber : C.violet} />
                {r.part >= 0.8 && <T muted style={{ color: r.part > 1 ? C.red : C.amber }}>{t(r.part > 1 ? 'over' : 'nearly')}</T>}
              </View>
            ))}
            <Btn small quiet title={t('setBudgets')} onPress={startEdit} />
          </>
        )}
      </Card>
      </>)}

      {tab === 'reportTab' && (<>
      <Card i={2}>
        <T style={{ fontWeight: '700' }}>{t('report')}</T>
        <Chips options={months.slice(3)} value={reportMonth} onChange={setReportMonth} />
        <Btn small title={t('getPdf')} onPress={() => saveReport(reportHtml({ month: reportMonth, expenses: data.expenses, home, rates: data.rates, name: session.user.name, t })).catch((e) => setError(e.message))} />
      </Card>
      </>)}
    </Screen>
  );
}
