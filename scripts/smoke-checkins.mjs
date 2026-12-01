import assert from 'node:assert/strict';
const base=process.env.SMOKE_BASE_URL||'http://127.0.0.1:3483';
const accounts=[];
async function call(path,{method='GET',cookie,body}={}) {
  const r=await fetch(base+path,{method,headers:{...(cookie?{Cookie:cookie}:{}),...(body?{'Content-Type':'application/json',Origin:new URL(base).origin}:{})},...(body?{body:JSON.stringify(body)}:{})});
  return {status:r.status,data:await r.json(),cookie:r.headers.get('set-cookie')?.split(';')[0],headers:r.headers};
}
try {
  assert.equal((await call('/api/checkins')).status,200);
  assert.equal((await call('/api/checkins?view=mine')).status,401);
  for(let i=0;i<2;i++){const a=await call('/api/users/bootstrap',{method:'POST',body:{timezone:'UTC'}});assert.equal(a.status,200);accounts.push(a.cookie);}
  const [a,b]=accounts;
  assert.equal((await call('/api/checkins',{method:'POST',cookie:a,body:{mood:'calm',cityId:'buenos-aires',consent:false}})).status,400);
  assert.equal((await call('/api/checkins',{method:'POST',cookie:a,body:{mood:'calm',cityId:'fake',consent:true}})).status,400);
  const first=await call('/api/checkins',{method:'POST',cookie:a,body:{mood:'calm',cityId:'buenos-aires',consent:true}});assert.equal(first.status,200);
  const retries=await Promise.all(Array.from({length:5},()=>call('/api/checkins',{method:'POST',cookie:a,body:{mood:'happy',cityId:'buenos-aires',consent:true}})));
  assert.ok(retries.every(r=>r.status===200&&r.data.id===first.data.id));
  const mine=await call('/api/checkins?view=mine',{cookie:a});assert.equal(mine.data.progress.total,1);assert.equal(mine.data.entries[0].mood,'happy');
  assert.equal((await call('/api/checkins?view=mine',{cookie:b})).data.entries.length,0);
  await call('/api/checkins?id='+first.data.id,{method:'DELETE',cookie:b,body:{}});
  assert.equal((await call('/api/checkins?view=mine',{cookie:a})).data.entries.length,1);
  const map=await call('/api/checkins');assert.match(map.headers.get('cache-control'),/no-store/);
  for(const row of map.data.groups)assert.deepEqual(Object.keys(row).sort(),['city_id','count','mood','period']);
  assert.equal((await call('/api/checkins?view=export',{cookie:a})).data.entries.length,1);
  assert.equal((await call('/api/journal',{cookie:a})).data.entries.length,0,'Check-ins must not create private journal notes');
  await call('/api/checkins?id='+first.data.id,{method:'DELETE',cookie:a,body:{}});
  assert.equal((await call('/api/checkins?view=mine',{cookie:a})).data.progress.total,0);
  console.log('PASS: consent, city validation, concurrent idempotency, unique votes, ownership, public aggregates, export and withdrawal.');
} finally {for(const cookie of accounts)assert.equal((await call('/api/account',{method:'DELETE',cookie,body:{confirmation:'BORRAR'}})).status,200);}
