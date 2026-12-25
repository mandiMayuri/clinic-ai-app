const express = require('express');
const { DatabaseSync } = require('node:sqlite');
const app = express();
app.use(express.json());
app.use(express.static('public'));
const db = new DatabaseSync('clinic.db');
db.exec(`
CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY AUTOINCREMENT,name TEXT,email TEXT UNIQUE,password TEXT);
CREATE TABLE IF NOT EXISTS doctors(id INTEGER PRIMARY KEY AUTOINCREMENT,name TEXT,speciality TEXT,fee INTEGER);
CREATE TABLE IF NOT EXISTS appointments(id INTEGER PRIMARY KEY AUTOINCREMENT,user_id INTEGER,doctor_id INTEGER,date TEXT,time TEXT,notes TEXT,summary TEXT,status TEXT DEFAULT 'booked');
CREATE UNIQUE INDEX IF NOT EXISTS one_booking ON appointments(doctor_id,date,time) WHERE status='booked';
CREATE TABLE IF NOT EXISTS staff_questions(id INTEGER PRIMARY KEY AUTOINCREMENT,user_id INTEGER,question TEXT,status TEXT DEFAULT 'pending');
`);
const count = db.prepare('SELECT COUNT(*) c FROM doctors').get().c;
if(count===0){
 const ins=db.prepare('INSERT INTO doctors(name,speciality,fee) VALUES(?,?,?)');
 ins.run('Dr. Ananya Rao','General Physician',500);
 ins.run('Dr. Vikram Reddy','Dermatologist',700);
 ins.run('Dr. Sara Khan','Pediatrician',600);
}
app.post('/api/signup',(req,res)=>{
 try{const {name,email,password}=req.body;
 const r=db.prepare('INSERT INTO users(name,email,password) VALUES(?,?,?)').run(name,email,password);
 res.json({id:Number(r.lastInsertRowid),name});}
 catch(e){res.status(400).json({error:'Email already registered'});}
});
app.post('/api/login',(req,res)=>{
 const {email,password}=req.body;
 const u=db.prepare('SELECT id,name FROM users WHERE email=? AND password=?').get(email,password);
 if(!u)return res.status(401).json({error:'Wrong email or password'});
 res.json(u);
});
app.get('/api/doctors',(req,res)=>{res.json(db.prepare('SELECT * FROM doctors').all());});
app.get('/api/slots',(req,res)=>{
 const {doctorId,date}=req.query;
 const times=['10:00','10:30','11:00','11:30','12:00','14:00','14:30','15:00'];
 const booked=db.prepare("SELECT time FROM appointments WHERE doctor_id=? AND date=? AND status='booked'").all(doctorId,date).map(r=>r.time);
 res.json(times.map(t=>({time:t,available:!booked.includes(t)})));
});
app.post('/api/book',(req,res)=>{
 try{const {userId,doctorId,date,time,notes}=req.body;
 const summary='Patient note: '+(notes||'No symptoms given');
 const r=db.prepare('INSERT INTO appointments(user_id,doctor_id,date,time,notes,summary) VALUES(?,?,?,?,?,?)').run(userId,doctorId,date,time,notes||'',summary);
 res.json({id:Number(r.lastInsertRowid),message:'Appointment booked'});}
 catch(e){res.status(409).json({error:'Slot already booked. Choose another time.'});}
});
app.get('/api/my-appointments',(req,res)=>{
 res.json(db.prepare(`SELECT a.*,d.name doctor,d.speciality FROM appointments a JOIN doctors d ON d.id=a.doctor_id WHERE a.user_id=? ORDER BY a.date,a.time`).all(req.query.userId));
});
app.post('/api/cancel',(req,res)=>{
 db.prepare("UPDATE appointments SET status='cancelled' WHERE id=? AND user_id=?").run(req.body.id,req.body.userId);
 res.json({message:'Cancelled. Slot is free now.'});
});
app.post('/api/assistant',(req,res)=>{
 try{const q=(req.body.question||'').toLowerCase();let answer=null;
 if(q.includes('timing')||q.includes('open'))answer='Clinic is open Mon-Sat, 10 AM to 4 PM.';
 else if(q.includes('fee')||q.includes('price')||q.includes('cost'))answer='General Physician Rs.500, Dermatologist Rs.700, Pediatrician Rs.600.';
 else if(q.includes('cancel'))answer='Go to My Appointments and click Cancel. Slot becomes free immediately.';
 else if(q.includes('reschedule'))answer='Cancel old appointment, then book a new slot.';
 else if(q.includes('fever')||q.includes('pain')||q.includes('cold'))answer='Please book General Physician. If severe, visit emergency immediately.';
 if(answer)return res.json({answer,passedToStaff:false});
 db.prepare('INSERT INTO staff_questions(user_id,question) VALUES(?,?)').run(req.body.userId||null,req.body.question);
 res.json({answer:'I am not sure about this. I passed your question to clinic staff.',passedToStaff:true});}
 catch(e){res.json({answer:'Assistant is unavailable now, but booking still works.',passedToStaff:false});}
});
app.get('/api/staff/questions',(req,res)=>{res.json(db.prepare('SELECT * FROM staff_questions ORDER BY id DESC').all());});
const PORT=process.env.PORT||3000;
app.listen(PORT,()=>console.log('Server running on port '+PORT));