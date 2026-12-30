import {doc,collection,onSnapshot,writeBatch,updateDoc,serverTimestamp,deleteField} from "firebase/firestore";
import {startPairing,exportBackup,importBackup} from "./pairing.mjs";
import {TZ,dateParts,wallToEpoch,addDays,mondayDate,dateLabel,fmtRange,commonIntervals} from "./time.mjs";

const $=id=>document.getElementById(id);
let data={melim:[],mika:[]},view="melim",overlapView="melim",weekAnchor,db,stop,member,space,trash=[];
const other=p=>p==="melim"?"mika":"melim";
const viewerZone=()=>TZ[view==="overlap"?overlapView:view];
const message=s=>{$("message").textContent=s};
const entriesRef=()=>collection(db,"spaces",space,"entries");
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
  try{await updateDoc(doc(entriesRef(),b.dataset.id),{deletedAt:serverTimestamp()});message("Moved to Trash.")}catch(e){message(e.message)}
 });
}
function resetWeek(){weekAnchor=mondayDate(dateParts(new Date(),viewerZone()));render()}
document.querySelectorAll("[data-view]").forEach(b=>b.onclick=()=>{view=b.dataset.view;resetWeek()});
document.querySelectorAll("[data-overlap-view]").forEach(b=>b.onclick=()=>{overlapView=b.dataset.overlapView;if(view==="overlap")resetWeek()});
$("prev").onclick=()=>{weekAnchor=addDays(weekAnchor,-7);render()};
$("next").onclick=()=>{weekAnchor=addDays(weekAnchor,7);render()};
$("who").onchange=()=>{$("date").value=dateParts(new Date(),TZ[$("who").value])};
$("save").onclick=async()=>{
 if(!member||!space)return;
 try{
  const who=$("who").value,day=$("date").value,a=$("start").value,b=$("end").value,status=$("status").value;
  if(!day||!a||!b||a===b)throw Error("Choose a valid date and time range.");
  const start=wallToEpoch(day,a,TZ[who]),end=wallToEpoch(b<a?addDays(day,1):day,b,TZ[who]);
  if(end<=start)throw Error("Check the time range.");
  const batch=writeBatch(db);
  for(const old of data[who].filter(x=>x.end>start&&x.start<end)){
   batch.update(doc(entriesRef(),old.id),{deletedAt:serverTimestamp()});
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
function renderTrash(){
 const box=$("trash");box.replaceChildren();
 if(!trash.length){box.textContent="Trash is empty.";return}
 for(const e of trash){
  const row=document.createElement("p"),label=document.createElement("span"),button=document.createElement("button");
  label.textContent=e.person+" · "+new Date(e.start).toLocaleString("en",{timeZone:TZ[e.person]})+" · "+e.status+" ";
  button.textContent="Restore";button.onclick=async()=>{
   try{await updateDoc(doc(entriesRef(),e.id),{deletedAt:deleteField()});message("Availability restored.")}catch(err){message(err.message)}
  };row.append(label,button);box.append(row);
 }
}
startPairing((database,sid,role)=>{
 db=database;space=sid;member=role;view=role;
 $("who").value=role;$("who").onchange();$("calendar").hidden=false;
 resetWeek();message("Connected. Changes sync automatically.");
 stop=onSnapshot(entriesRef(),s=>{
  data={melim:[],mika:[]};trash=[];
  s.forEach(d=>{
   const x={...d.data(),id:d.id};
   if(x.deletedAt)trash.push(x);else if(data[x.person])data[x.person].push(x);
  });
  for(const p of ["melim","mika"])data[p].sort((a,b)=>a.start-b.start);
  render();renderTrash();
 },e=>message("Calendar access failed: "+e.message));
 $("export").onclick=()=>exportBackup([...data.melim,...data.mika],trash, message);
 $("import-file").onchange=async e=>{
  const file=e.target.files[0];if(!file)return;
  try{
   const rows=await importBackup(file);
   if(!confirm("Restore "+rows.length+" entries into this calendar? Existing entries will be kept."))return;
   for(let i=0;i<rows.length;i+=400){
    const batch=writeBatch(db);
    for(const row of rows.slice(i,i+400)){
     const {deleted,...entry}=row;
     batch.set(doc(entriesRef()),deleted?{...entry,deletedAt:serverTimestamp()}:entry);
    }
    await batch.commit();
   }
   message("Backup restored.");
  }catch(err){message(err.message)}finally{e.target.value=""}
 };
});
