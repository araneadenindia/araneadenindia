# Aranea Connect — Production Architecture, Launch & QA Guide

Aranea Connect is the unified internal HRMS, real-time collaboration, calling, and UPI salary management platform for **Aranea Den**, packaged as both a web route (`/connect/*`) and a native **Android APK** (`connect.araneaden.com`).

---

## 1. Platform Overview (Phases 1–4)

| Phase | Scope | Key Modules |
|---|---|---|
| **Phase 1** | Auth, Onboarding, Core HRMS | `AuthContext.tsx`, `LoginPage.tsx`, `OnboardingPage.tsx`, `EmployeeDashboard.tsx`, `CeoDashboard.tsx`, `TaskFormModal.tsx`, `TaskDetailDrawer.tsx`, `serviceConfigs.ts` |
| **Phase 2** | Real-Time Chat, Presence & Calling | `chatService.ts`, `presenceService.ts`, `ChatView.tsx`, `CallOverlay.tsx` |
| **Phase 3** | Salary & UPI Payment Management | `paymentService.ts`, `PaySalaryModal.tsx`, `PaymentsView.tsx` |
| **Phase 4** | Preloader, Automation & Push Triggers | `ConnectPreloader.tsx`, `NotificationPrefsModal.tsx`, `functions/index.js` |

---

## 2. Firebase Collections & Data Structure

### Cloud Firestore (`aranea-den-web`, database `(default)`)
- `users/{uid}` — Auth account metadata, role (`ceo` / `employee`), status, `notificationPrefs`, `fcmTokens`
- `employees/{uid}` — Employee profile (`employeeId`, `fullName`, `age`, `gender`, `mobile`, `photoURL`, `onboardingCompleted`)
- `counters/employee_id` — Atomic counter for generating `AD-YYYY-XXXX`
- `tasks/{taskId}` — Task metadata, configurable `serviceFields`, `status`, `startedAt`, `submittedAt`, `deadline`, `history[]`, `reminderKeysSent[]`
- `task_submissions/{submissionId}` — Immutable submission record with `completedTitle`, `workDescription`, `attachments[]`
- `events/{eventId}` — Organizational events (`audienceType`: `all` | `selected`)
- `notifications/{notificationId}` — Durable in-app notifications scoped to recipient or CEO
- `activity_logs/{logId}` — Append-only immutable audit trail
- `conversations/{conversationId}` — Direct (`dm_<uid1>_<uid2>`) and group chats
- `conversation_members/{membershipId}` — Per-member metadata
- `messages/{messageId}` — Messages with attachments, reply ref, `readBy[]`, soft-delete
- `message_attachments/{attachmentId}` — Durable attachment index
- `calls/{callId}` (+ `candidates/{candId}`) — WebRTC signaling for audio/video calls
- `employee_payment_details/{uid}` — Employee UPI ID & mobile details (CEO-managed)
- `payments/{paymentId}` — Immutable payment records (`pending` → `paid` / `failed` / `cancelled`)
- `payment_adjustments/{adjustmentId}` — Append-only audited correction entries

### Firebase Realtime Database
- `connect_presence/{uid}` — Native `.info/connected` + `onDisconnect()` online/offline/lastSeen presence
- `connect_typing/{conversationId}/{uid}` — Live typing indicators

---

## 3. Environment Variables & Secrets

- **Frontend (`.env.local`, safe public keys only):**
  - `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_DATABASE_URL`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_STORAGE_BUCKET`, `VITE_FIREBASE_MESSAGING_SENDER_ID`, `VITE_FIREBASE_APP_ID`, `VITE_FIREBASE_MEASUREMENT_ID`
- **Server-side (Firebase Cloud Functions secrets/params — NEVER in `VITE_`):**
  - `CLOUDINARY_API_SECRET` (secret)
  - `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CEO_ALLOWLIST_EMAILS` (params)

> **Security Action:** Rotate the Cloudinary API secret that was shared during setup, and remove any real keys from `.env.example` before committing.

---

## 4. Firebase Rules, Indexes & Cloud Functions Deployment

```powershell
# 1. Deploy Firestore rules, indexes & Storage rules
npx firebase-tools@latest deploy --only firestore:rules,firestore:indexes,storage --project aranea-den-web

# 2. Install & deploy Cloud Functions v2 (requires Blaze plan)
cd functions
npm install
cd ..
npx firebase-tools@latest functions:secrets:set CLOUDINARY_API_SECRET --project aranea-den-web
npx firebase-tools@latest deploy --only functions --project aranea-den-web
```

Cloud Functions deployed:
- `syncRoleClaims` — Sets `ceo` custom claim strictly for emails listed in `CEO_ALLOWLIST_EMAILS`
- `provisionEmployee` — CEO-only employee Auth account creation + ID generation
- `setEmployeeStatus` — CEO-only activate/deactivate/soft-delete + token revocation
- `resetEmployeeAccess` — CEO-only password reset link + session revocation
- `getCloudinaryUploadSignature` — Signed upload generator (keeps secret server-side)
- `sendScheduledDeadlineReminders` — Runs every 15 minutes (`Asia/Kolkata`) for `24h`, `3h`, `1h`, and `due` alerts with deduplication
- `onTaskSubmissionCreated`, `onTaskUpdated`, `onEmployeeJoined`, `onChatMessageCreated`, `onCallCreated`

---

## 5. Android APK Build

```powershell
npm run build
npx cap sync android
cd android
.\gradlew.bat assembleDebug
```

Output: `android/app/build/outputs/apk/debug/app-debug.apk` (`connect.araneaden.com`).

> For **native Google Sign-In** inside the Android APK, register your debug/release **SHA-1** fingerprint in Firebase Console → Project Settings → Android App, then re-download `google-services.json`.

---

## 6. Final QA Checklist

- [x] Web TypeScript & Vite production build passes (`tsc && vite build`)
- [x] Android Capacitor sync & Gradle APK build passes (`BUILD SUCCESSFUL`)
- [x] Zero mock data, placeholder payments, or simulated chats
- [x] Custom-claim RBAC enforced in `firestore.rules` & `functions/index.js`
- [x] Immutable `activity_logs`, `payments`, and `payment_adjustments`
- [x] UPI deep-link never auto-marks payments as Paid without explicit CEO confirmation
- [x] Reduced-motion supported in `ConnectPreloader`
- [ ] Run end-to-end staging tests with separate CEO & Employee accounts once rules/functions are deployed to `aranea-den-web`
- [ ] Rotate Cloudinary API secret shared in chat & scrub `.env.example`
