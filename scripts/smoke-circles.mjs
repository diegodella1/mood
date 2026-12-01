import assert from 'node:assert/strict';
const base=process.env.SMOKE_BASE_URL||'http://127.0.0.1:3484';
const accounts=[];
async function request(path,{method='GET',cookie,body}={}){
 const response=await fetch(base+path,{method,headers:{...(cookie?{Cookie:cookie}:{}),...(body?{'Content-Type':'application/json',Origin:new URL(base).origin}:{})},...(body?{body:JSON.stringify(body)}:{})});
 return {status:response.status,data:await response.json(),cookie:response.headers.get('set-cookie')?.split(';')[0]};
}
const post=(cookie,path,body)=>request(path,{method:'POST',cookie,body});
try{
 assert.equal((await request('/api/circles')).status,401);
 for(let i=0;i<4;i++){const result=await post(null,'/api/users/bootstrap',{timezone:'UTC'});assert.equal(result.status,200);accounts.push(result.cookie);}
 const [a,b,c,d]=accounts;
 const created=await post(a,'/api/circles',{action:'create',name:'API test circle'});assert.equal(created.status,200);const token=created.data.token;
 for(const cookie of [b,c])assert.equal((await post(cookie,'/api/circles',{action:'join',token})).status,200);
 assert.equal((await post(b,'/api/circles',{action:'join',token})).data.circle.members,3,'Idempotent join');
 assert.equal((await request('/api/circles',{cookie:d})).data.circle,null);
 assert.equal((await post(d,'/api/checkins',{mood:'calm',destinations:{map:false,circle:true}})).status,409);
 const before=(await request('/api/checkins')).data.groups;
 let first;
 for(const [index,cookie] of [a,b,c].entries()){
   const result=await post(cookie,'/api/checkins',{mood:['calm','happy','low'][index],destinations:{map:false,circle:true}});
   assert.equal(result.status,200);assert.equal(result.data.public_map,false);assert.equal(result.data.city_id,null);
   if(index===0)first=result.data.id;
 }
 assert.deepEqual((await request('/api/checkins')).data.groups,before,'Private contributions must not change map');
 const state=(await request('/api/circles',{cookie:a})).data.circle;
 assert.equal(state.mine.mood,'calm');assert.deepEqual(state.rounds,[],'Open round must not be exposed');
 assert.equal(JSON.stringify(state).includes('happy'),false,'Other current moods must not be exposed');
 const attempts=await Promise.all(Array.from({length:5},()=>post(a,'/api/checkins',{mood:'calm',destinations:{map:false,circle:true}})));
 assert.ok(attempts.every(r=>r.status===200&&r.data.id===first));
 const progress=(await request('/api/checkins?view=mine',{cookie:a})).data.progress;assert.equal(progress.days,1);assert.equal(progress.legacyPoints,0,'New accounts do not earn legacy points');
 const exported=await request('/api/account/game-data',{cookie:a});assert.equal(exported.status,200);assert.equal(exported.data.contributions.length,1);assert.equal(exported.data.contributions[0].mood,'calm');
 assert.equal((await post(b,'/api/circles',{action:'close'})).status,409);
 const rotated=await post(a,'/api/circles',{action:'invite'});assert.equal(rotated.status,200);
 assert.equal((await post(d,'/api/circles',{action:'join',token})).status,409);
 assert.equal((await post(d,'/api/circles',{action:'join',token:rotated.data.token})).status,200);
 const both=await post(a,'/api/checkins',{cityId:'buenos-aires',mood:'calm',destinations:{map:true,circle:true}});assert.equal(both.status,200);assert.equal(both.data.public_map,true);
 assert.equal((await request(`/api/checkins?id=${first}`,{method:'DELETE',cookie:b,body:{}})).status,200);
 assert.equal((await request('/api/checkins?view=mine',{cookie:a})).data.entries.length,1,'Owner isolation');
 await request(`/api/checkins?id=${first}`,{method:'DELETE',cookie:a,body:{}});
 assert.equal((await request('/api/circles',{cookie:a})).data.circle.mine,null);
 await post(b,'/api/circles',{action:'leave'});
 assert.equal((await request('/api/account/game-data',{cookie:b})).data.contributions.length,0);
 assert.equal((await request('/api/checkins?view=mine',{cookie:b})).data.entries.length,1,'Leaving preserves personal entry');
 await request('/api/account',{method:'DELETE',cookie:a,body:{confirmation:'BORRAR'}});
 assert.equal((await request('/api/circles',{cookie:c})).data.circle,null,'Owner deletion closes circle');
 accounts.shift();
 console.log('PASS circles API: audience isolation, membership, concurrent idempotency, invitation rotation, own export, withdrawal, leave, owner deletion.');
}finally{for(const cookie of accounts)assert.equal((await request('/api/account',{method:'DELETE',cookie,body:{confirmation:'BORRAR'}})).status,200);}
