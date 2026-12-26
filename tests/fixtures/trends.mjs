import {ballots} from '../../site/consensus.js';
import {METHOD,newBook,takeSnapshot,summarize} from '../../site/track-record.js';

function daily(date='2026-12-25',hour=1,values=[90,65,30],count=3) {
  const updatedAt=date+'T'+String(hour).padStart(2,'0')+':08:00.000Z';
  const data={date,updatedAt,schemaVersion:6,boards:{}};
  for(const [i,b] of ballots.slice(0,count).entries()) {
    const items=values.map((v,j)=>({name:'微星 '+(j+1),company:'月球',openRouterId:'moon/m'+(j+1),rank:j+1,
      [b.metric]:v+i,priceIn:j*.015,priceOut:j*1.25,tieredPrice:j===2}));
    (b.primary?data:data.boards)[b.key]={items,updatedAt,date,metric:b.metric};
  }
  return data;
}
function pack(...samples) {
  if(!samples.length)samples=[daily(),daily('2026-12-26',10)];
  const volumes=new Map();
  for(const [i,raw] of samples.entries()) {
    const month=raw.date.slice(0,7);
    if(!volumes.has(month))volumes.set(month,newBook(month));
    const book=volumes.get(month),snapshot=takeSnapshot(book,raw,(i+1).toString(16).padStart(40,'0'));
    if(snapshot)book.snapshots.push(snapshot);
  }
  const books=[...volumes.values()].filter(b=>b.snapshots.length);
  return {books,missing:[],catalog:{schema:1,method:METHOD,months:books.map(summarize)}};
}

export {daily,pack};
