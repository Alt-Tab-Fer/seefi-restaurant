(() => {
  'use strict';
  const R=window.SeefiRules,$=id=>document.getElementById(id);
  const el=(tag,text,cls)=>{let a=document.createElement(tag);a.textContent=text;if(cls)a.className=cls;return a;};
  let configured=false,loadId=0,requestId=null,submitting=false;
  async function api(url,data){
    const res=await fetch(url,{cache:'no-store',...(data?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)}:{})});
    const result=await res.json();if(!res.ok)throw new Error(result.message||'Onbekende fout');return result;
  }
  async function load(){
    $('list-feedback').textContent='Bezig met laden…';
    try{
      const data=await api('/api/admin/reservations?start='+encodeURIComponent($('view-date').value));configured=data.configured;
      $('admin-status').textContent=configured?'Online reserveren actief · '+data.tables.length+' tafels geconfigureerd':'Online reserveren staat uit. Vul de tafelcapaciteit en het beheerwachtwoord in.';
      const list=$('bookings');list.replaceChildren();$('list-feedback').textContent=data.items.length+' reservering(en)';
      for(const b of data.items){
        const card=el('article','','admin-booking');card.dataset.status=b.status;
        card.append(el('h3',R.dayLabel(b.date)+' · '+b.time),el('p',b.people+' personen · Tafel '+b.table_id+' · '+b.name),el('p',b.phone||'Geen telefoonnummer','admin-caption'),el('p',b.note||'Geen opmerking','admin-caption'),el('p',b.reference+' · '+(b.source==='phone'?'Telefonisch':'Online')+' · '+(b.status==='confirmed'?'Bevestigd':'Geannuleerd'),'admin-caption'));
        if(b.status==='confirmed'){
          const actions=el('div','','admin-actions'),cancel=el('button','Annuleer reservering','knop knop--lijn');cancel.type='button';
          cancel.addEventListener('click',async()=>{if(!confirm('Reservering '+b.reference+' annuleren?'))return;cancel.disabled=true;try{await api('/api/admin/cancel',{reference:b.reference});await Promise.all([load(),slots()]);}catch(e){$('list-feedback').textContent=e.message;cancel.disabled=false;}});
          actions.append(cancel);card.append(actions);
        }list.append(card);
      }
    }catch(e){$('list-feedback').textContent=e.message;}
  }
  async function slots(){
    const id=++loadId, select=$('time'),old=select.value;
    select.replaceChildren(el('option','Kies een tijd'));select.firstChild.value='';$('add').disabled=true;
    const date=$('date').value,people=Number($('people').value);
    if(!R.parse(date)||!R.validGroup(people))return;
    if(R.dateStatus(date)!=='open'){$('manual-feedback').textContent='Kies een open datum binnen 30 dagen.';return;}
    try{
      const data=await api('/api/availability?start='+date+'&people='+people);if(id!==loadId)return;
      if(!configured||!data.configured){$('manual-feedback').textContent='Tafelcapaciteit is nog niet ingesteld.';return;}
      const day=data.days[0];for(const s of day.slots){const o=el('option',s.time+(s.status==='full'?' — volgeboekt':s.status==='available'?'':' — niet mogelijk'));o.value=s.time;o.disabled=s.status!=='available';select.append(o);}
      if(Array.from(select.options).some(o=>o.value===old&&!o.disabled))select.value=old;
      $('manual-feedback').textContent=day.status==='available'?'':'Geen passende tafel op deze datum.';$('add').disabled=day.status!=='available'||submitting;
    }catch(e){if(id===loadId)$('manual-feedback').textContent=e.message;}
  }
  const today=R.now().date;$('view-date').value=today;$('date').min=today;$('date').max=R.add(today,R.DAYS);$('date').value=today;
  $('view-date').addEventListener('change',load);$('refresh').addEventListener('click',()=>Promise.all([load(),slots()]));
  ['date','people','time','name','phone','note'].forEach(id=>$(id).addEventListener('change',()=> {requestId=null;if(['date','people'].includes(id))slots();}));
  $('manual').addEventListener('submit',async e=>{
    e.preventDefault();if(!configured||submitting)return;
    const payload={date:$('date').value,people:Number($('people').value),time:$('time').value,name:$('name').value,phone:$('phone').value,note:$('note').value,requestId:requestId||(requestId=crypto.randomUUID?.()||Array.from(crypto.getRandomValues(new Uint8Array(16)),b=>b.toString(16).padStart(2,'0')).join(''))};
    submitting=true;$('add').disabled=true;
    try{const b=await api('/api/admin/reservations',payload);requestId=null;$('name').value='';$('phone').value='';$('note').value='';await Promise.all([load(),slots()]);$('manual-feedback').textContent='Toegevoegd: '+b.reference;}
    catch(e){await slots();$('manual-feedback').textContent=e.message;}
    finally{submitting=false;$('add').disabled=!configured||!Array.from($('time').options).some(o=>o.value&&!o.disabled);}
  });
  (async()=>{await load();await slots();})();
})();
