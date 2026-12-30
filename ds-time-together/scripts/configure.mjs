import {writeFile} from "node:fs/promises";
const raw=process.env.FIREBASE_WEB_CONFIG;
if(!raw){console.log("No Firebase web configuration provided.");process.exit(0)}
const config=JSON.parse(raw);
if(config.projectId!=="ds-time-together"||!config.apiKey||!config.appId||!config.authDomain)throw Error("Invalid Firebase web configuration.");
const allowed=["apiKey","authDomain","projectId","storageBucket","messagingSenderId","appId","measurementId"];
const clean=Object.fromEntries(allowed.filter(k=>typeof config[k]==="string").map(k=>[k,config[k]]));
await writeFile(new URL("../src/config.mjs",import.meta.url),"export const config = "+JSON.stringify(clean)+";\n");
