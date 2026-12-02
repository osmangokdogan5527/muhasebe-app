import React, { useMemo, useEffect, useRef, useState } from 'react';
import { db } from '../../firebase';
import { PublicStatementData, subscribePublicStatement } from '../../sharing/statementShareService';

import { statementYear } from '../../utils/dateUtils';
import './customerStatement.css';

const formatDate = (value: string) => value.split('-').reverse().join('.');
const PAGE_SIZE = 30;

export function CustomerStatement({ token }: { token: string }) {
  const [statement, setStatement] = useState<PublicStatementData | null>(null);
  const [status, setStatus] = useState('Ekstre yükleniyor…');
  const [period, setPeriod] = useState(() => statementYear());
  const [visible, setVisible] = useState(PAGE_SIZE);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    function refresh() {
      setPeriod(statementYear());
      const midnight = new Date();
      midnight.setHours(24, 0, 0, 0);
      timer = setTimeout(refresh, midnight.getTime() - Date.now() + 100);
    }
    refresh();
    return () => clearTimeout(timer);
  }, []);
  const rows = useMemo(() => statement?.rows.filter(row => row.date >= period.start && row.date <= period.end) || [], [statement, period]);
  const hadStatementRef = useRef(false);

  useEffect(() => {
    hadStatementRef.current = false;
    setVisible(PAGE_SIZE);
    setStatement(null);
    setStatus('Ekstre yükleniyor…');

    const unsubscribe = subscribePublicStatement(
      db,
      token,
      (data) => {
        if (!data) {
          setStatement(null);
          setStatus(hadStatementRef.current ? 'Bu ekstre bağlantısı kapatıldı.' : 'Bu ekstre bağlantısı geçersiz veya kapatılmış.');
          hadStatementRef.current = false;
          return;
        }
        hadStatementRef.current = true;
        setStatement(data);
        setStatus('Canlı');
      },
      () => {
        setStatement(null);
        hadStatementRef.current = false;
        setStatus(
          typeof navigator !== 'undefined' && navigator.onLine === false
            ? 'Bağlantı kurulamadı. İnternet bağlantınızı kontrol edin.'
            : 'Bu ekstre bağlantısı geçersiz veya kapatılmış.',
        );
      },
    );

    return () => {
      unsubscribe();
    };
  }, [token]);

  const money = (v: number) =>
    new Intl.NumberFormat('tr-TR', { style: 'currency', currency: statement?.currency || 'TRY' }).format(v);
  const last = rows.find(row => row.collection);

  return <main className="storm-statement">
    <div className="storm-sheet">
      <header className="storm-brand">
        <div><img src="./icons/icon-192.png" alt="" /><strong>Storm <small>Ön Muhasebe</small></strong></div>
        {statement && <span className="storm-live">● Canlı</span>}
      </header>
      <section className="storm-summary">
        <div><span className="storm-label">Cari hesap ekstresi</span>
          <h1>{statement?.customerName || 'Hesap ekstresi'}</h1>
          {statement && <p>Son 1 yıl · {formatDate(period.start)} – {formatDate(period.end)}</p>}
        </div>
        {statement && <div className="storm-total"><span>{statement.balance < 0 ? 'Alacağınız' : 'Kalan borcunuz'}</span>
          <strong>{money(Math.abs(statement.balance))}</strong></div>}
      </section>
      {!statement && <p role="status" className="storm-message">{status}</p>}
      {statement && <section className="storm-history">
        {last && <p className="storm-receipt"><b>Son tahsilat</b> {formatDate(last.date)} · {money(last.amount)}</p>}
        <h2>Hesap hareketleri</h2>
        {rows.length === 0 ? <p className="storm-message">Son bir yılda hesap hareketi yok.</p> :
          <table><thead><tr><th>Tarih</th><th>İşlem / Evrak no</th><th>Tutar</th></tr></thead>
          <tbody>{rows.slice(0, visible).map((r,i) => <tr key={i}><td>{formatDate(r.date)}</td>
            <td><strong>{r.type}</strong>{r.document && <small>{r.document}</small>}</td>
            <td className={r.collection ? 'storm-paid' : ''}>{money(r.amount)}</td></tr>)}</tbody></table>}
        {rows.length > visible && <button onClick={() => setVisible(count => count + PAGE_SIZE)}>Daha fazla hareket göster</button>}
      </section>}
    </div>
  </main>;
}
