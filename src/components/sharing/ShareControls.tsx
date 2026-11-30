import React, { useEffect, useState } from 'react';
import { getFunctions, httpsCallable } from 'firebase/functions';
import { auth } from '../../firebase';
import { KasaModal, primaryBtn, ghostBtn, fieldInput } from '../kasa/kasaUi';
import { logError } from '../../utils/errorLogger';

type Share = {token: string | null; pin?: string};
const manage = httpsCallable<{cariId:string; action:string; previous?:string|null}, Share>(getFunctions(auth.app,'europe-west1'),'manageStatementShare');

export function ShareControls({ cariId, name, onClose }: {cariId:string;name:string;onClose:()=>void}) {
  const [state,setState]=useState<Share|null>(null);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const [copied,setCopied]=useState(false);
  useEffect(()=>{
    let alive=true;
    manage({cariId,action:'status'}).then(r=>{if(alive)setState(r.data);}).catch(()=>{if(alive)setError('Paylaşım servisine bağlanılamadı.');});
    return ()=>{alive=false;};
  },[cariId]);
  async function change(action:'revoke'|'issue') {
    if(!state || busy)return;
    setBusy(true);setError('');setCopied(false);
    try {setState((await manage({cariId,action,previous:state.token})).data);}
    catch(e){logError(new Error('Paylaşım güncellenemedi.'),'ShareControls.change');setError('İşlem tamamlanamadı. Pencereyi yeniden açıp paylaşım durumunu kontrol edin.');}
    finally {setBusy(false);}
  }
  const url=state?.token ? 'https://osmangokdogan5527.github.io/muhasebe-app/#ekstre/'+state.token : '';
  return <KasaModal id="share-statement" title="Müşteriyle paylaş" subtitle={name} onClose={()=>{if(!busy)onClose();}}>
    <div className="space-y-3 text-sm">
      <p>Müşteri PIN ile kendi bakiyesini ve hesap hareketlerini görüntüler.</p>
      {error && <p role="alert">{error}</p>}
      {!state && !error && <p>Paylaşım durumu yükleniyor…</p>}
      {state && (url ? <>
        <label>Ekstre bağlantısı<input className={fieldInput} readOnly value={url} onFocus={e=>e.target.select()} /></label>
        {state.pin && <p>PIN <strong>{state.pin}</strong> · Bu kodu müşteriye ayrı iletin.</p>}
        <button className={primaryBtn} onClick={async()=>{try{await navigator.clipboard.writeText(url);setCopied(true);}catch{setError('Bağlantıyı seçip kopyalayabilirsiniz.');}}}>{copied?'Kopyalandı':'Bağlantıyı kopyala'}</button>
        <button disabled={busy} className={ghostBtn} onClick={()=>change('issue')}>Eski bağlantıyı kapat ve yenile</button>
        <button disabled={busy} className={ghostBtn} onClick={()=>change('revoke')}>Paylaşımı kapat</button>
      </> : <button disabled={busy} className={primaryBtn} onClick={()=>change('issue')}>Bağlantı ve PIN oluştur</button>)}
    </div>
  </KasaModal>;
}
