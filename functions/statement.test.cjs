// Run with the Firestore emulator and a demo project.
const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const {randomUUID} = require('node:crypto');
const {getFirestore} = require('firebase-admin/firestore');
const {manageStatementShare,watchStatement} = require('./index.cjs');

test('owner creates a share, customer sees only its ledger, changes arrive and revocation clears the stream', {timeout:30000,skip:!process.env.FIRESTORE_EMULATOR_HOST || !process.env.GCLOUD_PROJECT?.startsWith('demo-')}, async () => {
  const db = getFirestore('ai-studio-59bd0d02-f537-4d2e-bf76-4d16ab336635');
  const tenant = 'demo_'+randomUUID().slice(0,8);
  const base=db.doc('users/'+tenant);
  await base.collection('cariler').doc('a').set({name:'Firma A',balance:100,currency:'TRY',notes:'PRIVATE'});
  await base.collection('islemler').doc('sale').set({cariId:'a',type:'sale',date:'2026-11-30',amount:100,description:'PRIVATE'});
  await base.collection('islemler').doc('other').set({cariId:'b',type:'sale',date:'2026-11-30',amount:999});
  const owner=(data)=>manageStatementShare.run({auth:{token:{email:tenant+'@storm.com',firebase:{sign_in_provider:'password'}}},data:{cariId:'a',...data}});
  const {token}=await owner({action:'issue',previous:null});
  const server=http.createServer(async(req,res)=>{
    // The Functions framework normally supplies Express request/response methods.
    let body='';for await(const chunk of req)body+=chunk;
    req.body=JSON.parse(body);res.set=(k,v)=>res.setHeader(k,v);res.type=x=>res.setHeader('content-type',x);
    res.sendStatus=code=>{res.statusCode=code;res.end();};
    await watchStatement(req,res);
  });
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const request=(link)=>fetch('http://127.0.0.1:'+server.address().port,{method:'POST',body:JSON.stringify({token:link})});
  try{
    assert.equal((await request('0'.repeat(64))).status,403);
    const result=await request(token);assert.equal(result.status,200);
    const reader=result.body.pipeThrough(new TextDecoderStream()).getReader();
    let buffer='';
    async function next(){
      while(!buffer.includes('\n')){const {value,done}=await reader.read();assert.equal(done,false);buffer+=value;}
      const end=buffer.indexOf('\n'),event=JSON.parse(buffer.slice(0,end));buffer=buffer.slice(end+1);return event;
    }
    const first=await next();assert.equal(first.rows.length,1);assert.equal(first.customer.name,'Firma A');assert.ok(!JSON.stringify(first).includes('PRIVATE'));
    await base.collection('islemler').doc('receipt').set({cariId:'a',type:'collection',account:'cash',amount:25,date:'2026-12-01'});
    assert.equal((await next()).rows[0].amount,25);
    const replacement=await owner({action:'issue',previous:token});
    assert.notEqual(replacement.token,token);
    assert.equal((await next()).event,'closed');assert.equal((await request(token)).status,403);
    await owner({action:'revoke',previous:replacement.token});
    assert.equal((await request(replacement.token)).status,403);
  }finally{server.closeAllConnections();await new Promise(resolve=>server.close(resolve));await db.terminate();}
});
