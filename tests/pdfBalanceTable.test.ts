import assert from 'node:assert/strict';
import test from 'node:test';
import { classifyPdfDuplicates, onlyPdfHeaderLabels, verifyPdfSuggestedMapping, parsePdfBalancePages, parsePdfMoney, type PdfCell } from '../src/utils/pdfBalanceTable';

const line=(y:number, parts: Array<[number,string]>):PdfCell[]=>parts.map(([x,text])=>({x,y,text,width:text.length*5}));
test('reads TL, USD and EUR with strict Turkish/English grouping and rejects mixed currency',()=>{
  assert.deepEqual(parsePdfMoney('1.250,50 TL'),{cents:125050,explicit:false,unit:'TRY'});
  assert.equal(parsePdfMoney('(1,250.50 USD)')?.cents,-125050);
  assert.equal(parsePdfMoney('0,25 EUR')?.cents,25);
  assert.equal(parsePdfMoney('USD 100 EUR'),null);
  assert.equal(parsePdfMoney('1,12,30 TL'),null);
});
test('uses debit minus credit, ignores total row and prevents mixed currencies',()=>{
  const page=[
    ...line(600,[[10,'Cari Adı'],[180,'Borç'],[260,'Alacak'],[360,'Para Birimi']]),
    ...line(580,[[10,'Deneme A'],[180,'1.500,50'],[260,'500,25'],[360,'TRY']]),
    ...line(560,[[10,'Deneme B'],[180,'0'],[260,'200'],[360,'USD']]),
    ...line(540,[[10,'Deneme C'],[180,'1 EUR'],[260,'0'],[360,'USD']]),
    ...line(520,[[10,'Genel Toplam'],[180,'1.501,50'],[260,'700,25'],[360,'TRY']]),
  ];
  const result=parsePdfBalancePages([page]);
  assert.deepEqual(result.rows.map(r=>[r.name,r.openingBalance,r.currency]),[['Deneme A',1000.25,'TRY'],['Deneme B',-200,'USD']]);
  assert.equal(result.warnings.length,1);
});
test('requires direction and currency for unsigned generic balances',()=>{
  const page=[
    ...line(600,[[10,'Cari'],[220,'Bakiye (TL)'],[370,'Yön']]),
    ...line(580,[[10,'Deneme A'],[220,'200'],[370,'A']]),
    ...line(570,[[10,'Deneme B'],[220,'200']]),
    ...line(560,[[10,'Deneme C'],[220,'-200'],[370,'B']]),
    ...line(550,[[10,'Deneme D'],[220,'+100']]),
    ...line(540,[[10,'Deneme E'],[220,'300,00 B']]),
  ];
  const result=parsePdfBalancePages([page,[]]);
  assert.deepEqual(result.rows.map(r=>[r.name,r.openingBalance]),[['Deneme A',-200],['Deneme D',100],['Deneme E',300]]);
  assert.equal(result.warnings.length,2);
});
test('existing names and both occurrences of a repeated PDF name are skipped',()=>{
  const names=['Değirmen A.Ş.','Yeni firma','YENİ FİRMA','Başka'];
  const ids=classifyPdfDuplicates(names.map((name,i)=>({id:String(i),name,page:1,openingBalance:50,currency:'TRY'})),['Degirmen AS']);
  assert.deepEqual([...ids],['0','1','2']);
});

const reportHeader = (y=720)=>line(y,[[41,'Cari Kodu'],[103,'Adi Soyadi'],[207,'Ticari Unvani'],[337,'KPB Bakiyesi'],[410,'Valor'],[463,'Doviz Bakiyesi'],[548,'Valor']]);
test('Bakiyeler Listesi reads multiline TL and B/A without doubling the balance',()=>{
  const p = [
    ...reportHeader(),
    ...line(700,[[23,'1'],[43,'CR401'],[209,'Deneme Tekstil'],[341,'3.060,00'],[391,'B']]),
    ...line(691,[[366,'TL'],[469,'3.060,00'],[524,'B']]),
    ...line(675,[[23,'2'],[43,'CR402'],[105,'Deneme Kisi'],[341,'200,25 A']]),
    ...line(666,[[366,'TL'],[469,'200,25 A']]),
    ...line(642,[[207,'Genel Toplam'],[341,'3.060,00 B']]),
  ];
  const result=parsePdfBalancePages([p]);
  assert.deepEqual(result.rows.map(r=>[r.name,r.openingBalance,r.currency]),[['Deneme Tekstil',3060,'TRY'],['Deneme Kisi',-200.25,'TRY']]);
  assert.deepEqual(result.warnings,[]);
});
test('explicit currency in forex column is accepted; unexplained KPB and forex mismatch is skipped',()=>{
  const p=[
    ...reportHeader(),
    ...line(700,[[43,'CR301'],[209,'Deneme Doviz'],[341,'3.000,00 B']]),
    ...line(690,[[366,'TL'],[469,'100,00 B USD']]),
    ...line(674,[[43,'CR302'],[209,'Belirsiz Doviz'],[341,'4.000,00 B']]),
    ...line(664,[[366,'TL'],[469,'120,00 B']]),
  ];
  const result=parsePdfBalancePages([p]);
  assert.deepEqual(result.rows.map(r=>[r.name,r.openingBalance,r.currency]),[['Deneme Doviz',100,'USD']]);
  assert.match(result.warnings[0],/belirsiz 1 satır/);
});
test('detects repeated headers on 21 pages and retains more than 100 sample accounts',()=>{
  const pages=Array.from({length:21},(_,i)=>[
    ...reportHeader(),
    ...Array.from({length:18},(_,j)=>[
      ...line(700-j*27,[[43,'CR'+(i*18+j+101)],[208,'Deneme '+(i*18+j+101)],[341,'10,00 B']]),
      ...line(690-j*27,[[363,'TL'],[470,'10,00 B']]),
    ]).flat()
  ]);
  const r=parsePdfBalancePages(pages);
  assert.equal(r.rows.length,378);
  assert.equal(r.rows[377].page,21);
  assert.equal(r.warnings.length,0);
});


test('Gemini input contains only safe headings; validated mapping cannot swap debit and credit', () => {
  const p=[...line(720,[[31,'Customer Name'],[198,'Debit Amount'],[280,'Credit Amount'],[365,'Currency Code'],[465,'PRIVATE HEADING']]),
    ...line(695,[[31,'Demo Confidential'],[198,'123.45'],[280,'0'],[365,'TRY'],[465,'Secret record']])];
  const h=onlyPdfHeaderLabels(p)!;
  assert.deepEqual(h.labels,['customer name','debit amount','credit amount','currency code','']);
  assert.equal(verifyPdfSuggestedMapping(h,{name:0,debit:2,credit:1,currency:3}),null);
  assert.equal(verifyPdfSuggestedMapping(h,{name:0,debit:1,credit:2}),null);
  assert.deepEqual(parsePdfBalancePages([p]).rows,[]);
  const accepted=verifyPdfSuggestedMapping(h,{name:0,debit:1,credit:2,currency:3})!;
  const [row]=parsePdfBalancePages([p],new Map([[0,accepted]])).rows;
  assert.equal(row.openingBalance,123.45);
  assert.equal(row.currency,'TRY');
});

test('50-page reports keep all 1,200 rows and identify an ambiguous movement separately', () => {
  const pages=Array.from({length:50},(_,i)=>[
    ...reportHeader(800),
    ...Array.from({length:24},(_,j)=>{
      const n=i*24+j+101, y=780-j*28;
      return [
        ...line(y,[[43,'CR'+n],[208,'Deneme '+n],[341,'10,00 B']]),
        ...line(y-10,[[363,'TL'],[470,n===1300?'25,00 B':'10,00 B']]),
      ];
    }).flat()
  ]);
  const review=parsePdfBalancePages(pages);
  assert.equal(review.rows.length,1199);
  assert.equal(review.issues?.length,1);
  assert.equal(review.issues?.[0].page,50);
  assert.equal(review.issues?.[0].sourceCode,'CR1300');
  assert.match(review.issues?.[0].reason || '',/tutarları farklı/);
  assert.equal(review.rows.find(row=>row.name==='Deneme 1300'),undefined);
});
