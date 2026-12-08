import React, { useEffect, useMemo, useState } from 'react';
import { Cari, Transaction } from '../../types';
import { buildCollectionList } from '../../utils/collectionList';
import { MASKED_AMOUNT, useBalancePrivacy } from '../cariler/useBalancePrivacy';
import { claimPromiseReminder } from '../../firebase';
import { logError } from '../../utils/errorLogger';
import { getTodayISO } from '../../utils/dateUtils';

function Reminder({ cari, today, remaining }: { cari: Cari; today: string; remaining: number }) {
  const promise = cari.collectionPromise!;
  const [visible, setVisible] = useState(false);
  const { isHidden } = useBalancePrivacy();
  useEffect(() => {
    if (promise.notified) return;
    claimPromiseReminder(cari.id, promise.revision, today)
      .then(claimed => { if (claimed) setVisible(true); })
      .catch(err => logError(err instanceof Error ? err : new Error(String(err)), 'PromiseReminders.claim'));
  }, [cari.id, promise.revision, promise.notified, today]);
  if (!visible) return null;
  return <div role="status" className="flex items-center justify-between gap-3 rounded-xl border p-4">
    <span>Bugünkü tahsilat sözü · <strong>{cari.name}</strong> · {isHidden(cari.id) ? MASKED_AMOUNT : remaining.toLocaleString('tr-TR', { style: 'currency', currency: promise.currency })}</span>
    <button onClick={() => setVisible(false)}>Kapat</button>
  </div>;
}

export function PromiseReminders({ cariler, transactions }: { cariler: Cari[]; transactions: Transaction[] }) {
  const [today, setToday] = useState(getTodayISO);
  useEffect(() => {
    const timer = window.setInterval(() => setToday(getTodayISO()), 60000);
    return () => window.clearInterval(timer);
  }, []);
  const rows = useMemo(() => buildCollectionList(cariler, transactions, today).today, [cariler, transactions, today]);
  return <>{rows.filter(row => row.promise.remind)
    .map(({ cari, promise, remaining }) => <React.Fragment key={cari.id + promise.revision}>
      <Reminder cari={cari} today={today} remaining={remaining} />
    </React.Fragment>)}</>;
}
