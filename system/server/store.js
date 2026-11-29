const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { DatabaseSync } = require('node:sqlite');
const db = new DatabaseSync(process.env.DB_FILE || path.join(__dirname, 'adc.sqlite'));
db.exec('PRAGMA journal_mode=WAL');
const tables = {
  clinics: 'id TEXT PRIMARY KEY,name TEXT,address TEXT,manager TEXT,phone TEXT,area REAL,active INTEGER',
  dentists: 'id TEXT PRIMARY KEY,name TEXT,phone TEXT,email TEXT,qualifications TEXT,clinicIds TEXT,active INTEGER',
  treatments: 'id TEXT PRIMARY KEY,name TEXT,unitPrice REAL,qualification TEXT,active INTEGER',
  patients: 'id TEXT PRIMARY KEY,name TEXT,birthDate TEXT,phone TEXT UNIQUE,email TEXT,address TEXT,emergencyName TEXT,emergencyPhone TEXT,allergies TEXT,createdAt TEXT',
  users: 'id TEXT PRIMARY KEY,username TEXT UNIQUE,displayName TEXT,role TEXT,clinicId TEXT,dentistId TEXT,passwordHash TEXT,active INTEGER',
  sessions: 'tokenHash TEXT PRIMARY KEY,userId TEXT,patientId TEXT,kind TEXT,expiresAt TEXT',
  schedules: 'id TEXT PRIMARY KEY,dentistId TEXT,clinicId TEXT,weekday INTEGER,startTime TEXT,endTime TEXT,active INTEGER',
  appointments: 'id TEXT PRIMARY KEY,patientId TEXT,clinicId TEXT,dentistId TEXT,date TEXT,time TEXT,requestedTreatments TEXT,note TEXT,status TEXT,attended INTEGER,source TEXT,createdAt TEXT,confirmedAt TEXT,cancelledAt TEXT,cancelType TEXT,cancelReason TEXT,previousId TEXT',
  visits: 'id TEXT PRIMARY KEY,appointmentId TEXT UNIQUE,patientId TEXT,clinicId TEXT,dentistId TEXT,visitDate TEXT,consent INTEGER,clinicalNote TEXT,lines TEXT,createdAt TEXT',
  invoices: 'id TEXT PRIMARY KEY,visitId TEXT UNIQUE,patientId TEXT,clinicId TEXT,total REAL,status TEXT,createdAt TEXT,paidAt TEXT',
  invoice_revisions: 'id TEXT PRIMARY KEY,invoiceId TEXT,version INTEGER,lines TEXT,total REAL,reason TEXT,createdAt TEXT,actorId TEXT',
  expenses: 'id TEXT PRIMARY KEY,quarter TEXT,clinicId TEXT,dentistId TEXT,kind TEXT,amount REAL,note TEXT,createdAt TEXT',
  audit: 'id TEXT PRIMARY KEY,actorId TEXT,action TEXT,entity TEXT,entityId TEXT,detail TEXT,createdAt TEXT'
};
for (const [name, schema] of Object.entries(tables)) db.exec('CREATE TABLE IF NOT EXISTS ' + name + '(' + schema + ')');
db.exec('CREATE INDEX IF NOT EXISTS idx_slot ON appointments(dentistId,date,time,status)');
const columns = Object.fromEntries(Object.entries(tables).map(([t,s]) => [t,s.split(',').map(x => x.split(' ')[0])]));
const arrays = {dentists:['qualifications','clinicIds'],patients:['allergies'],appointments:['requestedTreatments'],visits:['lines'],invoice_revisions:['lines']};
const flags = {clinics:['active'],dentists:['active'],treatments:['active'],users:['active'],schedules:['active'],appointments:['attended'],visits:['consent']};
function decode(t,r) { if (!r) return null; const x={...r}; for(const k of arrays[t]||[]) x[k]=JSON.parse(x[k]||'[]'); for(const k of flags[t]||[]) x[k]=!!x[k]; return x; }
function encode(t,k,v) { if((arrays[t]||[]).includes(k)) return JSON.stringify(v||[]); if((flags[t]||[]).includes(k)) return v?1:0; return v===undefined?null:v; }
function all(t,where='',params=[]) { return db.prepare('SELECT * FROM '+t+(where?' WHERE '+where:'')).all(...params).map(r=>decode(t,r)); }
function one(t,id) { return decode(t,db.prepare('SELECT * FROM '+t+' WHERE id=?').get(id)); }
function insert(t,x) { const k=columns[t].filter(y=>Object.hasOwn(x,y)); db.prepare('INSERT INTO '+t+'('+k.join(',')+') VALUES ('+k.map(()=>'?').join(',')+')').run(...k.map(y=>encode(t,y,x[y]))); return x.id?one(t,x.id):x; }
function update(t,id,x) { const k=columns[t].filter(y=>y!=='id'&&Object.hasOwn(x,y)); if(k.length) db.prepare('UPDATE '+t+' SET '+k.map(y=>y+'=?').join(',')+' WHERE id=?').run(...k.map(y=>encode(t,y,x[y])),id); return one(t,id); }
function uid(p) { return p+Date.now().toString(36).toUpperCase()+crypto.randomBytes(3).toString('hex').toUpperCase(); }
function hash(s,salt) { salt=salt||crypto.randomBytes(16).toString('hex'); return salt+':'+crypto.scryptSync(s,salt,64).toString('hex'); }
function verify(s,h) { if(!h) return false; return crypto.timingSafeEqual(Buffer.from(hash(s,h.split(':')[0])),Buffer.from(h)); }
function tx(fn) { db.exec('BEGIN IMMEDIATE'); try { const v=fn(); db.exec('COMMIT'); return v; } catch(e) { db.exec('ROLLBACK'); throw e; } }
function audit(actor,action,entity,id,detail) { insert('audit',{id:uid('L'),actorId:actor,action,entity,entityId:id,detail:JSON.stringify(detail||{}),createdAt:new Date().toISOString()}); }
function seed() { if(all('clinics').length) return; const old=JSON.parse(fs.readFileSync(path.join(__dirname,'data.json'),'utf8')); tx(()=>{
  old.clinics.forEach(x=>insert('clinics',{...x,active:true})); old.dentists.forEach(x=>insert('dentists',{...x,clinicIds:x.clinics})); old.treatments.forEach(x=>insert('treatments',{...x,active:true})); old.patients.forEach(x=>insert('patients',{...x,createdAt:new Date().toISOString()}));
  for(const d of old.dentists) for(let w=1;w<=6;w++) insert('schedules',{id:uid('S'),dentistId:d.id,clinicId:d.clinics[w%2],weekday:w,startTime:'09:00',endTime:'17:30',active:true});
  for(let i=0;i<3;i++) { let d=new Date(); d.setDate(d.getDate()+i+1); if(d.getDay()===0)d.setDate(d.getDate()+1); const date=d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0'),dentist=old.dentists[i]; insert('appointments',{id:uid('A'),patientId:old.patients[i%2].id,clinicId:dentist.clinics[d.getDay()%2],dentistId:dentist.id,date,time:['09:00','10:00','14:30'][i],requestedTreatments:['T01'],note:'',status:i===0?'pending':'confirmed',attended:false,source:'小程序',createdAt:new Date().toISOString(),confirmedAt:i===0?null:new Date().toISOString()}); }
  for(const [username,displayName,role,clinicId,dentistId] of [['admin','系统管理员','admin',null,null],['frontdesk','天河前台','receptionist','C01',null],['doctor','李明牙医','dentist','C01','D001'],['cashier','天河收银','cashier','C01',null],['finance','总部财务','finance',null,null],['manager','天河店长','manager','C01',null]]) insert('users',{id:uid('U'),username,displayName,role,clinicId,dentistId,passwordHash:hash('ADCdemo2026!'),active:true});
}); }
seed();
if (!all('users','username=?',['hqmanager']).length) {
  insert('users',{id:uid('U'),username:'hqmanager',displayName:'总部运营经理',role:'hq_manager',clinicId:null,dentistId:null,passwordHash:hash('ADCdemo2026!'),active:true});
}
module.exports={db,all,one,insert,update,uid,hash,verify,tx,audit};
