# FoodWise — Smart Retail Inventory, Expiry Monitoring & Food Waste Reduction

FoodWise is a full-stack bilingual (**English** and **Kannada / ಕನ್ನಡ**) retail inventory and expiry-management application built with React, TypeScript, Tailwind CSS, and Firebase (Authentication + Cloud Firestore). It helps small shopkeepers and grocery stores track product batches, prevent avoidable wastage through First-Expired-First-Out (FEFO) workflows, receive timely expiry alerts, analyze financial losses, and make evidence-based purchasing decisions.

---

## Core Features (Phases 1–7)

1. **Foundation & Bilingual Localization**
   - Responsive desktop sidebar and mobile drawer navigation.
   - Instant English (`en`) and Kannada (`kn`) language switching synchronized to the user's Firestore profile and `localStorage`, with localized Indian Rupee (`₹` / `INR`) and date formatting (`Asia/Kolkata`).

2. **Authentication & Isolated Shop Workspaces**
   - Firebase Email/Password authentication, Google Sign-In, password reset, and guided Shop Onboarding.
   - Isolated shop records backed by role-based membership (`/shops/{shopId}/members/{uid}`).

3. **Product Catalog & Independent Batch Tracking**
   - Full CRUD for products and independent inventory batches (`purchaseDate`, `expiryDate`, `batchNumber`, `quantityReceived`, `quantityRemaining`, `purchasePrice`, `sellingPrice`, `supplier`).
   - Built-in barcode scanner modal (native `BarcodeDetector` when supported by the browser, with manual barcode entry fallback) and duplicate barcode detection.
   - Safe deletion/archiving guards preventing deletion of products or batches with remaining stock.

4. **Atomic Stock Operations & FEFO Movement Tracking**
   - Six movement types: **Sale** (single-batch or automatic multi-batch FEFO allocation), **Damaged / Spoiled**, **Expired Removal**, **Supplier Return**, **Customer Return** (with disposition: restock, damaged/unsellable, or quarantine), and **Stock Adjustment** (owner-only).
   - Server-enforced atomic Firestore transactions coupling batch quantity updates with an immutable `stockMovements` audit trail and idempotency keys.
   - Hard expired-batch sale protection requiring explicit owner authorization and audit reason.

5. **Expiry Monitoring & Smart Notification Center**
   - Dedicated **Expiry Monitor** categorizing live stock into *Expired*, *Expiring Today*, *Expiring Soon*, and *Fresh*, with configurable warning periods.
   - Real-time **Notification Center** generating idempotent deduplicated alerts (`expired`, `expiry_today`, `expiry_1_day`, `expiry_3_days`, `expiry_5_days`) with batch metadata, estimated financial loss, unread counters across navigation badges, and Settings preferences.

6. **Analytics & Wastage Insights**
   - Live summary KPIs derived directly from Firestore records (total products, active units, active batches, expired stock, expiring-soon units, total recorded wastage, estimated wastage loss, and wastage percentage).
   - Interactive charts for inventory status breakdown, wastage trends over time (units & INR loss), top loss-making products, category-level losses, and movement distribution.
   - Printable report support (`window.print()`).

7. **Smart Purchasing Recommendations**
   - Evidence-based purchasing advice (`restock_suggested`, `purchase_cautiously`, `at_risk`, `overstocked`, `insufficient_data`) computed from actual completed batch history, wastage rates, stock movements, and current sellable stock, with clear explanations and suggested reorder quantities.
   - Presentation demo items (such as `Amul Taaza Milk (Demo)`) are automatically excluded from purchasing recommendation scoring while remaining visible across Inventory, Expiry Monitor, Notifications, Dashboard, and Analytics.

---

## Tech Stack

- **Frontend**: React 19, TypeScript 7, React Router 7, Tailwind CSS v4, Lucide React
- **Backend / Database**: Firebase Authentication & Cloud Firestore (`firebase` v13)
- **Build & Tooling**: Vite 8, ESLint Security Rules plugin (`@firebase/eslint-plugin-security-rules`), `tsx`

---

## Project Architecture

```text
├── firebase-blueprint.json       # Firestore entity schemas & collection documentation
├── firestore.rules               # Hardened role-based & schema-validated security rules
├── firebase-applet-config.json   # Provisioned Firebase project & database configuration
├── .env.example                  # Environment variable template (no secrets committed)
└── src/
    ├── config/firebase.ts        # Firebase initialization, optional App Check, connectivity check
    ├── context/AuthContext.tsx   # Auth state, shop membership loading, language sync
    ├── i18n/                     # English (en.ts) & Kannada (kn.ts) translation dictionaries
    ├── services/                 # Firestore data & transaction services (auth/shop, inventory, movements, notifications)
    ├── utils/                    # Calendar-date expiry classification, FEFO, analytics, recommendations, validation + tests
    ├── components/               # Layout shell, modals, barcode scanner, charts, recommendations UI, common states
    └── pages/                    # Dashboard, Inventory, Product Details, Expiry Monitor, Stock History, Notifications, Insights, Settings, Auth
```

---

## Environment Setup & Configuration

1. Copy `.env.example` to `.env` if providing custom credentials via Vite environment variables (when `VITE_FIREBASE_*` values are omitted, the app falls back to `firebase-applet-config.json`):

```env
VITE_FIREBASE_API_KEY=""
VITE_FIREBASE_AUTH_DOMAIN=""
VITE_FIREBASE_PROJECT_ID=""
VITE_FIREBASE_STORAGE_BUCKET=""
VITE_FIREBASE_MESSAGING_SENDER_ID=""
VITE_FIREBASE_APP_ID=""
VITE_FIREBASE_DATABASE_ID="(default)"

# Optional
VITE_FIREBASE_VAPID_KEY=""
VITE_FIREBASE_APP_CHECK_SITE_KEY=""
```

2. Ensure Firebase Console has:
   - **Email/Password** and **Google** sign-in providers enabled under *Authentication → Sign-in method*.
   - **Cloud Firestore** provisioned matching the configured `firestoreDatabaseId`.
   - Security rules deployed from `firestore.rules`.

---

## Local Development, Testing & Build Commands

Install dependencies:
```bash
npm install
```

Run local development server (port `3000`):
```bash
npm run dev
```

Type-check (`tsc --noEmit`):
```bash
npm run lint
```

Validate Firestore security rules:
```bash
npx eslint firestore.rules
```

Run unit test suites (`tsx`):
```bash
npx tsx src/utils/validation.test.ts
npx tsx src/utils/barcodeLookup.test.ts
npx tsx src/utils/expiryMonitor.test.ts
npx tsx src/utils/stockMovements.test.ts
npx tsx src/utils/notifications.test.ts
npx tsx src/utils/analytics.test.ts
npx tsx src/utils/recommendations.test.ts
```

Build for production:
```bash
npm run build
```

Preview production build locally:
```bash
npm run preview
```

---

## Android App (Capacitor) Build & Installation Guide

FoodWise is packaged as a standalone native Android application (`com.foodwise.inventory`) using Capacitor in the `android/` directory.

1. **Run FoodWise as a web application**:
   ```bash
   npm install
   npm run dev
   ```
2. **Build the frontend**:
   ```bash
   npm run build
   ```
3. **Synchronize the frontend with Capacitor**:
   ```bash
   npx cap sync android
   # Or run both build + sync in one step:
   npm run cap:sync
   ```
4. **Open the Android project in Android Studio**:
   ```bash
   npx cap open android
   # Or via npm script:
   npm run cap:open
   ```
5. **Build a debug APK** (requires Android Studio / Android SDK + JDK 21):
   - **Using CLI (Gradle)**:
     ```bash
     cd android
     ./gradlew :app:assembleDebug
     ```
     Output APK location: `android/app/build/outputs/apk/debug/app-debug.apk`
   - **Using Android Studio**: Select **Build → Build Bundle(s) / APK(s) → Build APK(s)**.
   - **Using GitHub Actions**: Pushing to `main` automatically runs `.github/workflows/build-apk.yml`, builds `app-debug.apk`, uploads the `app-debug-apk` artifact, and publishes the latest release asset.
6. **Install the APK on an Android phone**:
   - **Via USB (ADB)**: Connect your phone with USB Debugging enabled and run:
     ```bash
     adb install -r android/app/build/outputs/apk/debug/app-debug.apk
     ```
   - **Direct APK download / transfer**: Copy `app-debug.apk` to your Android phone (or download it from your GitHub Release), open the file, and allow installation from that source when prompted.
7. **Update the Android app after frontend changes**:
   ```bash
   npm run cap:sync
   ```
   Then rebuild the APK in Android Studio or via `./gradlew :app:assembleDebug`.

---

## Deployment Checklist

1. Confirm all environment variables / `firebase-applet-config.json` values match your target Firebase project.
2. Deploy `firestore.rules` to your Firestore database (`firebase deploy --only firestore:rules` or via AI Studio deployment).
3. Run `npm run lint`, `npx eslint firestore.rules`, all unit tests, and `npm run build`.
4. Deploy the `dist/` bundle to Firebase Hosting or your static hosting target with SPA fallback rewrites to `/index.html`, or build the Android APK via Capacitor.
5. Optionally configure `VITE_FIREBASE_APP_CHECK_SITE_KEY` (reCAPTCHA v3) and `VITE_FIREBASE_VAPID_KEY` for production App Check and browser push tokens.

---

## Known Limitations

- **Client-Triggered Automated Alerts**: Daily expiry notifications are generated idempotently when an authenticated user loads or uses the app rather than via server-side scheduled Cloud Functions.
- **Browser / WebView Barcode Scanning**: Live camera barcode detection uses the WebView's `BarcodeDetector` API when supported; unsupported devices automatically show the manual barcode entry input (and Open Food Facts lookup still works for manually typed barcodes).
- **Google Sign-In in Native Android WebView**: Email/Password sign-in, account registration, password reset, and Cloud Firestore work natively in the Android app; Google OAuth pop-ups (`signInWithPopup`) are blocked by Google inside embedded WebViews unless native Google Sign-In credentials are configured separately.
- **Shop Staff Invites**: Firestore rules support multi-member roles (`owner`, `manager`, `staff`), while the UI currently focuses on single-owner shop onboarding and profile management.
