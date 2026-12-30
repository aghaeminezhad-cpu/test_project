import {appendFile,rm} from "node:fs/promises";
await appendFile("android/app/build.gradle",'\napply from: "../../scripts/android-release.gradle"\n');
// The web download is never needed inside the installed application.
await rm("android/app/src/main/assets/public/downloads",{recursive:true,force:true});
