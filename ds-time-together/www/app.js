const $=id=>document.getElementById(id);
const TZ={melim:"Asia/Tehran",mika:"Europe/Madrid"};
const LABEL={melim:"Melim · Iran",mika:"Mika · Spain"};
const STORE="dstt-v2";
let saved;
try{saved=JSON.parse(localStorage.getItem(STORE)||"null")}catch{}
let data=saved&&Array.isArray(saved.melim)&&Array.isArray(saved.mika)?saved:{melim:[],mika:[]};
let view="melim",weekAnchor=null;

function dateParts(date,tz){
 const p=Object.fromEntries(new Intl.DateTimeFormat("en-CA",{timeZone:tz,year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(date).map(x=>[x.type,x.value]));
 return `${p.year}-${p.month}-${p.day}`;
}
function timeParts(date,tz){
 return Object.fromEntries(new Intl.DateTimeFormat("en-GB",{timeZone:tz,year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit",second:"2-digit",hourCycle:"h23"}).formatToParts(date).map(x=>[x.type,x.value]));
}
function wallToEpoch(dateStr,timeStr,tz){
 const [y,mo,d]=dateStr.split("-").map(Number),[h,mi]=timeStr.split(":").map(Number);
 const target=Date.UTC(y,mo-1,d,h,mi,0), targetDate=new Date(target);
 let guess=target;
 for(let i=0;i<5;i++){
  const p=timeParts(new Date(guess),tz);
  const seen=Date.UTC(+p.year,+p.month-1,+p.day,+p.hour,+p.minute,+p.second);
  const delta=target-seen;
  if(delta===0)break;
  guess+=delta;
 }
 return guess;
}
function addDays(dateStr,n){
 const [y,m,d]=dateStr.split("-").map(Number),x=new Date(Date.UTC(y,m-1,d+n));
 return `${x.getUTCFullYear()}-${String(x.getUTCMonth()+1).padStart(2,"0")}-${String(x.getUTCDate()).padStart(2,"0")}`;
}
function mondayDate(dateStr){
 const [y,m,d]=dateStr.split("-").map(Number),x=new Date(Date.UTC(y,m-1,d));
 return addDays(dateStr,-((x.getUTCDay()+6)%7));
}
function dateLabel(dateStr,tz,opts={weekday:"long",day:"numeric",month:"short"}){
 const [y,m,d]=dateStr.split("-").map(Number);
 const instant=wallToEpoch(dateStr,"12:00",tz);
 return new Intl.DateTimeFormat("en",{timeZone:tz,...opts}).format(new Date(instant));
}
function fmtRange(start,end,tz){
 const a=new Intl.DateTimeFormat("en",{timeZone:tz,hour:"numeric",minute:"2-digit"}).format(new Date(start));
 const b=new Intl.DateTimeFormat("en",{timeZone:tz,hour:"numeric",minute:"2-digit"}).format(new Date(end));
 return a+" – "+b;
}
function fmtDateTime(ts,tz){
 return new Intl.DateTimeFormat("en",{timeZone:tz,weekday:"short",day:"numeric",month:"short",hour:"numeric",minute:"2-digit"}).format(new Date(ts));
}
function getWeekStart(person){
 const today=dateParts(new Date(),TZ[person]);
 return mondayDate(today);
}
function getIntervals(person,start,end){
 return data[person].filter(x=>x.end>start&&x.start<end).sort((a,b)=>a.start-b.start);
}
function dayMarkup(person,dateStr){
 const tz=TZ[person],start=wallToEpoch(dateStr,"00:00",tz),end=wallToEpoch(addDays(dateStr,1),"00:00",tz);
 const entries=getIntervals(person,start,end);
 let content;
 if(!entries.length) content='<p class="empty-day">No availability added</p>';
 else content=entries.map(e=>{
  const a=Math.max(start,e.start),b=Math.min(end,e.end);
  return `<div class="entry ${e.status}"><span class="dot"></span><strong>${e.status==="free"?"Free":"Busy"}</strong><span>${fmtRange(a,b,tz)}</span></div>`;
 }).join("");
 return `<article class="day-card"><h3>${dateLabel(dateStr,tz)}</h3>${content}</article>`;
}
function commonIntervals(start,end){
 const a=data.melim.filter(x=>x.status==="free"&&x.end>start&&x.start<end);
 const b=data.mika.filter(x=>x.status==="free"&&x.end>start&&x.start<end);
 const out=[];
 for(const x of a)for(const y of b){
  const s=Math.max(x.start,y.start,start),e=Math.min(x.end,y.end,end);
  if(e>s)out.push({start:s,end:e});
 }
 return out.sort((x,y)=>x.start-y.start);
}
function renderOverlap(){
 const start=wallToEpoch(weekAnchor,"00:00",TZ.melim),end=wallToEpoch(addDays(weekAnchor,7),"00:00",TZ.melim);
 const entries=commonIntervals(start,end);
 if(!entries.length){
  $("grid").innerHTML='<div class="empty-state"><div class="empty-icon">♡</div><h3>No shared free time yet</h3><p>When both of you add free hours, your matching time will appear here.</p></div>';
  return;
 }
 $("grid").innerHTML='<div class="day-list">'+entries.map(e=>`<article class="day-card overlap-card"><h3>♡ Time together</h3><div class="entry both"><span class="dot"></span><strong>${fmtDateTime(e.start,TZ.melim)}</strong><span>Iran: ${fmtRange(e.start,e.end,TZ.melim)} · Spain: ${fmtRange(e.start,e.end,TZ.mika)}</span></div></article>`).join("")+'</div>';
}
function render(){
 const person=view==="mika"?"mika":"melim";
 const tz=TZ[person];
 const endDate=addDays(weekAnchor,6);
 $("week").textContent=dateLabel(weekAnchor,tz,{day:"numeric",month:"short"})+" – "+dateLabel(endDate,tz,{day:"numeric",month:"short",year:"numeric"});
 if(view==="overlap"){renderOverlap();return;}
 let html='<div class="day-list">';
 for(let i=0;i<7;i++)html+=dayMarkup(person,addDays(weekAnchor,i));
 $("grid").innerHTML=html+'</div>';
}
function setDateDefault(){
 const who=$("who").value;
 $("date").value=dateParts(new Date(),TZ[who]);
}
document.querySelectorAll("[data-view]").forEach(b=>b.onclick=()=>{
 view=b.dataset.view;
 if(view!=="overlap")weekAnchor=getWeekStart(view);
 document.querySelectorAll("[data-view]").forEach(x=>x.classList.toggle("active",x===b));
 render();
});
$("prev").onclick=()=>{weekAnchor=addDays(weekAnchor,-7);render()};
$("next").onclick=()=>{weekAnchor=addDays(weekAnchor,7);render()};
$("who").onchange=setDateDefault;
$("save").onclick=()=>{
 const who=$("who").value,date=$("date").value,startTime=$("start").value,endTime=$("end").value;
 if(!date||!startTime||!endTime||startTime===endTime)return alert("Choose a valid date and time range.");
 const start=wallToEpoch(date,startTime,TZ[who]);
 let endDate=date;
 if(endTime<startTime)endDate=addDays(date,1);
 const end=wallToEpoch(endDate,endTime,TZ[who]);
 if(end<=start)return alert("Please check the start and end times.");
 data[who]=data[who].filter(x=>x.end<=start||x.start>=end);
 data[who].push({start,end,status:$("status").value});
 data[who].sort((a,b)=>a.start-b.start);
 localStorage.setItem(STORE,JSON.stringify(data));
 view=who;weekAnchor=mondayDate(date);
 document.querySelectorAll("[data-view]").forEach(x=>x.classList.toggle("active",x.dataset.view===view));
 render();
};
$("date").value=dateParts(new Date(),TZ.melim);
$("who").value="melim";
weekAnchor=getWeekStart("melim");
document.querySelector('[data-view="melim"]').classList.add("active");
render();
