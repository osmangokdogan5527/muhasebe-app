const { randomBytes, createHash, timingSafeEqual } = require('node:crypto');
const { initializeApp } = require('firebase-admin/app');
const { getFirestore } = require('firebase-admin/firestore');
const { onCall, onRequest, HttpsError } = require('firebase-functions/v2/https');

initializeApp({projectId: process.env.GCLOUD_PROJECT || 'aesthetic-light-cw2h4'});
const db = getFirestore('ai-studio-59bd0d02-f537-4d2e-bf76-4d16ab336635');
const settings = { region: 'europe-west1', maxInstances: 12 };
const hash = value => createHash('sha256').update(value).digest('hex');
const linkRef = token => db.collection('statementLinks').doc(hash(token));
const activeFirm = snap => !snap.exists || (snap.get('status') || 'active') === 'active';

exports.manageStatementShare = onCall(settings, async req => {
  const tenant = /^([a-z0-9_]{3,30})@storm\.com$/.exec(req.auth?.token.email || '')?.[1];
  if (!tenant || req.auth.token.firebase?.sign_in_provider !== 'password') throw new HttpsError('permission-denied', 'Firma oturumu gerekli.');
  const { cariId, action, previous } = req.data || {};
  if (typeof cariId !== 'string' || !/^[^/]{1,150}$/.test(cariId) || !['status','issue','revoke'].includes(action))
    throw new HttpsError('invalid-argument','Geçersiz istek.');
  const mapping = db.collection('statementOwners').doc(hash(JSON.stringify([tenant,cariId])));
  return db.runTransaction(async tx => {
    const [owner, firm, cari] = await tx.getAll(mapping, db.doc('firmalar/'+tenant), db.doc('users/'+tenant+'/cariler/'+cariId));
    if (!activeFirm(firm) || !cari.exists) throw new HttpsError('permission-denied','Paylaşım kullanılamıyor.');
    const current = owner.get('token') || null;
    if (action === 'status') return { token: current };
    if (previous !== current) throw new HttpsError('aborted','Paylaşım değişti. Pencereyi yeniden açın.');
    if (current) tx.delete(linkRef(current));
    if (action === 'revoke') { tx.delete(mapping); return {token:null}; }
    const token = randomBytes(32).toString('hex');
    tx.set(mapping,{token});
    tx.set(linkRef(token),{tenant,cariId,access:'link'});
    return {token};
  });
});

const labels = {sale:'Satış',purchase:'Alış',collection:'Tahsilat',payment:'Ödeme',sale_return:'Satış iadesi',purchase_return:'Alış iadesi'};
function publicRow(doc) {
  const t = doc.data();
  if (!Object.hasOwn(labels,t.type)) return [];
  const adjustment = t.account === '' && ['collection','payment'].includes(t.type);
  return [{date:t.date, order:t.createdAt || '', document:t.invoiceNo || '', type:adjustment?'Bakiye düzeltmesi':labels[t.type],
    amount:Number(t.convertedAmount || t.amount) || 0, collection:t.type === 'collection' && !adjustment}];
}

exports.watchStatement = onRequest({...settings, timeoutSeconds: 300, cors: true}, async (req,res) => {
  res.set('Cache-Control','no-store, private');
  if (req.method !== 'POST') return res.sendStatus(405);
  const {token,pin} = req.body || {};
  if (typeof token !== 'string' || !/^[a-f0-9]{64}$/.test(token)) return res.sendStatus(403);
  const link = linkRef(token);
  let identity;
  try {
    identity = await db.runTransaction(async tx => {
      const snapshot = await tx.get(link);
      const data = snapshot.data();
      if (!data || data.lockedUntil > Date.now()) return null;
      if (data.access === 'link' && !data.pinHash) return {tenant:data.tenant,cariId:data.cariId};
      if (!data.pinHash) return null;
      if (typeof pin !== 'string' || !/^\d{6}$/.test(pin)) return {needsPin:true};
      if (!timingSafeEqual(Buffer.from(data.pinHash,'hex'),Buffer.from(hash(token+':'+pin),'hex'))) {
        const failed = (data.failed || 0) + 1;
        tx.update(link,failed >= 5 ? {failed:0,lockedUntil:Date.now()+900000} : {failed});
        return null;
      }
      if (data.failed) tx.update(link,{failed:0});
      return {tenant:data.tenant,cariId:data.cariId};
    });
  } catch { return res.sendStatus(503); }
  if (!identity) return res.sendStatus(403);
  if (identity.needsPin) return res.sendStatus(401);
  const {tenant,cariId} = identity;
  const base=db.doc('users/'+tenant);
  res.type('application/x-ndjson');
  res.flushHeaders();
  await new Promise(resolve => {
    const subscriptions=[];
    let readyLink=false,readyFirm=false,customer,rows,ended=false;
    function send(event) { if (!ended && !res.destroyed) res.write(JSON.stringify(event)+'\n'); }
    function finish(reason) {
      if (ended) return;
      if (reason) send({event:reason});
      ended=true;
      clearTimeout(deadline);
      clearInterval(heartbeat);
      for (const unsubscribe of subscriptions) unsubscribe();
      res.end();
      resolve();
    }
    const deadline=setTimeout(()=>finish('reconnect'),245000);
    const heartbeat=setInterval(()=>send({event:'heartbeat'}),20000);
    res.on('close',()=>finish());
    function render() {
      if (readyLink && readyFirm && customer && rows) send({event:'statement',customer,rows});
    }
    function watch(ref,receive) {
      subscriptions.push(ref.onSnapshot(snapshot => {receive(snapshot);render();},()=>finish('unavailable')));
    }
    watch(link,s=>{if (!s.exists) finish('closed'); else readyLink=true;});
    watch(db.doc('firmalar/'+tenant),s=>{if (!activeFirm(s)) finish('closed'); else readyFirm=true;});
    watch(base.collection('cariler').doc(cariId),s=>{
      if (!s.exists) return finish('closed');
      customer={name:s.get('name'),currency:s.get('currency') || 'TRY',balance:Number(s.get('balance')) || 0};
    });
    watch(base.collection('islemler').where('cariId','==',cariId),s=>{
      rows=s.docs.flatMap(publicRow).sort((a,b)=>b.date.localeCompare(a.date) || b.order.localeCompare(a.order))
        .map(({order,...row})=>row);
    });
  });
});
