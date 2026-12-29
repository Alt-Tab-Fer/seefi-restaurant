'use strict';
/* Node 24+, geen npm-pakketten nodig. Database en beheer nooit publiek serveren. */
const http=require('node:http');
const fs=require('node:fs');
const path=require('node:path');
const crypto=require('node:crypto');
const os=require('node:os');
const {createBooking,BookingError}=require('./booking');
const R=require('../js/reservation-rules');
const root=path.resolve(__dirname,'..');
const config=JSON.parse(fs.readFileSync(process.env.SEEFI_CONFIG||path.join(__dirname,'config.json'),'utf8'));
// Sluitingsdagen komen uit js/reservation-rules.js (één plek), tenzij config.json er zelf een lijst heeft.
if(!Array.isArray(config.closedDates))config.closedDates=R.CLOSED_DATES;
const password=process.env.SEEFI_ADMIN_PASSWORD||'';
const adminEnabled=password.length>=12;
const dbFile=process.env.SEEFI_DB_PATH||path.join(os.homedir(),'.seefi-restaurant','reservations.sqlite');
fs.mkdirSync(path.dirname(dbFile),{recursive:true,mode:0o700});
const booking=createBooking(dbFile,config);
const live=booking.configured&&adminEnabled;
const MIME={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.jpg':'image/jpeg','.jpeg':'image/jpeg','.webp':'image/webp','.png':'image/png','.svg':'image/svg+xml','.txt':'text/plain; charset=utf-8','.xml':'application/xml'};
const publicPages=new Set(['/index.html','/reserveren.html','/verhaal.html','/gerechten.html','/tijden.html','/robots.txt','/sitemap.xml']);
const allowedStatic=/^\/(css|js|fotos)\/[a-zA-Z0-9_.-]+$/;
const rate=new Map();
function respond(res,status,data){
  res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});
  res.end(JSON.stringify(data));
}
function checkAdmin(req,res){
  if(!adminEnabled){respond(res,503,{message:'Beheer is nog niet ingesteld.'});return false;}
  const wanted=Buffer.from('Basic '+Buffer.from('seefi:'+password).toString('base64'));
  const got=Buffer.from(req.headers.authorization||'');
  if(wanted.length===got.length&&crypto.timingSafeEqual(wanted,got))return true;
  res.writeHead(401,{'WWW-Authenticate':'Basic realm="Seefi beheer", charset="UTF-8"','Cache-Control':'no-store','Content-Type':'text/plain; charset=utf-8'});
  res.end('Log in met gebruiker seefi en jouw beheerwachtwoord.');return false;
}
function sameOrigin(req){
  if(req.headers['sec-fetch-site']==='cross-site')return false;
  if(!req.headers.origin)return true;
  try{return new URL(req.headers.origin).host===req.headers.host;}catch{return false;}
}
async function body(req){
  if(!/^application\/json(?:;|$)/i.test(req.headers['content-type']||''))throw new BookingError(415,'JSON vereist.');
  if(!sameOrigin(req))throw new BookingError(403,'Ongeldige herkomst.');
  if(Number(req.headers['content-length']||0)>8192)throw new BookingError(413,'Aanvraag te groot.');
  const chunks=[];let total=0;
  for await(const chunk of req){total+=chunk.length;if(total>8192)throw new BookingError(413,'Aanvraag te groot.');chunks.push(chunk);}
  try{return JSON.parse(Buffer.concat(chunks).toString('utf8'));}catch{throw new BookingError(400,'Ongeldige aanvraag.');}
}
function serve(res,file,method,privateFile=false){
  if(!fs.existsSync(file)||!fs.statSync(file).isFile()){respond(res,404,{message:'Niet gevonden.'});return;}
  res.writeHead(200,{'Content-Type':MIME[path.extname(file)]||'application/octet-stream','Cache-Control':privateFile?'no-store':'no-cache','X-Content-Type-Options':'nosniff','Referrer-Policy':'same-origin','X-Frame-Options':'DENY'});
  if(method==='HEAD'){res.end();return;}fs.createReadStream(file).pipe(res);
}
function assertLive(){if(!live)throw new BookingError(503,'Online reserveren is nog niet geactiveerd. Bel ons.');}
const server=http.createServer(async(req,res)=>{
  try{
    const url=new URL(req.url,'http://localhost'), p=url.pathname, method=req.method;
    if(p.startsWith('/api/admin/')||p==='/beheer'||p==='/beheer.js'){
      if(!checkAdmin(req,res))return;
      if(p==='/beheer'&&method==='GET')return serve(res,path.join(__dirname,'beheer.html'),method,true);
      if(p==='/beheer.js'&&method==='GET')return serve(res,path.join(__dirname,'beheer.js'),method,true);
      if(p==='/api/admin/reservations'&&method==='GET')return respond(res,200,{configured:live,tables:booking.tables,items:booking.list(url.searchParams.get('start')||R.now().date)});
      if(p==='/api/admin/reservations'&&method==='POST'){assertLive();return respond(res,201,booking.reserve(await body(req),'phone'));}
      if(p==='/api/admin/cancel'&&method==='POST'){const d=await body(req);booking.cancel(String(d.reference||''));return respond(res,200,{ok:true});}
      return respond(res,404,{message:'Niet gevonden.'});
    }
    if(p==='/api/availability'&&method==='GET'){
      const d=booking.availability(url.searchParams.get('start'),Number(url.searchParams.get('people')));
      if(!live){d.configured=false;for(const day of d.days){if(['available','full'].includes(day.status))day.status='request';for(const s of day.slots)if(['available','full'].includes(s.status))s.status='request';}}
      return respond(res,200,d);
    }
    if(p==='/api/reservations'&&method==='POST'){
      assertLive();
      const ip=req.socket.remoteAddress, now=Date.now(), old=rate.get(ip)||{count:0,until:now+60000};
      if(old.until<now){old.count=0;old.until=now+60000;}
      if(++old.count>15)throw new BookingError(429,'Te veel aanvragen. Probeer over een minuut opnieuw.');
      rate.set(ip,old);if(rate.size>1000)for(const [k,v] of rate)if(v.until<now)rate.delete(k);
      return respond(res,201,booking.reserve(await body(req)));
    }
    const asset=p==='/'?'/index.html':p;
    if(['GET','HEAD'].includes(method)&&(publicPages.has(asset)||allowedStatic.test(asset))&&!asset.includes('..'))return serve(res,path.join(root,asset),method);
    respond(res,404,{message:'Niet gevonden.'});
  }catch(e){if(!res.headersSent)respond(res,e instanceof BookingError?e.status:500,{message:e instanceof BookingError?e.message:'Er ging iets mis. Probeer opnieuw of bel ons.'});if(!(e instanceof BookingError))console.error('Serverfout:',e.code||e.name);}
});
const port=Number(process.env.PORT||5501),host=process.env.HOST||'127.0.0.1';
server.listen(port,host,()=>console.log('Seefi: http://'+host+':'+port+' | live boeken: '+(live?'ACTIEF':'UIT (tafelcapaciteit en beheerwachtwoord instellen)')));
