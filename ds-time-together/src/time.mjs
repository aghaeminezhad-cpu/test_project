export const TZ = {melim:"Asia/Tehran", mika:"Europe/Madrid"};
export function dateParts(date,tz) {
 const p=Object.fromEntries(new Intl.DateTimeFormat("en-CA",{timeZone:tz,year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(date).map(x=>[x.type,x.value]));
 return p.year+"-"+p.month+"-"+p.day;
}
function timeParts(date,tz) {
 return Object.fromEntries(new Intl.DateTimeFormat("en-GB",{timeZone:tz,year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit",second:"2-digit",hourCycle:"h23"}).formatToParts(date).map(x=>[x.type,x.value]));
}
export function wallToEpoch(dateStr,timeStr,tz) {
 const [y,mo,d]=dateStr.split("-").map(Number),[h,mi]=timeStr.split(":").map(Number);
 const target=Date.UTC(y,mo-1,d,h,mi);let guess=target;
 for(let i=0;i<6;i++){
  const p=timeParts(new Date(guess),tz);
  const seen=Date.UTC(+p.year,+p.month-1,+p.day,+p.hour,+p.minute,+p.second);
  const delta=target-seen;if(!delta)return guess;guess+=delta;
 }
 throw new Error("This local time does not exist due to a timezone change. Choose another time.");
}
export function addDays(dateStr,n) {
 const [y,m,d]=dateStr.split("-").map(Number),x=new Date(Date.UTC(y,m-1,d+n));
 return x.getUTCFullYear()+"-"+String(x.getUTCMonth()+1).padStart(2,"0")+"-"+String(x.getUTCDate()).padStart(2,"0");
}
export function mondayDate(dateStr) {
 const [y,m,d]=dateStr.split("-").map(Number),x=new Date(Date.UTC(y,m-1,d));
 return addDays(dateStr,-((x.getUTCDay()+6)%7));
}
export function dateLabel(dateStr,tz,opts={weekday:"long",day:"numeric",month:"short"}) {
 return new Intl.DateTimeFormat("en",{timeZone:tz,...opts}).format(new Date(wallToEpoch(dateStr,"12:00",tz)));
}
export function fmtRange(start,end,tz) {
 const f=new Intl.DateTimeFormat("en",{timeZone:tz,hour:"numeric",minute:"2-digit"});
 return f.format(new Date(start))+" – "+f.format(new Date(end));
}
export function commonIntervals(a,b,start,end) {
 const out=[];
 for(const x of a.filter(x=>x.status==="free"))for(const y of b.filter(x=>x.status==="free")){
  const s=Math.max(x.start,y.start,start),e=Math.min(x.end,y.end,end);
  if(e>s)out.push({start:s,end:e});
 }
 out.sort((x,y)=>x.start-y.start);
 return out.reduce((acc,x)=>{
  const last=acc[acc.length-1];
  if(last&&x.start<=last.end)last.end=Math.max(last.end,x.end);else acc.push(x);
  return acc;
 },[]);
}
