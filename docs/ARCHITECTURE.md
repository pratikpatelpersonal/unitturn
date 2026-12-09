# Modera Maintenance: architecture, storage, security, roadmap

## Where photos and videos should live

**Recommendation: private cloud bucket as the capture buffer, SharePoint as the system of record.**

1. The phone uploads each photo/video (resumable, signed upload) to a private bucket (Supabase Storage or Azure Blob). This keeps working on weak signal in basements and garages, and the app gets instant, reliable links.
2. A background worker copies each file into a SharePoint document library using Microsoft Graph with the `Sites.Selected` app permission, limited to ONE site (IT approves once; the app can't see anything else in the tenant). Large videos use Graph upload sessions.
3. The database stores only metadata and the SharePoint `driveItem` id. It never stores the file, and never a permanent public URL. Viewing uses short-lived signed links.
4. Folder layout (same in bucket and SharePoint):
   `Modera Maintenance/Turns/<year>/<unit> <type> <date>/{Tasks|Issues|Thread|Reports}/<file>`; the completion PDF goes in `Reports/`.
5. Keep video light: cap clips at about 60 seconds and 720p on device so a turn doesn't produce gigabytes.

If the company is happy adopting Microsoft sign-in from day one, step 1 can be skipped and the backend writes straight to SharePoint. Either way the app talks to the `MediaStorage` interface in `src/integrations/storage.ts`, so this is a provider swap, not a redesign.

## Completion report and email

- Built now: `src/report.ts` builds a print-ready HTML report (tasks, who/when, proof counts, issue before/after, record summary, SHA-256 fingerprint) and renders it to PDF with `expo-print`. On phones it opens the mail app with the PDF attached (`expo-mail-composer`), falling back to the share sheet.
- The web demo cannot attach files or send mail, so it records the send as "demo".
- Production: a server function sends the PDF automatically when a turn completes, from a shared mailbox via Microsoft Graph `sendMail`, to the recipients configured under Completion reports. The PDF is also filed to SharePoint `Reports/`.

## Entrata (planned, not in the first release)

All access goes through `EntrataClient` in `src/integrations/entrata.ts`. Planned: upcoming move-outs/move-ins create turns; unit and floor-plan details are pulled instead of typed; a finished turn marks the unit make-ready complete and attaches the PDF. Credentials live server-side only. Resident names stay in Entrata; the app stores an opaque reference. Confirm exact endpoints and scopes with Entrata's API documentation and your Entrata contact before building.

## Security: what is built vs. what the backend adds

Built now (client side, no extra cost):
- Role-based permissions on every action; audit trail visible to the whole team.
- Per-unit audit trail (views and changes), plus report sends with a SHA-256 fingerprint.
- Salted password hashes, 5-try lockout, minimum password rules.
- Session token in the phone Keychain/Keystore (`expo-secure-store`), 12-hour expiry.
- Auto-lock after inactivity (default 15 min; Property Manager can change).
- Resident names masked to initials for everyone but the Property Manager; resident name excluded from PDFs by default.

Backend phase (needed before real multi-user use):
- Microsoft Entra ID single sign-on with MFA (staff leave = access revoked centrally).
- Postgres with row-level security by property and role; server-side, append-only audit log.
- Private encrypted storage, signed short-lived links, no public URLs.
- Email sent server-side from a shared mailbox.

Before storing any resident PII (leases, contacts, IDs):
- Field-level encryption for sensitive columns, retention/purge schedule, access logging on every read of resident data, and a written data-handling policy. Prefer keeping PII in Entrata and storing only a reference.

## Honest limits of this build
- Data, accounts and audit are still device-local: the audit trail can be altered by someone with the device. The backend phase fixes that.
- Native camera/video, mail composer and secure store are written for phones but were only exercised in the web build here.
