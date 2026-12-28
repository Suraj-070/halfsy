import { useApp, useLive } from '../lib/ctx';
import { BillCard } from '../lib/bill';
import { Err, Screen, Skeleton, T, tap } from '../lib/ui';

export default function Bills() {
  const { t } = useApp();
  const { data: [bills, r], error, setError, reload } = useLive(['/bills', '/rates']);
  const run = async (fn) => { try { await fn(); tap(); await reload(); } catch (e) { setError(e.message); } };
  return (
    <Screen top={false}>
      <Err>{error}</Err>
      {!bills && !error && <Skeleton />}
      {bills && !bills.length && <T muted>{t('none')}</T>}
      {bills?.map((b, i) => <BillCard key={b._id} i={i} bill={b} rates={r?.rates} run={run} />)}
    </Screen>
  );
}
