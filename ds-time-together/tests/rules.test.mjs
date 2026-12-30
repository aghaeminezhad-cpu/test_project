import test,{before,after} from "node:test";
import {readFile} from "node:fs/promises";
import {initializeTestEnvironment,assertFails,assertSucceeds} from "@firebase/rules-unit-testing";
import {doc,collection,onSnapshot,setDoc,getDoc,updateDoc,deleteDoc} from "firebase/firestore";
let env;
const id="abcdefghijklmnopqrst";
const entry={person:"melim",start:1798734600000,end:1798745400000,status:"free"};
before(async()=>{
 env=await initializeTestEnvironment({projectId:"demo-ds-time-together",firestore:{rules:await readFile(new URL("../firestore.rules",import.meta.url),"utf8")}});
 await env.withSecurityRulesDisabled(async c=>{
  await setDoc(doc(c.firestore(),"members","a"),{person:"melim"});
  await setDoc(doc(c.firestore(),"members","b"),{person:"mika"});
 });
});
after(async()=>{if(env)await env.cleanup()});
test("private calendar requires verified membership",async()=>{
 const path=["calendars","shared","entries",id];
 const a=env.authenticatedContext("a",{email_verified:true}).firestore();
 const b=env.authenticatedContext("b",{email_verified:true}).firestore();
 const stranger=env.authenticatedContext("x",{email_verified:true}).firestore();
 const unverified=env.authenticatedContext("a",{email_verified:false}).firestore();
 await assertSucceeds(setDoc(doc(a,...path),entry));
 await assertSucceeds(getDoc(doc(b,...path)));
 for(const db of [stranger,unverified,env.unauthenticatedContext().firestore()]){
  await assertFails(getDoc(doc(db,...path)));
  await assertFails(setDoc(doc(db,...path),entry));
  await assertFails(deleteDoc(doc(db,...path)));
 }
 await assertFails(setDoc(doc(stranger,"members","x"),{person:"melim"}));
 await assertFails(getDoc(doc(a,"members","b")));
 await assertFails(updateDoc(doc(a,...path),{person:"mika"}));
 await assertFails(updateDoc(doc(a,...path),{extra:"bad"}));
 await assertFails(updateDoc(doc(a,...path),{end:0}));
 await assertFails(updateDoc(doc(a,...path),{status:123}));
 await assertSucceeds(updateDoc(doc(b,...path),{status:"busy"}));
 await assertSucceeds(deleteDoc(doc(b,...path)));
});

test("a second member receives a live calendar update",async()=>{
 const a=env.authenticatedContext("a",{email_verified:true}).firestore();
 const b=env.authenticatedContext("b",{email_verified:true}).firestore();
 const target="ABCDEFGHIJKLMNOPQRST";
 let unsubscribe,readyResolve,changeResolve,fail;
 const ready=new Promise(r=>readyResolve=r);
 const changed=new Promise((r,j)=>{changeResolve=r;fail=j});
 const timer=setTimeout(()=>fail(Error("Timed out waiting for live update")),30000);
 try{
  unsubscribe=onSnapshot(collection(b,"calendars","shared","entries"),{includeMetadataChanges:true},s=>{
   if(!s.metadata.fromCache)readyResolve();
   if(s.docs.some(d=>d.id===target&&d.data().status==="free"))changeResolve();
  },fail);
  await Promise.race([ready,changed]);
  await setDoc(doc(a,"calendars","shared","entries",target),entry);
  await changed;
 }finally{clearTimeout(timer);unsubscribe?.()}
});
