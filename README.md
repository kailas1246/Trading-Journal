# Forex Trading Journal & Prop Firm Tracker (MERN + MT4/MT5)

**Complete Production Build (Phases 1–5)**

A full-stack, mobile-first and desktop-optimized Forex Trading Journal with **MongoDB persistence**, **JWT authentication**, **MT4/MT5 automated syncing**, and a dedicated **Prop Firm Challenge & Drawdown Engine**.

## Feature Highlights
- **Authentication & Security**: Login, Register, Forgot Password, `bcryptjs` hashing, JWT Access Tokens + `httpOnly` Refresh Cookies with silent token refresh, and per-user MT4/MT5 Sync API Keys.
- **Responsive Mobile + Desktop UI**: Dark fintech theme by default (plus Light mode toggle), collapsible desktop sidebar, fixed mobile bottom navigation bar with quick-log `+` button, and trade logs that adapt from desktop tables to mobile Forex cards.
- **Forex Analytics Dashboard**: Net P&L, Win Rate, Profit Factor, Expectancy, Avg Win/Loss, Total Pips, Avg R-Multiple, Max Drawdown, Recharts Equity Curve, and breakdowns by Currency Pair, Trading Session (`Asian`, `London`, `Overlap`, `New York`), and Day of Week.
- **Prop Firm Challenge & Drawdown Tracker**: Supports Static, Trailing Balance, and Trailing Equity drawdowns, Daily Loss Limits (realized + floating equity), Profit Target progress bars, Minimum Trading Days, Consistency Rule checks, and live safety badges (`SAFE`, `WARNING`, `BREACHED`, `PASSED`).
- **Interactive Monthly P&L Calendar Heatmap**: Color-coded daily performance grid with click-to-inspect daily trade drilldown.
- **Trade Logging & Playbooks**: Live P&L/Pips/R-Multiple preview modal, Playbook rule-adherence checklists, emotion & tag tracking, screenshot URLs, and filtered CSV export.
- **MT4 / MT5 Auto-Sync**: Zero-cost MQL5 (`JournalSyncEA.mq5`) and MQL4 (`JournalSyncEA.mq4`) WebRequest Expert Advisors, MT4 HTML / MT5 CSV statement importer, and optional MetaApi 24/7 cloud sync service.

## Quick Start

### 1. Configure Environment Variables
```bash
cp server/.env.example server/.env
cp client/.env.example client/.env
```
Edit `server/.env` and set:
- `MONGO_URI` (MongoDB Atlas or local MongoDB connection string)
- `JWT_ACCESS_SECRET` & `JWT_REFRESH_SECRET` (strong random strings)
- `CLIENT_URL=http://localhost:5173`

### 2. Install All Dependencies
```bash
npm run install:all
```

### 3. Run Development Servers
```bash
npm run dev
```
- **Frontend (React + Vite):** http://localhost:5173
- **Backend (Express + MongoDB):** http://localhost:5000/api/health

### 4. Connect MT4 or MT5 (Optional)
1. Register an account in the app and open **MT4/MT5 Sync** (`/sync`).
2. Copy your **Webhook URL** and **Personal Sync API Key**.
3. Follow `mql-ea/README.md` to compile and attach `JournalSyncEA.mq5` (MT5) or `JournalSyncEA.mq4` (MT4) to any chart.
