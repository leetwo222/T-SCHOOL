// 기록 연결: 로그인하면 이 기기의 기록과 계정의 기록을 항목마다 더 새로운 쪽으로 맞춘다.
// host = {D, keep, vet, changed, toast}. 앱 밖에서도 시험할 수 있게 화면 코드와 나눠 두었다.
window.ThaiSync=host=>{
const{url,key}=window.THAI_NOTE_DB||{},{D}=host,T='thai_note_items',PAGE=500;
let secret=/^sb_secret_/.test(key||'');try{secret||=JSON.parse(atob(key.split('.')[1])).role==='service_role'}catch(e){}
const S={on:!!(url&&key&&!secret&&window.supabase),user:null,state:'',err:'',login,link,logout,setpw,soon,now};
if(!S.on)return S;
// 같은 github.io 주소를 쓰는 다른 앱의 로그인과 섞이지 않게 보관 이름을 따로 쓴다
const db=window.supabase.createClient(url,key,{auth:{storageKey:'thaiNoteAuth',persistSession:true,autoRefreshToken:true,detectSessionInUrl:true}});
let timer,run=null,again=false;
const split=p=>{const i=p.indexOf('/');return[p.slice(0,i),p.slice(i+1)]};
const tell=(s,e='')=>{S.state=s;S.err=e;host.changed(false)};
function apply(r){const[l,id]=split(r.path);if(!D[l]||!host.lists.includes(l))return false;const mine=D.at[r.path]||0;if(mine>0&&mine>=r.changed_at)return false;
 D.dirty=D.dirty.filter(x=>x!==r.path);D.at[r.path]=r.changed_at;if(r.value===null){if(D[l][id]===undefined)return false;delete D[l][id];return true}
 const v=host.vet(l,id,r.value);if(!v)return false;if(JSON.stringify(D[l][id])===JSON.stringify(v))return false;D[l][id]=v;return true}
async function pull(uid){const full=!D.cursor;let moved=false,last=D.cursor||'';const seen=new Set(),from=full?null:new Date(Date.parse(D.cursor)-120000).toISOString();
 for(let i=0;;i+=PAGE){let q=db.from(T).select('path,value,changed_at,updated_at').eq('user_id',uid);if(from)q=q.gte('updated_at',from);const{data,error}=await q.order('path').range(i,i+PAGE-1);if(error)throw error;
  for(const r of data){seen.add(r.path);if(r.updated_at>last)last=r.updated_at;if(apply(r))moved=true}if(data.length<PAGE)break}
 // 계정에 한 번도 올라간 적 없는 이 기기의 기록을 올릴 목록에 넣는다
 if(full)for(const l of host.lists)for(const id in D[l]){const p=l+'/'+id;if(!seen.has(p)&&!D.dirty.includes(p))D.dirty.push(p)}
 D.cursor=last;host.keep();return moved}
async function push(uid){for(;;){const todo=D.dirty.filter(p=>/^[a-z]{1,20}\/[\w-]{1,60}$/.test(p)).slice(0,100);if(!todo.length)return;
  const at=todo.map(p=>D.at[p]||=1),rows=todo.map((p,i)=>{const[l,id]=split(p);return{user_id:uid,path:p,value:D[l]?.[id]??null,changed_at:at[i]}});
  const{data,error}=await db.from(T).upsert(rows,{onConflict:'user_id,path'}).select('path,changed_at');if(error)throw error;
  const done=new Set(todo.filter((p,i)=>D.at[p]===at[i]));D.dirty=D.dirty.filter(p=>!done.has(p));for(const r of data)if(done.has(r.path))D.at[r.path]=r.changed_at;host.keep()}}
async function now(){if(!S.user)return false;if(run){again=true;return run}
 run=(async()=>{const uid=S.user.id;S.state='연결 중';try{const moved=await pull(uid);if(S.user?.id!==uid)return false;await push(uid);S.state='저장됨';S.err='';host.changed(moved);return true}
  catch(e){tell('못 이음',e?.code==='PGRST205'||e?.code==='42P01'||e?.code==='42501'?'계정 저장소가 아직 준비되지 않았어요. SQL을 실행했는지 확인해 주세요.':'지금은 계정에 연결하지 못했어요. 기록은 이 기기에 있고, 연결되면 올라가요.');return false}})();
 const r=await run;run=null;if(again){again=false;return now()}return r}
function soon(){if(!S.user)return;clearTimeout(timer);timer=setTimeout(now,1200)}
// 이 브라우저에 다른 계정의 기록이 있으면 섞지 않는다
async function enter(u){if(!u||S.user?.id===u.id)return;if(D.owner&&D.owner!==u.id){await db.auth.signOut({scope:'local'});tell('','이 브라우저에는 다른 계정의 기록이 있어요. 그 계정으로 로그인해서 로그아웃한 뒤 다시 해 주세요.');return}
 if(!D.owner){D.owner=u.id;D.cursor='';host.keep()}S.user=u;tell('연결 중');await now()}
const why=e=>/invalid login/i.test(e.message)?'이메일이나 비밀번호가 맞지 않아요.':/not confirmed/i.test(e.message)?'이메일 확인이 아직 안 끝난 계정이에요. 받은 메일을 확인해 주세요.':/signups? not allowed/i.test(e.message)?'이 이메일로 만든 계정이 없어요.':e.status===429?'잠시 뒤에 다시 해 주세요. 짧은 시간에 여러 번 요청했어요.':'로그인하지 못했어요. 인터넷 연결을 확인해 주세요.';
async function login(email,password){const{data,error}=await db.auth.signInWithPassword({email,password});if(error)return why(error);await enter(data.user);return S.user?'':S.err}
// 비밀번호 없이 쓰던 계정도 링크로 한 번 들어와서 비밀번호를 정할 수 있다
async function setpw(password){const{error}=await db.auth.updateUser({password});return!error?'':/different/i.test(error.message)?'지금 쓰는 비밀번호와 같아요.':/reauth|recent/i.test(error.message+error.code)?'로그아웃하고 다시 로그인한 뒤 바로 해 주세요.':/weak|least|characters/i.test(error.message+error.code)?'비밀번호가 너무 짧거나 쉬워요. 더 길게 정해 주세요.':'비밀번호를 바꾸지 못했어요. 잠시 뒤에 다시 해 주세요.'}
async function link(email){const{error}=await db.auth.signInWithOtp({email,options:{shouldCreateUser:false,emailRedirectTo:location.origin+location.pathname}});return error?why(error):''}
// 로그아웃하면 이 기기의 기록을 비운다. 계정에 다 올라간 것을 확인한 뒤에만 한다
async function logout(){if(!await now()||D.dirty.length)return'아직 계정에 저장되지 않은 기록이 있어서 로그아웃하지 않았어요. 인터넷 연결을 확인해 주세요.';clearTimeout(timer);await db.auth.signOut({scope:'local'});S.user=null;for(const l of host.lists)D[l]={};D.dirty=[];D.at={};D.owner='';D.cursor='';host.keep();S.state='';host.changed(true);return''}
db.auth.onAuthStateChange((ev,s)=>{if(ev==='SIGNED_OUT'){if(S.user){S.user=null;tell('','로그인이 풀렸어요. 다시 로그인하면 이어져요.')}return}if(s?.user)setTimeout(()=>enter(s.user),0)});
document.addEventListener('visibilitychange',()=>now());addEventListener('online',now);setInterval(()=>{if(!document.hidden)now()},120000);
return S};
