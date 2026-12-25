# MT4 & MT5 Auto-Sync Expert Advisors

This folder contains zero-cost, self-hosted Expert Advisors for both **MetaTrader 5 (`JournalSyncEA.mq5`)** and **MetaTrader 4 (`JournalSyncEA.mq4`)**. They push closed trades and live floating equity snapshots directly to your backend (`POST /api/sync/mt-webhook`) using MetaTrader's native `WebRequest()` function.

## Installation Steps (MT5 / MT4)

1. **Copy the EA File**
   - In MetaTrader, click **File → Open Data Folder**.
   - For MT5: copy `JournalSyncEA.mq5` into `MQL5/Experts/`.
   - For MT4: copy `JournalSyncEA.mq4` into `MQL4/Experts/`.
   - Open **MetaEditor** (`F4`), open the file, and click **Compile** (`F7`).

2. **Whitelist Your Backend URL**
   - In MetaTrader, open **Tools → Options → Expert Advisors**.
   - Check **Allow WebRequest for listed URL**.
   - Add your backend base URL (e.g., `http://localhost:5000` for local testing, or `https://api.yourdomain.com` in production).

3. **Attach to Any Chart**
   - Drag `JournalSyncEA` onto any open chart (e.g., `EURUSD M15`).
   - Enable **Allow Algo Trading**.
   - In the **Inputs** tab:
     - `InpWebhookUrl`: `http://localhost:5000/api/sync/mt-webhook` (or your live server URL)
     - `InpSyncApiKey`: Paste the `syncApiKey` from your journal account (`GET /api/sync/status`).
     - `InpHistoryDays`: Number of days of past closed trades to sync on startup (default `30`).
     - `InpSnapshotIntervalSec`: How often to send live balance & floating equity updates for Prop Firm drawdown tracking (default `60` seconds).

## Troubleshooting
- **Error 4014 / 4060**: Your backend URL is not added to **Tools → Options → Expert Advisors → Allow WebRequest for listed URL**.
- **HTTP 401**: Double-check that `InpSyncApiKey` matches your user's `syncApiKey` exactly.
