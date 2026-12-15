import jwt from 'jsonwebtoken';
export function requireAuth(req,res,next){
 const header=req.headers.authorization||'';
 const token=header.startsWith('Bearer ')?header.slice(7):'';
 if(!token)return res.status(401).json({error:'Please sign in.'});
 try{req.user=jwt.verify(token,process.env.JWT_SECRET||'change-this-secret-before-deployment');next();}
 catch{return res.status(401).json({error:'Your session expired. Please sign in again.'});}
}
export function allowRoles(...roles){return (req,res,next)=>roles.includes(req.user.role)?next():res.status(403).json({error:'You do not have permission to access this feature.'});}
