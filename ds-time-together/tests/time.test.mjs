import test from "node:test";
import assert from "node:assert/strict";
import {TZ,wallToEpoch,dateParts,fmtRange,addDays,mondayDate,commonIntervals} from "../src/time.mjs";
test("December 31 Iran to Spain",()=>{
 const a=wallToEpoch("2026-12-31","20:00",TZ.melim),b=wallToEpoch("2026-12-31","23:00",TZ.melim);
 assert.equal(new Date(a).toISOString(),"2026-12-31T16:30:00.000Z");
 assert.equal(fmtRange(a,b,TZ.mika),"5:30 PM – 8:30 PM");
});
test("Spain summer offset and date boundaries",()=>{
 const a=wallToEpoch("2026-07-01","20:00",TZ.melim);
 assert.equal(fmtRange(a,a+3600000,TZ.mika),"6:30 PM – 7:30 PM");
 assert.equal(dateParts(wallToEpoch("2026-12-31","23:45",TZ.mika),TZ.melim),"2027-01-01");
 assert.equal(addDays("2026-12-31",1),"2027-01-01");
 assert.equal(mondayDate("2026-12-31"),"2026-12-28");
});
test("reject nonexistent Madrid spring time",()=>{
 assert.throws(()=>wallToEpoch("2026-03-29","02:30",TZ.mika));
});
test("intersection clips and merges",()=>{
 assert.deepEqual(commonIntervals([{start:1,end:8,status:"free"},{start:8,end:12,status:"free"}],[{start:4,end:10,status:"free"}],5,11),[{start:5,end:10}]);
});
