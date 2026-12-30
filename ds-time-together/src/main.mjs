import {initializeApp} from "firebase/app";
import {getAuth,onAuthStateChanged,signInWithEmailAndPassword,createUserWithEmailAndPassword,sendEmailVerification,signOut,reload} from "firebase/auth";
import {getFirestore,doc,collection,onSnapshot,writeBatch,deleteDoc,getDoc} from "firebase/firestore";
import {config} from "./config.mjs";
import {TZ,dateParts,wallToEpoch,addDays,mondayDate,dateLabel,fmtRange,commonIntervals} from "./time.mjs";

const $=id=>document.getElementById(id);
let data={melim:[],mika:[]},view="melim",overlapView="melim",weekAnchor,db,auth,stop,member,user;
const other=p=>p==="melim"?"mika":"melim";
const viewerZone=()=>TZ[view==="overlap"?overlapView:view];
const message=s=>{$("message").textContent=s};
const entriesRef=()=>collection(db,"calendars","shared","entries");
function clearData(){
 if(stop){stop();stop=null}
 member=null;data={melim:[],mika:[]};$("calendar").hidden=true;
}
function render(){
 if(!weekAnchor)weekAnchor=mondayDate(dateParts(new Date(),viewerZone()));
 const tz=viewerZone();
 $("week").textContent=dateLabel(weekAnchor,tz,{day:"numeric",month:"short"})+" – "+dateLabel(addDays(weekAnchor,6),tz,{day:"numeric",month:"short",year:"numeric"});
 $("week-zone").textContent=view==="overlap"?(overlapView==="melim"?"Shared free time · Iran time":"Shared free time · Spain time"):(other(view)==="melim"?"Melim's availability · shown in Spain time":"Mika's availability · shown in Iran time");
 document.querySelectorAll("[data-view]").forEach(b=>b.classList.toggle("active",b.dataset.view===view));
 document.querySelectorAll("[data-overlap-view]").forEach(b=>b.classList.toggle("active",b.dataset.overlapView===overlapView));
 const start=wallToEpoch(weekAnchor,"00:00",tz),end=wallToEpoch(addDays(weekAnchor,7),"00:00",tz);
 if(view==="overlap"){
  const shared=commonIntervals(data.melim,data.mika,start,end);
  $("grid").innerHTML=shared.length?'<div class="day-list">'+shared.map(e=>'<article class="day-card"><h3>♡ '+new Intl.DateTimeFormat("en",{timeZone:tz,weekday:"short",day:"numeric",month:"short"}).format(new Date(e.start))+'</h3><div class="entry both"><span class="dot"></span><strong>'+fmtRange(e.start,e.end,tz)+'</strong></div></article>').join("")+'</div>':'<div class="empty-state"><div class="empty-icon">♡</div><h3>No shared free time yet</h3><p>Matching free hours will appear here.</p></div>';
  return;
 }
 let html='<div class="day-list">';
 for(let i=0;i<7;i++){
  const day=addDays(weekAnchor,i),a=wallToEpoch(day,"00:00",tz),b=wallToEpoch(addDays(day,1),"00:00",tz);
  const items=data[other(view)].filter(e=>e.end>a&&e.start<b);
  html+='<article class="day-card"><h3>'+dateLabel(day,tz)+'</h3>';
  html+=items.length?items.map(e=>'<div class="entry '+e.status+'"><span class="dot"></span><strong>'+(e.status==="free"?"Free":"Busy")+'</strong><span>'+fmtRange(Math.max(a,e.start),Math.min(b,e.end),tz)+'</span><button class="remove" data-id="'+e.id+'" aria-label="Delete availability">×</button></div>').join(""):'<p class="empty-day">No availability added</p>';
  html+='</article>';
 }
 $("grid").innerHTML=html+'</div>';
 $("grid").querySelectorAll(".remove").forEach(b=>b.onclick=async()=>{
  if(!confirm("Delete this availability?"))return;
  try{await deleteDoc(doc(entriesRef(),b.dataset.id));message("Availability deleted.")}catch(e){message(e.message)}
 });
}
function resetWeek(){weekAnchor=mondayDate(dateParts(new Date(),viewerZone()));render()}
document.querySelectorAll("[data-view]").forEach(b=>b.onclick=()=>{view=b.dataset.view;resetWeek()});
document.querySelectorAll("[data-overlap-view]").forEach(b=>b.onclick=()=>{overlapView=b.dataset.overlapView;if(view==="overlap")resetWeek()});
$("prev").onclick=()=>{weekAnchor=addDays(weekAnchor,-7);render()};
$("next").onclick=()=>{weekAnchor=addDays(weekAnchor,7);render()};
$("who").onchange=()=>{$("date").value=dateParts(new Date(),TZ[$("who").value])};
$("save").onclick=async()=>{
 if(!member||!user)return;
 try{
  const who=$("who").value,day=$("date").value,a=$("start").value,b=$("end").value,status=$("status").value;
  if(!day||!a||!b||a===b)throw Error("Choose a valid date and time range.");
  const start=wallToEpoch(day,a,TZ[who]),end=wallToEpoch(b<a?addDays(day,1):day,b,TZ[who]);
  if(end<=start)throw Error("Check the time range.");
  const batch=writeBatch(db);
  for(const old of data[who].filter(x=>x.end>start&&x.start<end)){
   batch.delete(doc(entriesRef(),old.id));
   for(const part of [{start:old.start,end:start},{start:end,end:old.end}]){
    if(part.end>part.start)batch.set(doc(entriesRef()),{...part,person:who,status:old.status});
   }
  }
  batch.set(doc(entriesRef()),{person:who,start,end,status});
  $("save").disabled=true;
  await batch.commit();
  view=other(who);weekAnchor=mondayDate(dateParts(new Date(start),viewerZone()));render();message("Availability saved.");
 }catch(e){message(e.message)}finally{$("save").disabled=false}
};
async function authorize(u){
 clearData();user=u;
 $("signin").hidden=!!u;$("account").hidden=!u;
 if(!u){message("Sign in or create an account to access the private calendar.");return}
 $("identity").textContent=u.email+" · UID "+u.uid;
 $("verify").hidden=u.emailVerified;
 if(!u.emailVerified){message("Verify your email before opening the calendar.");return}
 try{
  const snap=await getDoc(doc(db,"members",u.uid));
  if(user!==u)return;
  if(!snap.exists()||!["melim","mika"].includes(snap.data().person)){message("Access pending. Ask the project administrator to add this UID to members.");return}
  member=snap.data().person;$("calendar").hidden=false;
  $("who").value=member;$("who").onchange();view=member;resetWeek();message("Connected. Changes sync automatically.");
  stop=onSnapshot(entriesRef(),s=>{
   data={melim:[],mika:[]};
   s.forEach(d=>{const x=d.data();if(/^[A-Za-z0-9]{20}$/.test(d.id)&&data[x.person])data[x.person].push({...x,id:d.id})});
   for(const p of ["melim","mika"])data[p].sort((a,b)=>a.start-b.start);
   render();
  },e=>{clearData();message("Calendar access failed: "+e.message)});
 }catch(e){message(e.message)}
}
$("login").onclick=async()=>{
 try{await signInWithEmailAndPassword(auth,$("email").value.trim(),$("password").value);$("password").value=""}catch(e){message(e.message)}
};
$("register").onclick=async()=>{
 try{const c=await createUserWithEmailAndPassword(auth,$("email").value.trim(),$("password").value);$("password").value="";await sendEmailVerification(c.user);message("Verification email sent.")}catch(e){message(e.message)}
};
$("verify").onclick=async()=>{try{await sendEmailVerification(auth.currentUser);message("Verification email sent.")}catch(e){message(e.message)}};
$("refresh").onclick=async()=>{try{await reload(auth.currentUser);await authorize(auth.currentUser)}catch(e){message(e.message)}};
$("logout").onclick=async()=>{try{await signOut(auth);message("Signed out.")}catch(e){message(e.message)}};
async function init(){
 try{
  let settings=config;
  if(!settings&&location.protocol==="https:"&&location.hostname.endsWith(".web.app")){
   const r=await fetch("/__/firebase/init.json");if(r.ok)settings=await r.json();
  }
  if(!settings||settings.projectId!=="ds-time-together"||!settings.apiKey)throw Error("Firebase configuration is missing. Build with the project's Firebase web configuration.");
  const app=initializeApp(settings);auth=getAuth(app);db=getFirestore(app);
  onAuthStateChanged(auth,authorize,e=>message(e.message));
 }catch(e){message(e.message);$("signin").hidden=true}
}
init();
