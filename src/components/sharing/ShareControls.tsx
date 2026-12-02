import React, { useEffect, useRef, useState } from 'react';
import { copyStatementLink } from '../../sharing/copyStatementLink';
import { auth, db, getActiveUserId } from '../../firebase';
import { KasaModal, primaryBtn, ghostBtn, fieldInput } from '../kasa/kasaUi';
import { logError } from '../../utils/errorLogger';
import {
  getStatementShareToken,
  issueStatementShare,
  revokeStatementShare,
  syncSharedStatementIfActive,
} from '../../sharing/statementShareService';

type ShareState = { token: string | null };

function buildShareUrl(token: string): string {
  const brandedBase = import.meta.env.VITE_STATEMENT_PUBLIC_URL?.trim();
  if (brandedBase) {
    const url = new URL(brandedBase);
    if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash) {
      throw new Error('Ekstre yayın adresi geçersiz.');
    }
    url.hash = 'ekstre/' + token;
    return url.href;
  }
  const baseUrl = window.location.protocol.startsWith('http')
    ? `${window.location.origin}${window.location.pathname}`
    : 'https://osmangokdogan5527.github.io/muhasebe-app/';
  return `${baseUrl}#ekstre/${token}`;
}

export function ShareControls({ cariId, name, onClose }: { cariId: string; name: string; onClose: () => void }) {
  const linkInput = useRef<HTMLInputElement>(null);
  const [state, setState] = useState<ShareState | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let alive = true;
    const tenantId = getActiveUserId();
    if (!tenantId || !auth.currentUser) {
      setError('Paylaşım için internet bağlantısı ve firma oturumu gerekir.');
      return;
    }
    getStatementShareToken(db, tenantId, cariId)
      .then((token) => {
        if (!alive) return;
        setState({ token });
        if (token) {
          void syncSharedStatementIfActive(db, tenantId, cariId);
        }
      })
      .catch((err) => {
        logError(err instanceof Error ? err : new Error(String(err)), 'ShareControls.load');
        if (alive) setError('Paylaşım durumu yüklenemedi.');
      });
    return () => {
      alive = false;
    };
  }, [cariId]);

  async function change(action: 'revoke' | 'issue') {
    const tenantId = getActiveUserId();
    if (!state || busy) return;
    if (!tenantId || !auth.currentUser) {
      setError('Paylaşım için internet bağlantısı ve firma oturumu gerekir.');
      return;
    }
    setBusy(true);
    setError('');
    setCopied(false);
    try {
      if (action === 'revoke') {
        await revokeStatementShare(db, tenantId, cariId);
        setState({ token: null });
      } else {
        const token = await issueStatementShare(db, tenantId, cariId);
        setState({ token });
      }
    } catch (e) {
      logError(e instanceof Error ? e : new Error('Paylaşım güncellenemedi.'), 'ShareControls.change');
      setError('İşlem tamamlanamadı. Pencereyi yeniden açıp paylaşım durumunu kontrol edin.');
    } finally {
      setBusy(false);
    }
  }

  const url = state?.token ? buildShareUrl(state.token) : '';

  return (
    <KasaModal id="share-statement" title="Müşteriyle paylaş" subtitle={name} onClose={() => { if (!busy) onClose(); }}>
      <div className="space-y-3 text-sm">
        <p>Bağlantıyı alan müşteri PIN girmeden yalnızca bu cari hesabın bakiyesini ve hesap hareketlerini canlı olarak görüntüleyebilir.</p>
        {error && <p role="alert" className="text-rose-400">{error}</p>}
        {!state && !error && <p>Paylaşım durumu yükleniyor…</p>}
        {state && (
          url ? (
            <>
              <label className="block">
                <span className="block mb-1 text-xs font-semibold text-slate-300">Ekstre bağlantısı</span>
                <input ref={linkInput} className={fieldInput} readOnly value={url} onFocus={(e) => e.target.select()} />
              </label>
              <button
                className={primaryBtn}
                disabled={busy}
                onClick={async () => {
                  const input = linkInput.current;
                  if (!input) return;
                  const success = await copyStatementLink(input);
                  if (input !== linkInput.current || input.value !== url) return;
                  setCopied(success);
                  setError(success ? '' : 'Otomatik kopyalama engellendi. Seçili bağlantıyı cihazınızın Kopyala komutuyla kopyalayabilirsiniz.');
                }}
              >
                {copied ? 'Kopyalandı' : 'Bağlantıyı kopyala'}
              </button>
              <button disabled={busy} className={ghostBtn} onClick={() => change('issue')}>
                Eski bağlantıyı kapat ve yenile
              </button>
              <button disabled={busy} className={ghostBtn} onClick={() => change('revoke')}>
                Paylaşımı kapat
              </button>
            </>
          ) : (
            <button disabled={busy} className={primaryBtn} onClick={() => change('issue')}>
              Ekstre bağlantısı oluştur
            </button>
          )
        )}
      </div>
    </KasaModal>
  );
}
