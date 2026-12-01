import React, { useEffect, useState } from 'react';

type Row = {date:string; document:string; type:string; amount:number; collection:boolean};
type Statement = {customer:{name:string;currency:string;balance:number};rows:Row[]};
const endpoint='https://europe-west1-aesthetic-light-cw2h4.cloudfunctions.net/watchStatement';

export function CustomerStatement({token}:{token:string}) {
  const [needsPin,setNeedsPin]=useState(false);
  const [input,setInput]=useState('');
  const [pin,setPin]=useState('');
  const [statement,setStatement]=useState<Statement|null>(null);
  const [status,setStatus]=useState('Ekstre yükleniyor…');
  useEffect(()=>{
    if(needsPin && !pin)return;
    const controller=new AbortController();
    let timer:ReturnType<typeof setTimeout>;
    function close(message:string) {
      setStatement(null);setStatus(message);setPin('');setInput('');
    }
    async function connect() {
      try {
        const response=await fetch(endpoint,{method:'POST',credentials:'omit',referrerPolicy:'no-referrer',cache:'no-store',
          headers:{'Content-Type':'application/json'},body:JSON.stringify({token,pin}),signal:controller.signal});
        if(controller.signal.aborted)return;
        if(response.status===401){setNeedsPin(true);setStatus('Bu eski bağlantı PIN ile korunuyor.');return;}
        if(response.status===403){close(needsPin ? 'PIN veya bağlantı geçersiz.' : 'Bu ekstre bağlantısı geçersiz veya kapatılmış.');return;}
        if(!response.ok || !response.body)throw new Error();
        const reader=response.body.pipeThrough(new TextDecoderStream()).getReader();
        let buffer='';
        while(true){
          const {done,value}=await reader.read();
          if(controller.signal.aborted)return;
          if(done)break;
          buffer+=value;
          let end;
          while((end=buffer.indexOf('\n'))>=0){
            const data=JSON.parse(buffer.slice(0,end));
            buffer=buffer.slice(end+1);
            if(data.event==='statement'){setStatement(data);setStatus('Canlı');}
            if(data.event==='closed'){close('Bu ekstre bağlantısı kapatıldı.');return;}
          }
        }
      } catch {if(controller.signal.aborted)return;}
      if(!controller.signal.aborted){setStatement(null);setStatus('Yeniden bağlanılıyor…');timer=setTimeout(connect,3500);}
    }
    connect();
    return ()=>{controller.abort();clearTimeout(timer);};
  },[pin,token,needsPin]);
  const money=(v:number)=>new Intl.NumberFormat('tr-TR',{style:'currency',currency:statement?.customer.currency || 'TRY'}).format(v);
  const last=statement?.rows.find(row=>row.collection);
  return <main className="min-h-screen bg-slate-50 text-slate-900 px-4 py-8"><section className="mx-auto max-w-xl space-y-4">
    <h1 className="text-2xl font-bold">Hesap ekstresi</h1>
    <p role="status">{status}</p>
    {needsPin && !pin && <form className="space-y-3" onSubmit={e=>{e.preventDefault();setPin(input);setStatus('Bağlanılıyor…');}}>
      <label className="block">Müşteri PIN’i<input className="block border rounded-lg p-3 bg-white" type="password" inputMode="numeric" pattern="[0-9]{6}" maxLength={6} required autoComplete="off" value={input} onChange={e=>setInput(e.target.value)} /></label>
      <button className="bg-blue-700 text-white rounded-lg px-4 py-2">Ekstreyi aç</button></form>}
    {statement && <><div className="bg-white rounded-xl p-4 space-y-2"><h2 className="font-bold">{statement.customer.name}</h2>
      <p>{statement.customer.balance<0?'Alacağınız':'Kalan borcunuz'} <strong>{money(Math.abs(statement.customer.balance))}</strong></p>
      {last && <p>Son ödemeniz · {last.date} · {money(last.amount)}</p>}</div>
      <h2 className="font-semibold">Hesap hareketleri</h2>
      {statement.rows.length===0 && <p>Henüz hareket yok.</p>}
      <ul className="bg-white rounded-xl divide-y divide-slate-200">{statement.rows.map((r,i)=><li className="flex justify-between gap-2 p-3" key={i}>
        <div><strong>{r.type}</strong><p className="text-sm text-slate-600">{r.date} · {r.document || '—'}</p></div><span>{money(r.amount)}</span>
      </li>)}</ul></>}
  </section></main>;
}
