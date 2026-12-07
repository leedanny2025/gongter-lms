# Lock the 공터 LMS Realtime Database

The live database at `https://gongteo--lms-default-rtdb.firebaseio.com` is readable and writable by anyone until these rules are published. This repo now keeps every LMS read and write on the server. Do **not** publish the rules until the new LMS is deployed and the homework site is updated. Publishing first takes the current site offline.

## Environment variables

Add these in the Vercel project for **gongter-lms** (team `dasungkuro-3261s-projects`) before deploying. Mark every value sensitive. Do not prefix any of them with `NEXT_PUBLIC_`.

| Name | Required | Where to get it |
| --- | --- | --- |
| `FIREBASE_SERVICE_ACCOUNT` | One of this or the database secret | Firebase console → Project settings → Service accounts → **Generate new private key** on the Firebase Admin SDK account. Paste the whole downloaded JSON. A base64 copy of that JSON also works. |
| `FIREBASE_DATABASE_SECRET` | One of this or the service account | Firebase console → Project settings → Service accounts → **Database secrets**, if that section is still shown. This is the long-lived secret the homework site can send as `?auth=`. |
| `LMS_SESSION_SECRET` | Yes | Any long random string, for example `openssl rand -base64 32`. It signs the teacher and student login cookies. |
| `ADMIN_PIN` | Yes | The teacher password that used to be checked in the browser. Copy the password teachers type today. After this change it exists only in this env var. |
| `FIREBASE_DATABASE_URL` | No | Defaults to `https://gongteo--lms-default-rtdb.firebaseio.com`. Set it only if the database URL changes. |
| `CRON_SECRET` | Recommended | Already used by the Vercel cron routes. If it is unset, anyone who can open the cron URL can still trigger dollar awards and absence updates. |

The server prefers `FIREBASE_SERVICE_ACCOUNT`. It signs a short-lived Google access token with the scopes `https://www.googleapis.com/auth/userinfo.email` and `https://www.googleapis.com/auth/firebase.database`, then sends `Authorization: Bearer`. That token bypasses security rules, which is what lets the LMS keep working after the rules below are published. If only `FIREBASE_DATABASE_SECRET` is set, requests use `?auth=<secret>` instead. The secret is never sent to the browser.

`SUPABASE_URL` and `SUPABASE_KEY` stay server-only. They are used only when Supabase already has student or test rows. Otherwise the LMS reads and writes Firebase.

## Safe order

1. Add the env vars above on the LMS Vercel project. Redeploy is not enough by itself if the vars are missing: logins return “not configured” and the server refuses to call the database without a credential.
2. Deploy **this** LMS. Vercel is not connected to GitHub, so merging the pull request does not deploy it. Deploy the branch or the merge from the Vercel dashboard, or with the Vercel CLI, and do not use production until the vars are saved.
3. Update **gongter-homework-site** (see below) and deploy that project too.
4. Only then publish `database.rules.json`.
5. Open `https://gongteo--lms-default-rtdb.firebaseio.com/lms.json` while logged out. The body should be `Permission denied`. Then sign in as the teacher, as a student, and run one check-in.

## Publish the rules

Firebase console → Build → Realtime Database → **Rules** → replace the rules with:

```json
{
  "rules": {
    ".read": false,
    ".write": false
  }
}
```

That is the file `database.rules.json` in this repo. Click Publish.

From a machine that is already logged into the Firebase CLI, the same file can be published with:

```bash
npx firebase-tools deploy --only database
```

Use the Firebase project that owns `gongteo--lms-default-rtdb`. Either path is instant and replaces public read/write for the whole database, not only the `lms/` node.

## What the LMS returns

- Teacher cookie: the admin screens still receive the full records, including parent phone numbers and PINs, because those screens edit them.
- Student or parent cookie: only that student’s own homework, tests, attendance, attitude, makeup, reports, purchases, and awards, plus shared settings. The PIN and parent phone are removed. Login checks the PIN on the server. An empty stored PIN still accepts `1111`, which is the existing default.
- Logged-out visitors get nothing from `/api/db`. The name search used by the student portal returns only id, name, grade, and class. Check-in, check-out, and the personal QR return the name, class, schedule, and today’s attendance times so the kiosk can keep working. They do not return phones, PINs, or dollar balances.
- The browser no longer opens a direct stream to `*.firebaseio.com`. Open screens refresh from `/api/db` about every 8 seconds.
- A future `/api/roblox-access?userId=` route can call `rtdbGet` / `rtdbPut` in `src/lib/server/rtdb.ts`. Those calls use the server credential and bypass the locked rules. Keep that route on the server and return only `{ allowed, until }`. Do not add a public rules exception for it. Test rows with `kind: "course-progress"` are left untouched.

## Homework site

`leedanny2025/gongter-homework-site` reads this database from the server in `src/lib/teacher-progress/lms.ts`. `loadProgressReport` fetches `lms/students.json` and `lms/tests.json` with no credential. `lmsResourceUrl()` copies `LMS_RTDB_URL` and only replaces the path, and it rejects a URL that has a username or password.

**No code change, if a database secret exists.** In that project’s Vercel env, set:

```text
LMS_RTDB_URL=https://gongteo--lms-default-rtdb.firebaseio.com/?auth=URL_ENCODED_SECRET
```

Use the same value as `FIREBASE_DATABASE_SECRET`. Encode it with `encodeURIComponent` when it contains `+`, `&`, `=`, or a space. The existing function keeps the `auth` query on both `/lms/students.json` and `/lms/tests.json`. Leave the variable server-only. Do not rename it to `NEXT_PUBLIC_LMS_RTDB_URL`, and do not put the secret in front of `@`.

**Code change, if there is no database secret.** A service-account access token expires in about an hour, so it cannot live in `LMS_RTDB_URL`. Add `FIREBASE_SERVICE_ACCOUNT` (the same JSON as the LMS) on the homework site and send a Bearer token from `fetchJson` in `src/lib/teacher-progress/lms.ts`. Mint the token the same way `src/lib/server/rtdb.ts` does in this repo: RS256 JWT, audience `https://oauth2.googleapis.com/token`, scopes `https://www.googleapis.com/auth/userinfo.email` and `https://www.googleapis.com/auth/firebase.database`, then:

```ts
headers: {
  accept: 'application/json',
  authorization: `Bearer ${accessToken}`,
}
```

The progress page only needs `name` and `classGroup` from students, confirmed tests, and tests with `kind: "course-progress"`. It already drops phone, PIN, and dollar fields before rendering. The credential still has to be present or those reads fail once the rules are published.
