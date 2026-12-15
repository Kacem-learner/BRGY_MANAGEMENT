import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import {pool} from './db.js';
import {requireAuth,allowRoles} from './auth.js';
import {migrate} from './migrate.js';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
dotenv.config();
const app=express();app.use(cors());app.use(express.json({limit:'1mb'}));
// Private complaint evidence storage
const uploadDir = path.resolve(process.cwd(), 'uploads');

fs.mkdirSync(uploadDir, { recursive: true });

const allowedTypes = {
    'image/jpeg': '.jpg',
    'image/png': '.png',
    'image/webp': '.webp',
    'application/pdf': '.pdf'
};

const storage = multer.diskStorage({
    destination: (req, file, cb) => {
        cb(null, uploadDir);
    },

    filename: (req, file, cb) => {
        const extension = allowedTypes[file.mimetype];

        cb(null, crypto.randomUUID() + extension);
    }
});

const evidenceUpload = multer({
    storage,

    limits: {
        fileSize: 5 * 1024 * 1024,
        files: 5
    },

    fileFilter: (req, file, cb) => {
        if (!allowedTypes[file.mimetype]) {
            return cb(new Error(
                'Only JPG, PNG, WEBP and PDF files are allowed.'
            ));
        }

        cb(null, true);
    }
});
const route=fn=>(req,res,next)=>Promise.resolve(fn(req,res,next)).catch(next);
const JWT_SECRET=process.env.JWT_SECRET||'change-this-secret-before-deployment';
const sessionFor=user=>({
 token:jwt.sign({id:user.id,username:user.username,name:user.full_name,role:user.role},JWT_SECRET,{expiresIn:'8h'}),
 user:{id:user.id,username:user.username,name:user.full_name,role:user.role,must_change_password:!!user.must_change_password}
});
// ---- Resident account generation -------------------------------------------
const PW_CHARS='ABCDEFGHJKMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789'; // no look-alike characters
const tempPassword=()=>Array.from({length:10},()=>PW_CHARS[crypto.randomInt(PW_CHARS.length)]).join('');
async function createResidentAccount(conn,resident){
 const words=resident.name.normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
 const base=((words.length>1?words[0]+'.'+words[words.length-1]:words[0])||'resident').slice(0,40);
 let username=base+resident.id;
 for(let n=1;;n++){
  const [ex]=await conn.execute('SELECT 1 FROM users WHERE username=?',[username]);
  if(!ex.length)break;
  username=base+resident.id+'-'+n;
 }
 const password=tempPassword();
 await conn.execute("INSERT INTO users(username,password_hash,full_name,role,resident_id,must_change_password) VALUES(?,?,?,'resident',?,1)",[username,await bcrypt.hash(password,12),resident.name,resident.id]);
 return {username,password};
}
const CERT_TYPES=['Barangay Clearance','Certificate of Residency','Certificate of Indigency','Certificate of Good Moral Character'];
const dateExpr='DATE_FORMAT(date,"%Y-%m-%d") AS date';
app.get('/api/health',route(async(_q,s)=>{await pool.query('SELECT 1');s.json({status:'ok',database:'connected'})}));
app.post('/api/auth/login',route(async(req,res)=>{
 const {username,password}=req.body;
 const [rows]=await pool.execute('SELECT id,username,password_hash,full_name,role,active,must_change_password,resident_id FROM users WHERE username=?',[String(username||'')]);
 const user=rows[0];
 if(!user||!user.active||!(await bcrypt.compare(String(password||''),user.password_hash)))return res.status(401).json({error:'Invalid username or password.'});
 res.json(sessionFor(user));
}));
app.use('/api',requireAuth);

// Resident sessions are re-checked against the database on every request so a
// disabled/deleted account stops working immediately, and a temporary password
// must be changed before anything else is reachable.
app.use('/api',route(async(req,res,next)=>{
 if(req.user.role!=='resident')return next();
 const [rows]=await pool.execute("SELECT active,must_change_password,resident_id FROM users WHERE id=? AND role='resident'",[req.user.id]);
 const u=rows[0];
 if(!u||!u.active)return res.status(401).json({error:'Your account is no longer active.'});
 req.user.resident_id=u.resident_id;
 if(u.must_change_password&&!(req.method==='POST'&&req.path==='/auth/change-password'))
  return res.status(403).json({error:'Please change your temporary password first.',code:'PASSWORD_CHANGE_REQUIRED'});
 next();
}));

app.post('/api/auth/change-password',route(async(req,res)=>{
 const {current_password,new_password}=req.body;
 if(typeof current_password!=='string'||typeof new_password!=='string')return res.status(400).json({error:'Enter your current and new password.'});
 if(new_password.length<8||new_password.length>72||!/[A-Za-z]/.test(new_password)||!/[0-9]/.test(new_password))
  return res.status(400).json({error:'New password must be 8-72 characters and include at least one letter and one number.'});
 const [rows]=await pool.execute('SELECT id,username,password_hash,full_name,role,resident_id FROM users WHERE id=? AND active=1',[req.user.id]);
 const user=rows[0];
 if(!user||!(await bcrypt.compare(current_password,user.password_hash)))return res.status(400).json({error:'Current password is incorrect.'});
 if(current_password===new_password)return res.status(400).json({error:'New password must be different from the current one.'});
 await pool.execute('UPDATE users SET password_hash=?,must_change_password=0 WHERE id=?',[await bcrypt.hash(new_password,12),user.id]);
 res.json(sessionFor({...user,must_change_password:0}));
}));

app.get('/api/residents',allowRoles('secretary'),route(async(_q,s)=>{const [r]=await pool.query('SELECT r.id,r.name,r.age,r.sex,r.address,r.phone,r.status,u.username,u.must_change_password FROM residents r LEFT JOIN users u ON u.resident_id=r.id ORDER BY r.id DESC');s.json(r)}));
app.post('/api/residents',allowRoles('secretary'),route(async(q,s)=>{
 const name=String(q.body.name||'').trim(),address=String(q.body.address||'').trim(),phone=String(q.body.phone||'').trim(),sex=q.body.sex,age=Number(q.body.age);
 if(!name||!address||!phone||!sex||!q.body.age)return s.status(400).json({error:'Complete all resident fields.'});
 if(!Number.isInteger(age)||age<1||age>120)return s.status(400).json({error:'Age must be a whole number between 1 and 120.'});
 if(!['Male','Female','Other'].includes(sex))return s.status(400).json({error:'Please select a valid sex.'});
 if(!/^[0-9+\-\s()]{7,30}$/.test(phone))return s.status(400).json({error:'Please enter a valid contact number.'});
 const conn=await pool.getConnection();
 try{
  await conn.beginTransaction();
  const [r]=await conn.execute('INSERT INTO residents(name,age,sex,address,phone) VALUES(?,?,?,?,?)',[name,age,sex,address,phone]);
  const credentials=await createResidentAccount(conn,{id:r.insertId,name});
  await conn.commit();
  const [rows]=await pool.execute('SELECT id,name,age,sex,address,phone,status FROM residents WHERE id=?',[r.insertId]);
  s.status(201).json({...rows[0],credentials});
 }catch(e){await conn.rollback();throw e}finally{conn.release()}
}));
// Create the account for a resident that has none, or issue a new temporary password.
app.post('/api/residents/:id/account',allowRoles('secretary'),route(async(q,s)=>{
 const [res_]=await pool.execute('SELECT id,name FROM residents WHERE id=?',[q.params.id]);
 const resident=res_[0];
 if(!resident)return s.status(404).json({error:'Resident not found'});
 const conn=await pool.getConnection();
 try{
  await conn.beginTransaction();
  const [ex]=await conn.execute('SELECT id,username FROM users WHERE resident_id=? FOR UPDATE',[resident.id]);
  let credentials;
  if(ex.length){
   const password=tempPassword();
   await conn.execute('UPDATE users SET password_hash=?,must_change_password=1,active=1 WHERE id=?',[await bcrypt.hash(password,12),ex[0].id]);
   credentials={username:ex[0].username,password,reset:true};
  }else credentials=await createResidentAccount(conn,resident);
  await conn.commit();
  s.json({id:resident.id,name:resident.name,credentials});
 }catch(e){await conn.rollback();throw e}finally{conn.release()}
}));
app.delete('/api/residents/:id',allowRoles('secretary'),route(async(q,s)=>{const [r]=await pool.execute('DELETE FROM residents WHERE id=?',[q.params.id]);if(!r.affectedRows)return s.status(404).json({error:'Resident not found'});s.json({success:true})}));

// ========================================
// CERTIFICATE REQUESTS
// ========================================

// Get all certificate requests
app.get('/api/requests', allowRoles('secretary'), route(async (_q, s) => {
    const [rows] = await pool.query(`
        SELECT
            id,
            resident,
            address,
            age,
            sex,
            contact_number,
            type,
            purpose,
            ${dateExpr},
            status
        FROM certificate_requests
        ORDER BY id DESC
    `);

    s.json(rows);
}));

// Create a certificate request
app.post('/api/requests', allowRoles('secretary'), route(async (q, s) => {
    const {
        resident,
        address,
        age,
        sex,
        contact_number,
        type
    } = q.body;

    // Required field validation
    if (
        !resident?.trim() ||
        !address?.trim() ||
        age === undefined ||
        age === null ||
        String(age).trim() === '' ||
        !sex ||
        !contact_number?.trim() ||
        !type?.trim()
    ) {
        return s.status(400).json({
            error: 'Complete all applicant information and certificate details.'
        });
    }

    // Validate age
    const applicantAge = Number(age);

    if (
        !Number.isInteger(applicantAge) ||
        applicantAge < 1 ||
        applicantAge > 120
    ) {
        return s.status(400).json({
            error: 'Age must be a whole number between 1 and 120.'
        });
    }

    // Validate sex
    if (!['Male', 'Female', 'Other'].includes(sex)) {
        return s.status(400).json({
            error: 'Please select a valid sex.'
        });
    }

    // Validate contact number
    if (!/^[0-9+\-\s()]{7,30}$/.test(contact_number.trim())) {
        return s.status(400).json({
            error: 'Please enter a valid contact number.'
        });
    }

    const [result] = await pool.execute(`
        INSERT INTO certificate_requests
        (resident, address, age, sex, contact_number, type)
        VALUES (?, ?, ?, ?, ?, ?)
    `, [
        resident.trim(),
        address.trim(),
        applicantAge,
        sex,
        contact_number.trim(),
        type.trim()
    ]);

    const [rows] = await pool.execute(`
        SELECT
            id,
            resident,
            address,
            age,
            sex,
            contact_number,
            type,
            ${dateExpr},
            status
        FROM certificate_requests
        WHERE id = ?
    `, [result.insertId]);

    s.status(201).json(rows[0]);
}));

// Update certificate request status
app.patch('/api/requests/:id', allowRoles('secretary'), route(async (q, s) => {
    const allowed = ['Pending', 'Approved', 'Ready for Release', 'Released', 'Rejected'];

    if (!allowed.includes(q.body.status)) {
        return s.status(400).json({
            error: 'Invalid certificate request status.'
        });
    }

    const [result] = await pool.execute(
        'UPDATE certificate_requests SET status = ? WHERE id = ?',
        [q.body.status, q.params.id]
    );

    if (!result.affectedRows) {
        return s.status(404).json({
            error: 'Certificate request not found.'
        });
    }

    const [rows] = await pool.execute(`
        SELECT
            id,
            resident,
            address,
            age,
            sex,
            contact_number,
            type,
            ${dateExpr},
            status
        FROM certificate_requests
        WHERE id = ?
    `, [q.params.id]);

    s.json(rows[0]);
}));

app.post('/api/requests',allowRoles('secretary'),route(async(q,s)=>{const {resident,type}=q.body;if(!resident||!type)return s.status(400).json({error:'Enter resident and document type.'});const [r]=await pool.execute('INSERT INTO certificate_requests(resident,type) VALUES(?,?)',[resident,type]);const [rows]=await pool.execute(`SELECT id,resident,type,${dateExpr},status FROM certificate_requests WHERE id=?`,[r.insertId]);s.status(201).json(rows[0])}));
app.patch('/api/requests/:id',allowRoles('secretary'),route(async(q,s)=>{const allowed=['Pending','Approved','Released','Rejected'];if(!allowed.includes(q.body.status))return s.status(400).json({error:'Invalid status'});const [r]=await pool.execute('UPDATE certificate_requests SET status=? WHERE id=?',[q.body.status,q.params.id]);if(!r.affectedRows)return s.status(404).json({error:'Request not found'});const [rows]=await pool.execute(`SELECT id,resident,type,${dateExpr},status FROM certificate_requests WHERE id=?`,[q.params.id]);s.json(rows[0])}));
app.get('/api/incidents',allowRoles('secretary'),route(async(_q,s)=>{const [r]=await pool.query(`SELECT id,reporter,type,${dateExpr},details,status FROM incidents ORDER BY id DESC`);s.json(r)}));
app.get('/api/chairman/complaints',allowRoles('chairman'),route(async(_q,s)=>{const [r]=await pool.query(`SELECT id,reporter,type,${dateExpr},details,status FROM incidents WHERE status IN ('Sent to Chairman','Under Review','Resolved','Referred') ORDER BY id DESC`);s.json(r)}));
app.post('/api/incidents',allowRoles('secretary'),route(async(q,s)=>{const {reporter,type,details}=q.body;if(!reporter||!type||!details)return s.status(400).json({error:'Complete complaint details.'});const [r]=await pool.execute("INSERT INTO incidents(reporter,type,details,status) VALUES(?,?,?,'Draft')",[reporter,type,details]);const [rows]=await pool.execute(`SELECT id,reporter,type,${dateExpr},details,status FROM incidents WHERE id=?`,[r.insertId]);s.status(201).json(rows[0])}));
app.patch('/api/incidents/:id',allowRoles('secretary','chairman'),route(async(q,s)=>{const statuses=q.user.role==='secretary'?['Draft','Sent to Chairman']:['Under Review','Resolved','Referred'];if(!statuses.includes(q.body.status))return s.status(400).json({error:'Invalid status for your role.'});const [r]=await pool.execute('UPDATE incidents SET status=? WHERE id=?',[q.body.status,q.params.id]);if(!r.affectedRows)return s.status(404).json({error:'Complaint not found'});const [rows]=await pool.execute(`SELECT id,reporter,type,${dateExpr},details,status FROM incidents WHERE id=?`,[q.params.id]);s.json(rows[0])}));

app.post(
    '/api/incidents/:id/attachments',
    allowRoles('secretary'),
    evidenceUpload.array('attachments', 5),
    route(async (req, res) => {

        const incidentId = req.params.id;

        const [incidents] = await pool.execute(
            'SELECT id FROM incidents WHERE id=?',
            [incidentId]
        );

        if (!incidents.length) {
            if (req.files?.length) {
                req.files.forEach(file => fs.unlinkSync(file.path));
            }
            return res.status(404).json({
                error: 'Complaint not found.'
            });
        }

        if (!req.files || req.files.length === 0) {
            return res.status(400).json({
                error: 'Please select at least one evidence file.'
            });
        }

        try {
            for (const file of req.files) {
                await pool.execute(`
                    INSERT INTO complaint_attachments
                    (incident_id, uploaded_by, original_name,
                     stored_name, mime_type, file_size)
                    VALUES (?, ?, ?, ?, ?, ?)
                `, [
                    incidentId,
                    req.user.id,
                    file.originalname,
                    file.filename,
                    file.mimetype,
                    file.size
                ]);
            }

            res.status(201).json({
                message: 'Evidence uploaded successfully.',
                count: req.files.length
            });

        } catch (error) {
            req.files.forEach(file => {
                if (fs.existsSync(file.path)) {
                    fs.unlinkSync(file.path);
                }
            });
            throw error;
        }
    })
);

app.get(
    '/api/incidents/:id/attachments',
    allowRoles('chairman', 'secretary'),
    route(async (req, res) => {

        const [incidents] = await pool.execute(
            'SELECT id, status FROM incidents WHERE id=?',
            [req.params.id]
        );

        if (!incidents.length) {
            return res.status(404).json({
                error: 'Complaint not found.'
            });
        }

        const incident = incidents[0];

        if (
            req.user.role === 'chairman' &&
            !['Sent to Chairman', 'Under Review', 'Resolved', 'Referred']
                .includes(incident.status)
        ) {
            return res.status(403).json({
                error: 'You cannot access this complaint.'
            });
        }

        const [files] = await pool.execute(`
            SELECT
                a.id,
                a.original_name,
                a.mime_type,
                a.file_size,
                DATE_FORMAT(a.created_at, '%Y-%m-%d %h:%i %p')
                    AS uploaded_at,
                u.full_name AS uploaded_by
            FROM complaint_attachments a
            JOIN users u ON u.id = a.uploaded_by
            WHERE a.incident_id = ?
            ORDER BY a.created_at DESC
        `, [req.params.id]);

        res.json(files);
    })
);

app.get(
    '/api/incidents/:incidentId/attachments/:attachmentId',
    allowRoles('chairman', 'secretary'),
    route(async (req, res) => {

        const [rows] = await pool.execute(`
            SELECT
                a.*,
                i.status
            FROM complaint_attachments a
            JOIN incidents i ON i.id = a.incident_id
            WHERE a.id = ? AND a.incident_id = ?
        `, [req.params.attachmentId, req.params.incidentId]);

        if (!rows.length) {
            return res.status(404).json({
                error: 'Evidence file not found.'
            });
        }

        const file = rows[0];

        if (
            req.user.role === 'chairman' &&
            !['Sent to Chairman', 'Under Review', 'Resolved', 'Referred']
                .includes(file.status)
        ) {
            return res.status(403).json({
                error: 'You cannot access this evidence.'
            });
        }

        const filePath = path.join(uploadDir, file.stored_name);

        if (!fs.existsSync(filePath)) {
            return res.status(404).json({
                error: 'The stored evidence file is missing.'
            });
        }

        res.setHeader('X-Content-Type-Options', 'nosniff');

        res.download(
            filePath,
            file.original_name
        );
    })
);

// ========================================
// RESIDENT PORTAL (own data only: scoped by the account's linked resident_id)
// ========================================
const ownResident=route(async(req,res,next)=>{if(!req.user.resident_id)return res.status(403).json({error:'This account is not linked to a resident record.'});next()});
app.get('/api/resident/me',allowRoles('resident'),ownResident,route(async(q,s)=>{const [r]=await pool.execute('SELECT id,name,age,sex,address,phone FROM residents WHERE id=?',[q.user.resident_id]);if(!r.length)return s.status(404).json({error:'Resident record not found.'});s.json(r[0])}));
app.get('/api/resident/certificate-types',allowRoles('resident'),(_q,s)=>s.json(CERT_TYPES));
app.get('/api/resident/requests',allowRoles('resident'),ownResident,route(async(q,s)=>{const [r]=await pool.execute(`SELECT id,type,purpose,${dateExpr},status FROM certificate_requests WHERE resident_id=? ORDER BY id DESC`,[q.user.resident_id]);s.json(r)}));
app.post('/api/resident/requests',allowRoles('resident'),ownResident,route(async(q,s)=>{
 const type=String(q.body.type||'').trim(),purpose=String(q.body.purpose||'').trim(),contact=String(q.body.contact_number||'').trim();
 if(!CERT_TYPES.includes(type))return s.status(400).json({error:'Please select a valid certificate type.'});
 if(!purpose||purpose.length>255)return s.status(400).json({error:'Enter the purpose of the request (up to 255 characters).'});
 const [rr]=await pool.execute('SELECT name,age,sex,address,phone FROM residents WHERE id=?',[q.user.resident_id]);
 const me=rr[0];
 if(!me)return s.status(404).json({error:'Resident record not found.'});
 if(contact&&!/^[0-9+\-\s()]{7,30}$/.test(contact))return s.status(400).json({error:'Please enter a valid contact number.'});
 const [dup]=await pool.execute("SELECT 1 FROM certificate_requests WHERE resident_id=? AND type=? AND status='Pending'",[q.user.resident_id,type]);
 if(dup.length)return s.status(409).json({error:'You already have a pending request for this certificate.'});
 // identity details come from the resident record, never from the client
 const [r]=await pool.execute('INSERT INTO certificate_requests(resident_id,resident,address,age,sex,contact_number,type,purpose) VALUES(?,?,?,?,?,?,?,?)',[q.user.resident_id,me.name,me.address,me.age,me.sex,contact||me.phone,type,purpose]);
 const [rows]=await pool.execute(`SELECT id,type,purpose,${dateExpr},status FROM certificate_requests WHERE id=?`,[r.insertId]);
 s.status(201).json(rows[0]);
}));

app.get('/api/announcements',allowRoles('chairman','secretary','resident'),route(async(_q,s)=>{const [r]=await pool.query(`SELECT a.id,a.title,${'DATE_FORMAT(a.date,"%Y-%m-%d")'} AS date,a.body,u.full_name AS posted_by FROM announcements a LEFT JOIN users u ON a.created_by=u.id ORDER BY a.id DESC`);s.json(r)}));
app.post('/api/announcements',allowRoles('chairman'),route(async(q,s)=>{const {title,date,body}=q.body;if(!title||!body)return s.status(400).json({error:'Enter announcement title and details.'});const [r]=await pool.execute('INSERT INTO announcements(title,date,body,created_by) VALUES(?,?,?,?)',[title,date||new Date().toISOString().slice(0,10),body,q.user.id]);const [rows]=await pool.execute(`SELECT a.id,a.title,DATE_FORMAT(a.date,"%Y-%m-%d") AS date,a.body,u.full_name AS posted_by FROM announcements a LEFT JOIN users u ON a.created_by=u.id WHERE a.id=?`,[r.insertId]);s.status(201).json(rows[0])}));
app.get('/api/projects',allowRoles('chairman','secretary'),route(async(q,s)=>{const [r]=await pool.query(`SELECT p.id,p.title,p.description,DATE_FORMAT(p.target_date,"%Y-%m-%d") AS target_date,p.status,u.full_name AS submitted_by FROM projects p LEFT JOIN users u ON p.submitted_by=u.id ORDER BY p.target_date ASC`);s.json(r)}));
app.post('/api/projects',allowRoles('secretary','chairman'),route(async(q,s)=>{const {title,description,target_date}=q.body;if(!title||!description||!target_date)return s.status(400).json({error:'Complete project details.'});const [r]=await pool.execute('INSERT INTO projects(title,description,target_date,submitted_by) VALUES(?,?,?,?)',[title,description,target_date,q.user.id]);const [rows]=await pool.execute(`SELECT p.id,p.title,p.description,DATE_FORMAT(p.target_date,"%Y-%m-%d") AS target_date,p.status,u.full_name AS submitted_by FROM projects p LEFT JOIN users u ON p.submitted_by=u.id WHERE p.id=?`,[r.insertId]);s.status(201).json(rows[0])}));
app.patch('/api/projects/:id',allowRoles('chairman'),route(async(q,s)=>{const allowed=['Proposed','Approved','Ongoing','Completed','On Hold'];if(!allowed.includes(q.body.status))return s.status(400).json({error:'Invalid project status'});const [r]=await pool.execute('UPDATE projects SET status=? WHERE id=?',[q.body.status,q.params.id]);if(!r.affectedRows)return s.status(404).json({error:'Project not found'});const [rows]=await pool.execute(`SELECT p.id,p.title,p.description,DATE_FORMAT(p.target_date,"%Y-%m-%d") AS target_date,p.status,u.full_name AS submitted_by FROM projects p LEFT JOIN users u ON p.submitted_by=u.id WHERE p.id=?`,[q.params.id]);s.json(rows[0])}));
app.use((err, req, res, next) => {
    console.error(err);

    if (err instanceof multer.MulterError) {
        if (err.code === 'LIMIT_FILE_SIZE') {
            return res.status(400).json({
                error: 'Each file must not exceed 5 MB.'
            });
        }

        if (err.code === 'LIMIT_FILE_COUNT') {
            return res.status(400).json({
                error: 'You can upload a maximum of 5 files.'
            });
        }

        return res.status(400).json({
            error: err.message
        });
    }

    if (err.message?.includes('Only JPG')) {
        return res.status(400).json({
            error: err.message
        });
    }

    res.status(500).json({
        error: 'Server/database error. Check the backend terminal and MySQL settings.'
    });
});
await migrate();
app.listen(Number(process.env.PORT||5000),()=>console.log('Barangay API listening on port '+(process.env.PORT||5000)));
