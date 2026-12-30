import {initializeApp} from "firebase/app";
import {getAuth,browserLocalPersistence,setPersistence,onAuthStateChanged,signInAnonymously,signInWithEmailAndPassword} from "firebase/auth";
import {getFirestore,doc,collection,getDoc,getDocs,setDoc,writeBatch,Timestamp} from "firebase/firestore";
import {Capacitor} from "@capacitor/core";
import {Filesystem,Directory,Encoding} from "@capacitor/filesystem";
import {Share} from "@capacitor/share";
import {config} from "./config.mjs";

const $=id=>document.getElementById(id);
const say=s=>{$("message").textContent=s};
const storage="ds-private-calendar-v1";
const secret=()=>Array.from(crypto.getRandomValues(new Uint8Array(16)),b=>b.toString(16).padStart(2,"0")).join("");
const normalize=s=>s.trim().toLowerCase().replace(/[\s-]/g,"");
const format=s=>s.match(/.{1,4}/g).join("-");
const read=()=>{try{return JSON.parse(localStorage.getItem(storage))}catch{return null}};
const save=x=>localStorage.setItem(storage,JSON.stringify(x));

export async function startPairing(connected,failed){
 try{
  const app=initializeApp(config),auth=getAuth(app),db=getFirestore(app);
  await setPersistence(auth,browserLocalPersistence);
  const ensure=async()=>auth.currentUser|| (await signInAnonymously(auth)).user;
  const run=fn=>async()=>{
   try{say("Connecting…");await fn()}catch(e){say(e.message)}
  };
  async function recovery(sid,person){
   const key=secret();
   await setDoc(doc(db,"recoveryKeys",key),{space:sid,person});
   return key;
  }
  async function activate(state){
   const u=auth.currentUser;
   if(!u||!state)return false;
   const snap=await getDoc(doc(db,"spaces",state.space,"members",u.uid));
   if(!snap.exists()||snap.data().person!==state.person)throw Error("Device access could not be verified. Use your recovery key.");
   $("setup").hidden=true;$("auth-panel").hidden=true;
   $("identity").textContent="Connected as "+(state.person==="melim"?"Melim":"Mika")+". This device stays paired.";
   $("invite").hidden=state.person!=="melim";
   $("show-recovery").onclick=run(async()=>{
    if(!state.key){state.key=await recovery(state.space,state.person);save(state)}
    $("recovery-value").textContent=format(state.key);say("Save this key privately outside the app.");
   });
   $("invite").onclick=run(async()=>{
    const code=secret();
    await setDoc(doc(db,"pairInvites",code),{space:state.space,person:"mika",expires:Timestamp.fromMillis(Date.now()+10*60*1000),claimedBy:""});
    $("invite-value").textContent=format(code);say("Party code expires in 10 minutes and works once.");
   });
   connected(db,state.space,state.person);return true;
  }
  async function finish(sid,person,key){
   const state={space:sid,person,key:key||await recovery(sid,person)};
   save(state);await activate(state);
  }
  async function create(importLegacy=false){
   const u=await ensure();
   let old=[];
   if(importLegacy){
    if(!u.emailVerified)throw Error("Verify the existing email account first.");
    const legacy=await getDoc(doc(db,"members",u.uid));
    if(!legacy.exists()||legacy.data().person!=="melim")throw Error("Only the existing Melim account can copy the shared calendar.");
    old=(await getDocs(collection(db,"calendars","shared","entries"))).docs;
   }
   const sid=doc(collection(db,"spaces")).id,b=writeBatch(db);
   b.set(doc(db,"spaces",sid),{owner:u.uid});
   b.set(doc(db,"spaces",sid,"members",u.uid),{person:"melim",kind:"owner",proof:""});
   await b.commit();
   for(let i=0;i<old.length;i+=400){
    const batch=writeBatch(db);
    for(const d of old.slice(i,i+400))batch.set(doc(db,"spaces",sid,"entries",d.id),d.data());
    await batch.commit();
   }
   await finish(sid,"melim");
  }
  $("create-space").onclick=run(()=>create());
  $("legacy-login").onclick=run(async()=>{
   const c=await signInWithEmailAndPassword(auth,$("email").value.trim(),$("password").value);
   $("password").value="";
   if(!c.user.emailVerified)throw Error("Verify your existing email first.");
   $("legacy-import").hidden=false;say("Signed in. Copy your existing calendar to keep its entries.");
  });
  $("legacy-import").onclick=run(()=>create(true));
  $("join-space").onclick=run(async()=>{
   const code=normalize($("party-code").value);
   if(!/^[a-f0-9]{32}$/.test(code))throw Error("Enter the full party code.");
   const u=await ensure(),ref=doc(db,"pairInvites",code),snap=await getDoc(ref);
   if(!snap.exists())throw Error("Party code not found.");
   const d=snap.data();
   if(d.claimedBy||d.expires.toMillis()<=Date.now())throw Error("Party code expired or already used.");
   const b=writeBatch(db);
   b.update(ref,{claimedBy:u.uid});
   b.set(doc(db,"spaces",d.space,"members",u.uid),{person:d.person,kind:"invite",proof:code});
   await b.commit();await finish(d.space,d.person);
  });
  $("recover-space").onclick=run(async()=>{
   const key=normalize($("recover-code").value);
   if(!/^[a-f0-9]{32}$/.test(key))throw Error("Enter the full recovery key.");
   const u=await ensure(),snap=await getDoc(doc(db,"recoveryKeys",key));
   if(!snap.exists())throw Error("Recovery key not found.");
   const d=snap.data();
   await setDoc(doc(db,"spaces",d.space,"members",u.uid),{person:d.person,kind:"recovery",proof:key});
   await finish(d.space,d.person,key);
  });
  onAuthStateChanged(auth,async()=>{
   try{
    const state=read();
    if(state&&await activate(state))return;
    $("setup").hidden=false;say("Create, join or recover a private calendar.");
   }catch(e){$("setup").hidden=false;say(e.message)}
  },failed);
 }catch(e){failed(e)}
}

export async function exportBackup(active,trash,notify){
 try{
  const clean=(x,deleted)=>({person:x.person,start:x.start,end:x.end,status:x.status,deleted});
  const content=JSON.stringify({format:"ds-time-together-v1",entries:[...active.map(x=>clean(x,false)),...trash.map(x=>clean(x,true))]},null,2);
  const name="ds-time-together-backup.json";
  if(Capacitor.isNativePlatform()){
   const file=await Filesystem.writeFile({path:name,data:content,directory:Directory.Cache,encoding:Encoding.UTF8});
   await Share.share({title:"Save calendar backup",url:file.uri,dialogTitle:"Save backup"});
  }else{
   const url=URL.createObjectURL(new Blob([content],{type:"application/json"})),a=document.createElement("a");
   a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  }
  notify("Backup prepared.");
 }catch(e){notify(e.message)}
}
export async function importBackup(file){
 if(file.size>5000000)throw Error("Backup is too large.");
 const x=JSON.parse(await file.text());
 if(x.format!=="ds-time-together-v1"||!Array.isArray(x.entries)||x.entries.length>10000)throw Error("Invalid backup.");
 return x.entries.map(e=>{
  if(!["melim","mika"].includes(e.person)||!["free","busy"].includes(e.status)||
   !Number.isSafeInteger(e.start)||!Number.isSafeInteger(e.end)||e.start<946684800000||
   e.end>4102444800000||e.end<=e.start||e.end-e.start>172800000)throw Error("Invalid backup entry.");
  return {person:e.person,status:e.status,start:e.start,end:e.end,deleted:e.deleted===true};
 });
}
