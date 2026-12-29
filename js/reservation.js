/* Reserveringspagina. Geen verzonnen beschikbaarheid: zonder API alleen aanvraag per mail. */
(() => {
  'use strict';
  const form=document.querySelector('#reserveer-formulier');
  if (!form) return;
  const R=window.SeefiRules;
  const $=id=>document.getElementById(id);
  const el=(tag, text, cls)=>{const a=document.createElement(tag); if(text)a.textContent=text;if(cls)a.className=cls;return a;};
  const phoneLink=()=>{const a=el('a','Bel ons op +31 6 24 87 28 56');a.href='tel:+31624872856';return a;};
  const base=new URL('api/',location.href);
  const people=$('personen'), groups=$('groep-hulp'), controls=$('reserveer-keuze'), prev=$('vorige-week'), next=$('volgende-week'), dateBox=$('datum-keuze'), timeBox=$('tijd-keuze'), message=$('beschikbaarheid'), retry=$('herlaad-beschikbaarheid'), details=$('reserveer-gegevens'), submit=$('reserveer-verstuur'), errorBox=$('reserveer-fout'), done=$('formulier-klaar');
  // Begin bij de eerste week met een open dag, ook tijdens een langere sluiting.
  const firstWeek=()=>{for(let i=0;i<=R.DAYS;i++)if(R.dateStatus(R.add(today,i),R.now(),R.CLOSED_DATES)==='open')return Math.floor(i/7);return 0;};
  let today=R.now().date, week=0, selectedDate='', selectedTime='', result=[], mode='loading', liveSeen=false, loadId=0, inFlight=false, requestId=null, uncertain=false;
  // Knoppen 1 t/m 8 en 9+ in plaats van een keuzelijst. De keuzelijst blijft erachter de waarde bewaren.
  const chips=el('div',null,'personen-knoppen');chips.setAttribute('role','group');chips.setAttribute('aria-label','Aantal personen');
  for(const o of people.options){
    const b=el('button',o.value==='large'?'9+':o.value);b.type='button';b.dataset.value=o.value;b.setAttribute('aria-label',o.textContent);
    b.addEventListener('click',()=>{if(people.value===o.value)return;people.value=o.value;people.dispatchEvent(new Event('change'));});
    chips.append(b);
  }
  people.hidden=true;people.after(chips);
  const renderChips=()=>chips.querySelectorAll('button').forEach(b=>{b.setAttribute('aria-pressed',String(b.dataset.value===people.value));b.disabled=inFlight||uncertain;});
  const count=()=>Number(people.value);
  const getStart=()=>R.add(today,week*7);
  function setMessage(s, bad=false){message.textContent=s;message.dataset.error=String(bad);}
  function setError(s){errorBox.textContent=s;errorBox.hidden=!s;}
  function focusDetails(){ $('naam').focus({preventScroll:true}); details.scrollIntoView({block:'nearest',behavior:'smooth'}); }
  function localDays(){
    const n=R.now();
    return Array.from({length:7},(_,i)=>{const date=R.add(getStart(),i);const status=R.dateStatus(date,n,R.CLOSED_DATES);
      const slots=R.slots.map(time=>({time,status:R.slotStatus(date,time,n,R.CLOSED_DATES)==='open'?'request':R.slotStatus(date,time,n,R.CLOSED_DATES)}));
      return {date,status:status==='open'?(slots.some(x=>x.status==='request')?'request':'past'):status,slots};
    });
  }
  async function jsonFetch(url, options={}){
    const res=await fetch(url,{cache:'no-store',...options,headers:{Accept:'application/json',...options.headers}});
    if(!(res.headers.get('content-type')||'').includes('application/json')){const err=new Error('Geen reserverings-API');err.absent=res.status===404||res.status===200;throw err;}
    const data=await res.json();
    if(!res.ok){const err=new Error(data.message||'Er is iets misgegaan.');err.status=res.status;throw err;}
    return data;
  }
  function renderWeek(){
    $('week-label').textContent=R.dayLabel(getStart(),{day:'numeric',month:'short'})+' – '+R.dayLabel(R.add(getStart(),6),{day:'numeric',month:'short',year:'numeric'});
    prev.disabled=week===0||inFlight||uncertain;next.disabled=week===Math.floor(R.DAYS/7)||inFlight||uncertain;
    dateBox.replaceChildren();
    for(let i=0;i<7;i++){
      const date=R.add(getStart(),i), day=result.find(x=>x.date===date);
      const status=day?.status||R.dateStatus(date,R.now(),R.CLOSED_DATES);
      const labels={open:'Laden',available:'Vrij',request:'Open',full:'Vol',closed:'Dicht',past:'Voorbij',far:'Buiten periode',unknown:'Onbekend'};
      const b=el('button',null,'reserveer-dag');b.type='button';
      b.append(el('span',R.dayLabel(date,{weekday:'short'}).replace('.','')),el('strong',String(R.parse(date).getUTCDate())));
      // Alleen tonen als er iets te melden is; een vrije dag spreekt voor zich.
      if(!['available','request','open'].includes(status)){const statusText=el('span',labels[status]||'—');statusText.dataset.status=status;b.append(statusText);}
      b.setAttribute('aria-label',R.dayLabel(date)+', '+(labels[status]||'Niet beschikbaar'));b.setAttribute('aria-pressed',String(selectedDate===date));
      b.disabled=inFlight||uncertain||!['available','request'].includes(status);b.dataset.date=date;
      b.addEventListener('click',()=>{selectedDate=date;selectedTime='';requestId=null;uncertain=false;setError('');render();dateBox.querySelector('[data-date="'+date+'"]')?.focus();});dateBox.append(b);
    }
  }
  function renderTimes(){
    timeBox.replaceChildren();$('gekozen-datum').textContent=selectedDate?R.dayLabel(selectedDate):'Selecteer eerst een open dag.';
    const day=result.find(x=>x.date===selectedDate);
    if(!day)return;
    for(const slot of day.slots){
      const label={available:'Beschikbaar',request:'Aan te vragen',full:'Volgeboekt',past:'Verstreken',closed:'Gesloten',far:'Niet mogelijk',invalid:'Niet mogelijk',unknown:'Onbekend'}[slot.status]||'Niet mogelijk';
      const b=el('button',null,'reserveer-slot');b.type='button'; b.append(el('strong',slot.time));if(!['available','request'].includes(slot.status)){const s=el('span',label);s.dataset.status=slot.status;b.append(s);}
      b.setAttribute('aria-label',slot.time+', '+label);b.setAttribute('aria-pressed',String(slot.time===selectedTime));b.disabled=inFlight||uncertain||!['available','request'].includes(slot.status);
      b.addEventListener('click',()=>{selectedTime=slot.time;requestId=null;uncertain=false;setError('');render();focusDetails();});timeBox.append(b);
    }
  }
  function render(){
    renderChips();renderWeek();renderTimes();
    const has=!!selectedDate&&!!selectedTime;
    details.hidden=!has;submit.disabled=!has||inFlight||!['live','static'].includes(mode);
    if(has){
      $('reserveer-overzicht').textContent=count()+(count()===1?' persoon':' personen')+' · '+R.dayLabel(selectedDate,{day:'numeric',month:'long'})+' · '+selectedTime+' uur';
      submit.textContent=inFlight?'Even geduld…':uncertain?'Controleer mijn reservering':mode==='live'?'Bevestig reservering':'Mail mijn aanvraag';
      $('reserveer-voorwaarden').textContent=mode==='live'?'Je tafel wordt direct geboekt. Je krijgt hier een reserveringsnummer.':'Je mailprogramma opent met een kant-en-klaar bericht. Druk daar op verzenden. Je tafel staat vast zodra wij je aanvraag bevestigen.';
    }
    people.disabled=inFlight||uncertain;
    ['naam','telefoon','opmerking'].forEach(id=>$(id).disabled=inFlight||uncertain);
    $('telefoon').required=true;retry.hidden=mode!=='error';
  }
  async function refresh(){
    const id=++loadId;
    if(people.value==='large'){renderChips();groups.hidden=false;controls.hidden=true;return;}
    groups.hidden=true;controls.hidden=false; result=[];mode='loading';setError('');setMessage('Beschikbaarheid wordt gecontroleerd…');render();
    const start=getStart();
    // Geen eigen server (zoals op GitHub Pages): meteen de e-mailaanvraag, zonder te wachten.
    if(!R.LIVE_SERVER){
      mode='static';result=localDays();setMessage('Je hebt daarna twee uur de tijd om te eten.');
      const ok=d=>d.status==='request';
      if(!result.some(d=>d.date===selectedDate&&ok(d))){selectedDate=result.find(ok)?.date||'';selectedTime='';}
      if(!selectedDate)setMessage('Geen open dagen in deze week. Kies een andere week of bel ons.',true);
      render();return;
    }
    try{
      const data=await jsonFetch(new URL('availability?start='+encodeURIComponent(start)+'&people='+count(),base),{signal:AbortSignal.timeout(6000)});
      if(id!==loadId)return;
      liveSeen=true;
      if(data.today!==today){today=data.today;week=firstWeek();selectedDate='';selectedTime='';return refresh();}
      if(!data.configured){mode='static';result=data.days;setMessage('Live beschikbaarheid is nog niet ingesteld. Je kunt een reserveringsaanvraag mailen; wij bevestigen of er plek is.');}
      else {mode='live';result=data.days;setMessage('Beschikbaarheid voor '+count()+(count()===1?' persoon.':' personen.')+' Je tafel wordt bij bevestiging opnieuw gecontroleerd.');}
    }catch(e){
      if(id!==loadId)return;
      // Nog nooit een werkende server gezien (of geen verbinding/te traag)? Dan blokkeren we niet,
      // maar val je terug op een e-mailaanvraag. Alleen na een eerder werkende server tonen we een fout.
      if(!liveSeen){
        mode='static';result=localDays();setMessage('Live beschikbaarheid is niet gekoppeld. De getoonde tijden zijn alleen mogelijke aanvraagtijden; bel of mail voor bevestiging.');
      }else{mode='error';result=[];setMessage('Beschikbaarheid kan nu niet worden opgehaald. Probeer opnieuw of bel +31 6 24 87 28 56.',true);}
    }
    const available=d=>['available','request'].includes(d.status);
    if(!result.some(d=>d.date===selectedDate&&available(d))){selectedDate=result.find(available)?.date||'';selectedTime='';}
    const day=result.find(d=>d.date===selectedDate);
    if(!day?.slots.some(s=>s.time===selectedTime&&['available','request'].includes(s.status)))selectedTime='';
    if(!selectedDate&&['live','static'].includes(mode))setMessage('Geen passende momenten in deze week. Kies een andere week of bel ons.',true);
    render();
  }
  function changeWeek(n){week+=n;selectedDate='';selectedTime='';requestId=null;uncertain=false;refresh();}
  prev.addEventListener('click',()=>changeWeek(-1));next.addEventListener('click',()=>changeWeek(1));
  people.addEventListener('change',()=>{selectedTime='';requestId=null;uncertain=false;refresh();});
  retry.addEventListener('click',refresh);
  ['naam','telefoon','opmerking'].forEach(id=>$(id).addEventListener('input',()=>{if(!uncertain)requestId=null;}));
  function showDone(title, body){
    done.replaceChildren(el('h3',title,'formulier__klaar-titel'),el('p',body));
    done.hidden=false;done.focus();
  }
  function emailRequest(payload){
    const date=R.dayLabel(payload.date),subject='Reserveringsaanvraag: '+payload.people+' personen op '+date+' om '+payload.time;
    const body=['Hallo Seefi Restaurant,','','Ik wil graag een tafel reserveren.','Naam: '+payload.name,'Datum: '+date,'Tijd: '+payload.time,'Aantal personen: '+payload.people,'Telefoon: '+(payload.phone||'-'),'Opmerking: '+(payload.note||'-')].join('\r\n');
    const href='mailto:seefi_restaurant@hotmail.nl?subject='+encodeURIComponent(subject)+'&body='+encodeURIComponent(body);
    showDone('Nog één stap: verzend de mail','Je bericht staat klaar in je mailprogramma. Je tafel is nog niet gereserveerd: dat is hij zodra wij je aanvraag bevestigen. Opende er niets? Kopieer het bericht hieronder of bel ons.');
    const area=el('textarea',null,'formulier__kopie');area.readOnly=true;area.rows=9;area.value='Aan: seefi_restaurant@hotmail.nl\nOnderwerp: '+subject+'\n\n'+body;area.setAttribute('aria-label','Je reserveringsaanvraag');
    const actions=el('div',null,'knoppen'), copy=el('button','Kopieer bericht','knop knop--lijn'), mail=el('a','Open e-mail opnieuw','knop knop--lijn');copy.type='button';mail.href=href;
    copy.addEventListener('click',async()=>{try{await navigator.clipboard.writeText(area.value);copy.textContent='Gekopieerd';}catch{area.select();copy.textContent='Tekst geselecteerd';}});
    actions.append(copy,mail);done.append(area,actions);if(typeof meetConversie==='function')meetConversie('reservation_request_prepared');
    location.href=href;
  }
  form.addEventListener('submit',async e=>{
    e.preventDefault();if(inFlight)return;setError('');
    if(!form.reportValidity())return;
    if(!uncertain&&(!R.validGroup(count())||R.slotStatus(selectedDate,selectedTime,R.now(),R.CLOSED_DATES)!=='open')){setError('Dit moment is niet meer mogelijk. Kies een ander moment.');refresh();return;}
    const payload={date:selectedDate,time:selectedTime,people:count(),name:$('naam').value.trim(),phone:$('telefoon').value.trim(),note:$('opmerking').value.trim()};
    if(!payload.name){setError('Vul je naam in.');$('naam').focus();return;}
    if(!/^[+\d\s().-]{6,30}$/.test(payload.phone)||payload.phone.replace(/\D/g,'').length<6){setError('Vul een geldig telefoonnummer in, zodat we je kunnen bereiken.');$('telefoon').focus();return;}
    if(mode==='static'){emailRequest(payload);return;}
    if(mode!=='live')return;
    if(!requestId)requestId=crypto.randomUUID?.()||Array.from(crypto.getRandomValues(new Uint8Array(16)),b=>b.toString(16).padStart(2,'0')).join('');
    payload.requestId=requestId;inFlight=true;render();
    try{
      const data=await jsonFetch(new URL('reservations',base),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload),signal:AbortSignal.timeout(10000)});
      showDone('Je tafel is gereserveerd!',payload.people+(payload.people===1?' persoon':' personen')+' · '+R.dayLabel(payload.date)+' om '+payload.time+'. Je reserveringsnummer: '+data.reference+'.');
      done.append(el('p','Bewaar dit nummer. Voor wijzigingen of annuleringen: '),phoneLink());form.hidden=true;
      if(typeof meetConversie==='function')meetConversie('reservation_confirmed');
    }catch(e){
      if(e.status===409){requestId=null;uncertain=false;selectedTime='';await refresh();setMessage(e.message,true);}
      else if(e.status&&e.status<500){setError(e.message);requestId=null;uncertain=false;}
      else {uncertain=true;setError('We konden de bevestiging niet ophalen. Klik nogmaals met dezelfde gegevens om de bestaande aanvraag te controleren, of bel ons.');}
    }finally{inFlight=false;render();}
  });
  form.hidden=false; week=firstWeek();
  // Komt de gast via de agenda op de welkomstpagina? Kies dan alvast die datum.
  const wens=new URLSearchParams(location.search).get('datum');
  if(wens&&R.dateStatus(wens,R.now(),R.CLOSED_DATES)==='open'){week=Math.floor((R.parse(wens)-R.parse(today))/864e5/7);selectedDate=wens;}
  refresh();
})();
