# Brikama Area Council - Property Rates Management System
## Production Deployment Guide (Google Apps Script & Standalone Web Portal)

This suite contains the complete, production-ready codebase for the **Brikama Area Council (BAC) Property Rates Management System** with **Role-Based Access Control (RBAC)**, live **Google Sheets bidirectional sync**, **Analytics**, **Compact/Detail/Map Ledger Views**, **Inline Record Editing**, **Demand Note PDF/Print**, and **General Tax Receipt (GTR) Generation**.

---

### 1. Project Files Overview (Google Apps Script)

| File | Purpose |
| :--- | :--- |
| `Code.gs` | Server-side Google Apps Script backend (`APP_MANIFEST_CONFIG` for `Africa/Banjul` V8 runtime & Web App config, `doGet`, `doPost`, `authenticateStaff`, `getStaffList`, `saveStaffList`, `assignCollectorZone`, `deleteStaffMember`, `getActivityLogs`, `getBootstrapData`, `getAllZonesData`, `getProperties`, `recordPayment`, `createProperty`, `updateProperty`, `getSettings`, `saveSettings`, `generateDocumentPdfBase64`, `archiveDocumentToDrive`, `authorizeAllServices`, `authorizeDriveAccess`, `getQrCodeDataUrl`, `askGeminiAssistant`, `initializeCouncilSpreadsheet`) using built-in `LockService` (`waitLock(10000)` + `finally`), `CacheService` (240s TTL with invalidation), `PropertiesService` script config (including `GEMINI_API_KEY`), `Utilities` (`Africa/Banjul` timestamps & `getUuid()`), `UrlFetchApp` QR PNG & Gemini API requests, and `DriveApp` PDF archiving into `<Archive Root>/<Year>/<YYYY-MM>/<Zone>`. |
| `Index.html` | Responsive HTML layout with Staff ID/PIN + Password login gate, 3-section navigation (`Analytics`, `Ledger`, Manager-only `Settings` with Staff, Activity Log & Rating Regulations sub-tabs), subtle top async status indicator, dismissible error banner with Retry, Paid/Partial/Pending KPI breakdown, Collection Zone switcher (Manager only), Compact, Detail & interactive Leaflet Map Ledger views, inline Update/Detail/Payment modals, Official Council Invoice & GTR generators with unified **Share** menu (**Print Invoice / Print Receipt**, **Download PDF to Device**, **Save PDF to Drive**), and the floating role-scoped **BAC Assistant** drawer. |
| `Styles.html` | Tailwind styling, Council Ash Charcoal (`#374151`) & Gold (`#d4af37`) theme, tabular financial figures, custom status map pins/popups, subtle invoice emblem watermark, and A4 `@media print` modal-free Invoice / GTR sheets. |
| `JavaScript.html` | Client-side controller (`google.script.run`) managing staff sessions, role guards, real-time search/filtering, Manager zone-scoped Analytics, Compact/Detail/Map toggling, Open Location Code (Plus Code) decoding with Greater Banjul/Brikama short-code recovery, auto-increment Compound IDs, mutually exclusive 1–5/`-` category selectors, Official BAC Invoice & Official Receipt rendering (single assigned statutory valuation tier, Arrears/Current/Settlement breakdown, Date of Payment on receipts), interactive Gemini Assistant chat with quick workflow buttons, Activity Log audit rendering, Staff & Zone assignment CRUD, QR code rendering (with `UrlFetchApp` server fallback), direct PDF device download, and Google Drive PDF archiving. |

---

### 2. Role-Based Access Control (RBAC) & Starter Logins

Both the **Google Apps Script Web App** and the **Standalone React Portal** enforce the same Staff ID / PIN + Password login gate and sync staff accounts directly with the **`Staff`** sheet tab:

#### Roles & Permissions
- **Manager (`manager`) — Administrator:**
  - Full access across **all collection zones** (Jabang, Brusubi, Kerr Serign, Bijilo, Sukuta, plus any newly added tabs).
  - View **Council-wide Analytics** or switch to **individual collection zones independently**, plus the **Zone-by-Zone Comparison Table**.
  - Switch freely between collection zone ledgers, register/edit compounds, import CSVs, and issue Demand Notes/GTR receipts.
  - Exclusive access to **Settings**: create/edit/delete staff accounts, **assign or reassign collectors to specific zones**, review the **Activity Log** (timestamps & responsible staff for all recorded payments and property updates), adjust Rating Regulations (VR / CR / E/L Plot), and access Deployment Codes.
- **Collector (`collector`) — Zone-Locked Officer:**
  - Strictly locked to their single **Assigned Zone**.
  - Can view **Analytics** and **Ledger** (Compact & Detail views) **only for their assigned zone**.
  - Can search taxpayers, inspect details, update compound info, record payments, and print Demand Notes / GTR receipts in their zone.
  - Cannot switch zones, cannot view other collection zones or Council-wide totals, and cannot access **Settings**.

#### Starter Login Credentials (Auto-seeded on first run — change passwords after setup)

| Role | Staff ID | Quick PIN | Password | Assigned Zone |
| :--- | :--- | :--- | :--- | :--- |
| **Manager (Admin)** | `MGR-1001` | `1001` | `manager123` | All Council Zones |
| **Revenue Collector** | `COL-2001` | `2001` | `collector123` | `Jabang` |
| **Revenue Collector** | `COL-2002` | `2002` | `collector123` | `Brusubi` |

> Officers can sign in using **either** their **Staff ID** (e.g., `COL-2001`) **or** their **PIN** (e.g., `2001`), plus their password.

---

### 3. Google Spreadsheet Structure

1. **Collection Zone Ledger Tabs** (e.g., `Jabang`, `Brusubi`, `Kerr Serign`, `Bijilo`, `Sukuta`):
   - **Col A:** `Compound ID` (auto-incremented per zone, e.g., `JB0001`)
   - **Col B:** `Particulars` (Property Owner Name)
   - **Col C:** `Care Of` (Representative / Tenant)
   - **Col D:** `Tel NO` (Telephone)
   - **Col E:** `VR` (Residential category `1–5` or `-`)
   - **Col F:** `CR` (Commercial category `1–5` or `-`)
   - **Col G:** `E/L Plot` (Estate / Lease Plot `1–5` or `-`)
   - **Col H:** `Google Plus Code`
   - **Col I:** `Invoice Date`
   - **Col J:** `Arrears Duration` (e.g., `2020-2026`)
   - **Col K:** `Arrears Amount` (GMD)
   - **Col L:** `2026` (Current Year Rate GMD)
   - **Col M:** `Total Amount` (Formula: Arrears + 2026)
   - **Col N:** `Amount Paid` (GMD)
   - **Col O:** `Paid Date`
   - **Col P:** `GTR NO` (9-digit receipt number)
   - **Col Q:** `Balance` (GMD)
   - **Col R:** `Status` (`Paid`, `Partial`, `Pending`)
   - **Col S:** `Notes` (stored in backend Google Sheet only)
2. **`Staff` Tab (Auto-created — supports creating users directly in the Sheet):**
   - Columns: `ID` | `Staff ID` | `PIN` | `Full Name` | `Role` (`manager` / `collector`) | `Assigned Zone` | `Password Hash` | `Active` (`TRUE` / `FALSE`) | `Created At` | `Last Login`
   - **How to create a user in the backend Google Sheet:** Add a new row in the `Staff` tab:
     - **Col A (`ID`):** Optional (leave blank or enter e.g. `staff-col-2003`)
     - **Col B (`Staff ID`):** Login ID, e.g. `COL-2003`
     - **Col C (`PIN`):** Short numeric PIN, e.g. `2003`
     - **Col D (`Full Name`):** Officer's full name, e.g. `Lamin Camara`
     - **Col E (`Role`):** `collector` or `manager`
     - **Col F (`Assigned Zone`):** Exact collection zone tab name (e.g. `Kerr Serign`) or `ALL` for managers
     - **Col G (`Password Hash`):** Type the user's plain-text password directly (e.g. `pass123`) — both the Web Portal and Apps Script automatically accept it (as well as SHA-256 hashes)
     - **Col H (`Active`):** `TRUE`
     - **Col I (`Created At`):** e.g. `2026-11-19`
3. **`Settings`, `PaymentLogs` & `ActivityLogs` Tabs (Auto-created):**
   - Stores Statutory Rating Regulations (`Minimum Valuation = GMD 500,000`, `VR Multiplier = 0.004 -> GMD 2,000`, `CR Multiplier = 0.010 -> GMD 5,000`, `E/L Plot = GMD 400` fixed without minimum valuation or percentage, `Fiscal Year`, `Demand Note Due Date`, `Council P.O. Box`, `GTR Counter`), immutable payment audit logs, and Manager **Activity Log** records (payments recorded and compound updates/additions with timestamps and responsible staff).

---

### 4. Option A: Deploy as a Google Apps Script Web App

1. Open your **BAC Google Spreadsheet** and click **Extensions** &rarr; **Apps Script**.
2. Rename the project to **`BAC Property Rates System`**.
3. Replace `Code.gs` with the full contents of **`Code.gs`**.
4. Click **+** next to *Files* &rarr; **HTML** and create three HTML files (without `.html` suffix):
   - **`Index`** &larr; paste **`Index.html`**
   - **`Styles`** &larr; paste **`Styles.html`**
   - **`JavaScript`** &larr; paste **`JavaScript.html`**
5. Save (`Ctrl+S` / `Cmd+S`). All manifest defaults (`Africa/Banjul` timezone, V8 runtime, and Sheets/Drive/External Request service references) are included inside **`Code.gs`**. If you previously enabled a custom `appsscript.json` with `oauthScopes`, ensure `"https://www.googleapis.com/auth/script.external_request"` is included or remove `oauthScopes` so Apps Script auto-detects scopes from `Code.gs`.
6. **Enable the Floating Gemini Ledger Assistant (Recommended):** In Apps Script **Project Settings** &rarr; **Script Properties** &rarr; **Add script property**, set Property **`GEMINI_API_KEY`** to your Google AI Gemini API key.
7. In the top toolbar dropdown, select **`authorizeAllServices`** (or **`initializeCouncilSpreadsheet`** for a fresh sheet) and click **Run** &rarr; **Review permissions** &rarr; **Allow** so Google Sheets, Google Drive (`https://www.googleapis.com/auth/drive`), and External Request / Gemini API (`https://www.googleapis.com/auth/script.external_request`) permissions are all authorized together.
8. Click **Deploy** &rarr; **New deployment** (or **Manage deployments** &rarr; **Edit** &rarr; **New version** to update an existing URL):
   - **Type:** `Web app`
   - **Execute as:** `Me (your Google account)`
   - **Who has access:** `Anyone`
9. Click **Deploy** and open the generated `/exec` Web App URL.

---

### 5. Option B: Deploy the Standalone React Web Portal

If hosting the React/Vite portal independently (Firebase Hosting, Vercel, Netlify, Cloud Run, or Nginx):

1. Install dependencies & build production bundle:
   ```bash
   npm install
   npm run build
   ```
2. Deploy the generated `dist/` folder to your static host or Node web server.
3. Ensure your **Google Cloud OAuth Client** (`VITE_GOOGLE_CLIENT_ID` / Google Sheets setup) includes your production domain under **Authorized JavaScript Origins** so managers can authorize live Google Sheets sync.
4. Keep your deployed Google Apps Script `/exec` URL configured in **Settings &rarr; Deployment &amp; Sync** for seamless fallback sync.
