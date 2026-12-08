import assert from 'node:assert/strict';
import test from 'node:test';
import { classifyPdfDuplicates, parsePdfBalancePages, parsePdfMoney, type PdfCell } from '../src/utils/pdfBalanceTable';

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
