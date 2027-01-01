KTB Police HR - Cloudflare Pages + Google Sheets (existing GAS backend)

FILES
- public/index.html : Frontend hosted on Cloudflare Pages
- functions/api.js  : Cloudflare Pages API proxy
- Code.gs           : Existing Google Apps Script backend + secure JSON RPC endpoint
- wrangler.toml     : Cloudflare Pages project configuration

SETUP
1) In the existing Google Apps Script project, replace Code.gs with this package's Code.gs. Keep existing SHEET_ID and FOLDER_ID unchanged.
2) In Apps Script Project Settings > Script Properties, add:
   Property: CLOUDFLARE_API_KEY
   Value:    (create a long random secret, at least 32 characters)
3) Deploy the Apps Script project as a Web app: Execute as Me; Who has access: Anyone. Deploy a new version and copy the /exec URL.
4) Create a Cloudflare Pages project and upload/deploy the contents of this package (public is the build output directory; keep functions folder at project root).
5) Set Cloudflare Pages environment variables/secrets for Production (and Preview only if needed):
   GAS_WEB_APP_URL = the Apps Script /exec URL
   API_SHARED_SECRET = the exact same value as Script Property CLOUDFLARE_API_KEY
6) Redeploy Cloudflare Pages after setting variables. Open the Cloudflare Pages URL.

IMPORTANT
- Google Sheets ID and Drive folder ID remain unchanged in Code.gs.
- The browser talks only to same-origin /api; the API secret is never sent to the browser.
- Apps Script remains the trusted backend for Sheets, Drive, permissions, sessions and business logic. Cloudflare hosts the UI and proxies API requests.
- Do not set the Apps Script deployment to execute as the visiting user; use Execute as Me so the existing owner-authorized Sheets/Drive operations continue to work.
- The old Apps Script web app URL is no longer the user-facing website; use the Cloudflare Pages URL.
- Run setupSystem() only if this is a new/empty database; do not rerun on an existing live system unless needed.
