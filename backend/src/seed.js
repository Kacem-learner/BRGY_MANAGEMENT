import dotenv from 'dotenv';import bcrypt from 'bcryptjs';import {pool} from './db.js';dotenv.config();
const accounts=[['chairman','Chairman123!','Barangay Chairman','chairman'],['secretary','Secretary123!','Barangay Secretary','secretary']];
for(const [username,password,full_name,role] of accounts){const hash=await bcrypt.hash(password,12);await pool.execute('INSERT INTO users(username,password_hash,full_name,role) VALUES(?,?,?,?) ON DUPLICATE KEY UPDATE password_hash=VALUES(password_hash),full_name=VALUES(full_name),role=VALUES(role),active=1',[username,hash,full_name,role]);}
console.log('Demo chairman and secretary accounts created. Change their passwords before deployment.');await pool.end();
