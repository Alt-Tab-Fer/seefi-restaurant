'use strict';
const {DatabaseSync}=require('node:sqlite');
const {randomUUID,randomBytes}=require('node:crypto');
const R=require('../js/reservation-rules.js');
class BookingError extends Error{constructor(status,message){super(message);this.status=status;}}
function createBooking(dbPath, config, clock=R.now) {
  const countOk=n=>Number.isInteger(n)&&n>=0&&n<=250;
  const configured=countOk(config.fourPersonTables)&&countOk(config.sixPersonTables)&&countOk(config.eightPersonTables)&&config.fourPersonTables+config.sixPersonTables+config.eightPersonTables>0;
  if(!Array.isArray(config.closedDates)||config.closedDates.some(d=>!R.parse(d)))throw new Error('Controleer closedDates in server/config.json.');
  const tables=[];
  if(configured)for(const [size,count] of [[4,config.fourPersonTables],[6,config.sixPersonTables],[8,config.eightPersonTables]])for(let i=1;i<=count;i++)tables.push({id:size+'-'+i,size});
  const db=new DatabaseSync(dbPath);
  db.exec('PRAGMA busy_timeout=5000; PRAGMA journal_mode=WAL;');
  db.exec(`CREATE TABLE IF NOT EXISTS reservations (
    reference TEXT PRIMARY KEY, request_id TEXT UNIQUE NOT NULL, date TEXT NOT NULL, time TEXT NOT NULL,
    people INTEGER NOT NULL, table_id TEXT NOT NULL, name TEXT NOT NULL, phone TEXT NOT NULL, note TEXT NOT NULL,
    status TEXT NOT NULL CHECK(status IN ('confirmed','cancelled')), source TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  ); CREATE INDEX IF NOT EXISTS reservations_day ON reservations(date,status);`);
  const daily=db.prepare("SELECT table_id,time FROM reservations WHERE date=? AND status='confirmed'");
  function pick(rows,time,people){
    return tables.find(t=>t.size>=people&&!rows.some(b=>b.table_id===t.id&&R.overlaps(b.time,time)));
  }
  function availability(start,people){
    if(!R.validGroup(people))throw new BookingError(400,'Kies 1 tot en met 8 personen.');
    const n=clock();
    if(!R.parse(start)||start<n.date||start>R.add(n.date,R.DAYS))throw new BookingError(400,'Kies een datum binnen de komende 30 dagen.');
    const days=Array.from({length:7},(_,i)=>{
      const date=R.add(start,i), ds=R.dateStatus(date,n,config.closedDates);
      const rows=ds==='open'&&configured?daily.all(date):[];
      const slots=R.slots.map(time=>{
        const s=R.slotStatus(date,time,n,config.closedDates);
        return {time,status:s!=='open'?s:!configured?'request':pick(rows,time,people)?'available':'full'};
      });
      return {date,status:ds!=='open'?ds:slots.some(s=>s.status==='available')?'available':slots.some(s=>s.status==='request')?'request':slots.some(s=>s.status==='full')?'full':'past',slots};
    });
    return {configured,today:n.date,days};
  }
  function normalise(data, source){
    if(!data||typeof data!=='object')throw new BookingError(400,'Ongeldige aanvraag.');
    const name=typeof data.name==='string'?data.name.trim():'', phone=typeof data.phone==='string'?data.phone.trim():'', note=typeof data.note==='string'?data.note.trim():'';
    if(typeof data.requestId!=='string'||!(/^[a-f0-9-]{32,36}$/i.test(data.requestId)))throw new BookingError(400,'Ongeldige aanvraag. Vernieuw de pagina.');
    if(!name||name.length>100||note.length>400||phone.length>30||(!phone&&source==='online')||(phone&&(!/^[+\d\s().-]+$/.test(phone)||phone.replace(/\D/g,'').length<6)))throw new BookingError(400,'Controleer je naam, telefoonnummer en opmerking.');
    if(!R.validGroup(data.people)||!R.parse(data.date)||!R.slots.includes(data.time))throw new BookingError(400,'Controleer het aantal personen, datum en tijd.');
    return {requestId:data.requestId, name, phone,note,people:data.people,date:data.date,time:data.time};
  }
  function reserve(raw,source='online'){
    if(!configured)throw new BookingError(503,'Online reserveren is nog niet geactiveerd. Bel ons.');
    const p=normalise(raw,source);
    db.exec('BEGIN IMMEDIATE');
    try{
      const existing=db.prepare('SELECT * FROM reservations WHERE request_id=?').get(p.requestId);
      if(existing){
        if(existing.status!=='confirmed'||['date','time','people','name','phone','note'].some(k=>existing[k]!==p[k]))throw new BookingError(409,'Deze aanvraag is al verwerkt of gewijzigd. Bel ons om dit te controleren.');
        db.exec('COMMIT');return {reference:existing.reference};
      }
      if(R.slotStatus(p.date,p.time,clock(),config.closedDates)!=='open')throw new BookingError(409,'Dit moment is niet meer te reserveren. Kies een andere datum of tijd.');
      const table=pick(daily.all(p.date),p.time,p.people);
      if(!table)throw new BookingError(409,'Dit tijdstip is net volgeboekt voor jouw groep. Kies een andere tijd.');
      const ref='SF-'+randomBytes(8).toString('hex').toUpperCase();
      db.prepare(`INSERT INTO reservations(reference,request_id,date,time,people,table_id,name,phone,note,status,source)
        VALUES(?,?,?,?,?,?,?,?,?,'confirmed',?)`).run(ref,p.requestId,p.date,p.time,p.people,table.id,p.name,p.phone,p.note,source);
      db.exec('COMMIT');return {reference:ref};
    }catch(error){db.exec('ROLLBACK');throw error;}
  }
  function list(start){
    if(!R.parse(start))throw new BookingError(400,'Ongeldige datum.');
    return db.prepare('SELECT reference,date,time,people,table_id,name,phone,note,status,source FROM reservations WHERE date>=? AND date<=? ORDER BY date,time,table_id').all(start,R.add(start,30));
  }
  function cancel(reference){
    const changes=db.prepare("UPDATE reservations SET status='cancelled' WHERE reference=? AND status='confirmed'").run(reference).changes;
    if(!changes)throw new BookingError(404,'Reservering niet gevonden of al geannuleerd.');
  }
  return {configured,tables,availability,reserve,list,cancel,close:()=>db.close()};
}
module.exports={createBooking,BookingError};
