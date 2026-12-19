# Aranea Den Connect — iOS Ad Hoc OTA Distribution Guide

This guide covers everything required to produce a **real, signed iPhone build** of **Aranea Den Connect** (`connect.araneaden.com`) for internal Ad Hoc distribution to 8–10 registered employee iPhones using the **existing Firebase project (`aranea-den-web`)**.

> **Honest Status:** The Flutter iOS target (`aranea_connect_flutter/ios/`) is configured, branded, and ready. Because Apple strictly requires macOS + Xcode + an active Apple Developer Program account to sign `.ipa` binaries, **no unsigned `.ipa` is linked on `araneaden.com/ad-connect`**.

---

## 1. What Is Already Configured in the Project

- **Bundle ID:** `connect.araneaden.com` (matches Android and `GoogleService-Info.plist`).
- **Display Name:** `AD Connect` (`Aranea Den Connect`).
- **Minimum iOS Version:** `15.0`.
- **Firebase Config:** `aranea_connect_flutter/ios/Runner/GoogleService-Info.plist` copied in place (same `aranea-den-web` project, same Firestore `default` database, zero duplicate accounts).
- **Google Sign-In URL Scheme:** `REVERSED_CLIENT_ID` configured in `Info.plist`.
- **App Icons:** All 19 RGB iOS `AppIcon.appiconset` sizes (zero alpha channel) generated from the final white **AD CONNECT** logo.
- **Privacy Permissions:** Camera, Microphone, Photo Library, Photo Add, Location, and Local Network usage strings in `Info.plist`.
- **Background Modes:** `audio`, `fetch`, `remote-notification`, `voip` enabled in `Info.plist`.
- **Push Entitlements:** `ios/Runner/Runner.entitlements` (`aps-environment: production`).
- **Notification Sound & Categories:** `ad_chime.wav` copied to `ios/Runner/`, `CALL_CATEGORY` with **Answer / Decline** actions registered in `AppDelegate.swift` and `notification_audio_service.dart`.
- **iOS UPI Payments & Apple Maps:** `payments_repository.dart` uses `gpay://upi/pay`, `phonepe://pay`, `paytmmp://pay`, and `upi://pay` on iOS; `create_event_screen.dart` opens **Apple Maps** on iOS.
- **APNs Server Payload:** `functions/index.js` includes full `apns` headers (`apns-priority: 10`, `sound: ad_chime.wav`, `badge`, `mutable-content`, `category: CALL_CATEGORY`, `interruption-level: time-sensitive`).

---

## 2. Remaining External Requirements (Apple Developer & macOS)

You need:
1. **Apple Developer Program Membership** ($99/year) at https://developer.apple.com.
2. **Registered Employee iPhone UDIDs** (8–10 devices).
3. **Apple Distribution Certificate** (`.p12` + password).
4. **Ad Hoc Provisioning Profile** (`.mobileprovision`) bound to App ID `connect.araneaden.com` (with **Push Notifications** enabled) and containing all registered employee UDIDs.
5. **APNs Authentication Key (`.p8`)** uploaded to **Firebase Console → Project Settings → Cloud Messaging → Apple app configuration** (along with Key ID & Team ID).
6. **macOS + Xcode** (either a Mac, **Codemagic**, or **GitHub Actions `macos-latest`**) to run `pod install`, link `GoogleService-Info.plist` + `Runner.entitlements` in Xcode (or automated step), and archive the signed `.ipa`.
7. **Firebase Blaze Plan** to deploy `functions/index.js` so server-side FCM/APNs pushes fire when apps are backgrounded or terminated.

---

## 3. Collecting Employee iPhone UDIDs

1. Have each employee connect their iPhone to a Mac (Finder → select iPhone → click serial number line until **UDID** appears) or visit a trusted UDID lookup profile from Safari.
2. Collect each 25-character UDID (e.g., `00008110-001A2B3C4D5E6F00`).
3. Add each device in **Apple Developer → Certificates, Identifiers & Profiles → Devices**.
4. Regenerate and re-download the **Ad Hoc Provisioning Profile** whenever a new employee phone is added.

---

## 4. APNs & PushKit/CallKit VoIP Notes (Incoming Calls)

- Standard FCM/APNs alerts work reliably for tasks, deadlines, messages, events, and account notices once the **`.p8` APNs key** is uploaded to Firebase Console and Cloud Functions are deployed.
- **Important for locked/terminated iPhone incoming calls:** Apple does **not** allow ordinary FCM alert pushes to show the native full-screen CallKit ringing UI. When building on macOS/Xcode, add **`flutter_callkit_incoming`** (or native Swift **PushKit** `PKPushRegistry` + **CallKit** `CXProvider`) and send VoIP pushes using a **VoIP Services Certificate** from Apple Developer. (Background `voip` mode is already declared in `Info.plist`.)

---

## 5. Building the Signed Ad Hoc `.ipa` (macOS / Xcode)

```bash
cd aranea_connect_flutter
flutter pub get
cd ios && pod install && cd ..

# Open Runner.xcworkspace in Xcode:
# 1. Verify Bundle Identifier = connect.araneaden.com
# 2. Ensure Runner/GoogleService-Info.plist is added to target Runner
# 3. Enable Signing & Capabilities -> Push Notifications (links Runner.entitlements)
# 4. Select your Team + Ad Hoc Provisioning Profile
# 5. Build IPA:
flutter build ipa --release --export-method=ad-hoc \
  --dart-define=VIDEOSDK_API_KEY=<YOUR_KEY> \
  --dart-define=VIDEOSDK_TOKEN_ENDPOINT=<YOUR_CLOUD_FUNCTION_URL>
```

---

## 6. Hosting & Enabling the Website Download Button

1. Upload the signed `Aranea-Den-Connect-v1.0.0.ipa` over **HTTPS** (e.g., GitHub Release on `araneadenindia/araneadenindia` or Firebase/Cloudflare R2 storage).
2. Copy `public/ios/manifest.plist.template` → `public/ios/manifest.plist` and replace `https://REPLACE_WITH_HTTPS_URL/Aranea-Den-Connect-v1.0.0.ipa` with the real HTTPS `.ipa` URL.
3. Edit `src/pages/AdConnectPage/AdConnectPage.tsx`:
   - Set `const IOS_RELEASE_READY = true;`
   - Set `const IOS_MANIFEST_URL = 'https://www.araneaden.com/ios/manifest.plist';`
   - Set `const IOS_SIZE = '<REAL_IPA_SIZE> MB';`
4. Push & redeploy Vercel. The **Install for iPhone** button will then launch:
   `itms-services://?action=download-manifest&url=https://www.araneaden.com/ios/manifest.plist`

---

## 7. Security Note on `GoogleService-Info.plist`

`aranea_connect_flutter/` is excluded from git in `.gitignore`. Keep distribution certificates (`.p12`), provisioning profiles (`.mobileprovision`), and APNs `.p8` keys strictly outside source control (store them in GitHub/Codemagic encrypted Secrets only).
