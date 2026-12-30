# D/S Time Together

A compact Capacitor calendar for Melim and Mika. The two calendar tabs show the other person's availability in the viewer's timezone. Time Together switches between Iran and Spain time. Availability is stored in Firestore and synchronized with live listeners.

## Build and test

Use Node 22, Java 25 for Firestore emulator tests, Java 21 for Android builds, and the Android SDK.

    npm install
    npm test
    npm run test:rules
    npm run build
    npx cap add android
    python -m pip install Pillow
    python scripts/android-icon.py
    npx cap sync android

The registered Firebase web client configuration is bundled in src/config.mjs. To override it at build time, set FIREBASE_WEB_CONFIG to the project’s web configuration JSON and run npm run configure. Firebase client configuration is public. Do not commit service account credentials. Android requires the bundled configuration. Firebase Hosting can supply its configuration from /__/firebase/init.json when the bundle has no configuration.

## Backend setup

In the Firebase console, enable Email/Password authentication and create the default Firestore database in your chosen region if it does not exist. Deploy firestore.rules using an authorized Firebase CLI session, or use the deployment workflow with a service account configured. The web app is already registered.

Each person creates an account in the app and verifies their email. An administrator then creates members/{uid} in Firestore for each verified account, with a single string field person set to melim or mika respectively. The account screen displays the UID. Only the two intended UIDs should be provisioned. Members cannot modify membership documents. The administrator can remove access by deleting a membership document. Account creation alone grants no calendar access.

For deployment, run the GitHub Actions workflow manually with deploy enabled and configure the repository secret FIREBASE_SERVICE_ACCOUNT_DS_TIME_TOGETHER for an authorized service account. The workflow deploys Firestore rules and Hosting to ds-time-together. Enable the provider separately in the console. Check existing project rules and Hosting content before deploying if the project is used elsewhere.

## Time and data

Times are entered in the selected person's local timezone and stored as Unix milliseconds. The browser's IANA timezone data handles Spain's seasonal offsets. Nonexistent daylight-saving times are rejected. Repeated local times use the first offset reached by the conversion algorithm. Existing device-only data is not automatically uploaded. Re-enter it after signing in, or migrate it separately from the original device.

The rules are a prototype for review. Run the emulator tests before deploying and verify access with both real accounts after deployment.
