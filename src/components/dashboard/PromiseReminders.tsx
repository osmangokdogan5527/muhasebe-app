import React, { useEffect, useState } from 'react';
import { Cari } from '../../types';
import { claimPromiseReminder } from '../../firebase';
import { logError } from '../../utils/errorLogger';
import { getTodayISO } from '../../utils/dateUtils';

function Reminder({ cari, today }: { cari: Cari; today: string }) {
  const promise = cari.collectionPromise!;
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    if (promise.notified) return;
    claimPromiseReminder(cari.id, promise.revision, today)
      .then(claimed => { if (claimed) setVisible(true); })
      .catch(err => logError(err instanceof Error ? err : new Error(String(err)), 'PromiseReminders.claim'));
  }, [cari.id, promise.revision, promise.notified, today]);
  if (!visible) return null;
  return <div role="status" className="flex items-center justify-between gap-3 rounded-xl border p-4">
    <span>Bugünkü tahsilat sözü · <strong>{cari.name}</strong> · {promise.amount.toLocaleString('tr-TR', { style: 'currency', currency: promise.currency })}</span>
    <button onClick={() => setVisible(false)}>Kapat</button>
  </div>;
}

export function PromiseReminders({ cariler }: { cariler: Cari[] }) {
  const [today, setToday] = useState(getTodayISO);
  useEffect(() => {
    const timer = window.setInterval(() => setToday(getTodayISO()), 60000);
    return () => window.clearInterval(timer);
  }, []);
  return <>{cariler.filter(c => c.collectionPromise?.remind && !c.collectionPromise.receiptId && c.collectionPromise.date === today)
    .map(c => <React.Fragment key={c.id + c.collectionPromise!.revision}><Reminder cari={c} today={today} /></React.Fragment>)}</>;
}
