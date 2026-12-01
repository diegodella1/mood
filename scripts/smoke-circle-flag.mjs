import assert from 'node:assert/strict';
const base=process.env.SMOKE_BASE_URL||'http://127.0.0.1:3484';
const r=await fetch(base+'/api/users/bootstrap',{method:'POST',headers:{'Content-Type':'application/json',Origin:base},body:JSON.stringify({timezone:'UTC'})});
assert.equal(r.status,200);const cookie=r.headers.get('set-cookie').split(';')[0];
try{
 const state=await fetch(base+'/api/circles',{headers:{Cookie:cookie}});assert.deepEqual(await state.json(),{enabled:false,circle:null});
 const create=await fetch(base+'/api/circles',{method:'POST',headers:{Cookie:cookie,'Content-Type':'application/json',Origin:base},body:JSON.stringify({action:'create',name:'Disabled test'})});assert.equal(create.status,409);
 console.log('PASS: disabled flag hides circles and blocks creation.');
}finally{const clean=await fetch(base+'/api/account',{method:'DELETE',headers:{Cookie:cookie,'Content-Type':'application/json',Origin:base},body:JSON.stringify({confirmation:'BORRAR'})});assert.equal(clean.status,200);}
