import { useCallback, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { useApp } from '../lib/ctx';
import { BillCard } from '../lib/bill';
import { Err, Screen, Skeleton, T, tap } from '../lib/ui';

export default function Bills() {
  const { api, t, version } = useApp();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const load = useCallback(async () => {
    try { const [bills, r] = await Promise.all([api('/bills'), api('/rates')]); setData({ bills, rates: r.rates }); setError(''); } catch (e) { setError(e.message); }
  }, [api, version]);
  useFocusEffect(useCallback(() => { load(); }, [load]));
  const run = async (fn) => { try { await fn(); tap(); await load(); } catch (e) { setError(e.message); } };
  return (
    <Screen top={false}>
      <Err>{error}</Err>
      {!data && !error && <Skeleton />}
      {data && !data.bills.length && <T muted>{t('none')}</T>}
      {data?.bills.map((b, i) => <BillCard key={b._id} i={i} bill={b} rates={data.rates} run={run} />)}
    </Screen>
  );
}
