//+------------------------------------------------------------------+
//|                                               JournalSyncEA.mq5  |
//|                       Forex Trading Journal & Prop Firm Tracker  |
//|                    Zero-Cost MQL5 WebRequest Auto-Sync Bridge    |
//+------------------------------------------------------------------+
#property copyright "Forex Trading Journal"
#property version   "1.00"
#property strict

input string InpWebhookUrl          = "http://localhost:5000/api/sync/mt-webhook";
input string InpSyncApiKey          = "PASTE_YOUR_SYNC_API_KEY_HERE";
input int    InpHistoryDays         = 30;   // Days of history to sync on startup
input int    InpSnapshotIntervalSec = 60;   // Live equity snapshot interval (seconds)

datetime g_lastSyncTime = 0;

//+------------------------------------------------------------------+
//| Escape JSON special characters                                   |
//+------------------------------------------------------------------+
string JsonEscape(string text)
{
   StringReplace(text, "\\", "\\\\");
   StringReplace(text, """, "\"");
   return text;
}

//+------------------------------------------------------------------+
//| Format MQL datetime as ISO-8601 UTC string                       |
//+------------------------------------------------------------------+
string FormatIsoDate(datetime dt)
{
   MqlDateTime mdt;
   TimeToStruct(dt, mdt);
   return StringFormat("%04d-%02d-%02dT%02d:%02d:%02dZ",
                       mdt.year, mdt.mon, mdt.day, mdt.hour, mdt.min, mdt.sec);
}

//+------------------------------------------------------------------+
//| Send JSON payload to backend webhook                             |
//+------------------------------------------------------------------+
bool PostToWebhook(string jsonPayload)
{
   char postData[];
   char resultData[];
   string resultHeaders = "";

   StringToCharArray(jsonPayload, postData, 0, WHOLE_ARRAY, CP_UTF8);
   // Remove null terminator appended by StringToCharArray
   int len = ArraySize(postData);
   if(len > 0 && postData[len - 1] == 0)
      ArrayResize(postData, len - 1);

   string headers = "Content-Type: application/json
" +
                    "x-sync-api-key: " + InpSyncApiKey + "
";

   ResetLastError();
   int httpCode = WebRequest("POST", InpWebhookUrl, headers, 10000, postData, resultData, resultHeaders);

   if(httpCode == -1)
   {
      int err = GetLastError();
      PrintFormat("[JournalSyncEA] WebRequest failed (Error %d). Ensure URL is whitelisted in Tools -> Options -> Expert Advisors.", err);
      return false;
   }

   if(httpCode >= 200 && httpCode < 300)
   {
      PrintFormat("[JournalSyncEA] Sync succeeded (HTTP %d).", httpCode);
      return true;
   }

   string responseText = CharArrayToString(resultData, 0, WHOLE_ARRAY, CP_UTF8);
   PrintFormat("[JournalSyncEA] Sync failed (HTTP %d): %s", httpCode, responseText);
   return false;
}

//+------------------------------------------------------------------+
//| Build JSON array of closed positions since `fromTime`            |
//+------------------------------------------------------------------+
string BuildClosedTradesJson(datetime fromTime)
{
   datetime toTime = TimeCurrent() + 86400;
   if(!HistorySelect(fromTime, toTime))
      return "[]";

   int totalDeals = HistoryDealsTotal();
   string tradesJson = "[";
   int count = 0;

   for(int i = 0; i < totalDeals; i++)
   {
      ulong dealTicket = HistoryDealGetTicket(i);
      if(dealTicket == 0) continue;

      long entryType = HistoryDealGetInteger(dealTicket, DEAL_ENTRY);
      if(entryType != DEAL_ENTRY_OUT && entryType != DEAL_ENTRY_INOUT)
         continue;

      long dealType = HistoryDealGetInteger(dealTicket, DEAL_TYPE);
      if(dealType != DEAL_TYPE_BUY && dealType != DEAL_TYPE_SELL)
         continue;

      long posId      = HistoryDealGetInteger(dealTicket, DEAL_POSITION_ID);
      string symbol   = HistoryDealGetString(dealTicket, DEAL_SYMBOL);
      double volume   = HistoryDealGetDouble(dealTicket, DEAL_VOLUME);
      double exitPx   = HistoryDealGetDouble(dealTicket, DEAL_PRICE);
      double sl       = HistoryDealGetDouble(dealTicket, DEAL_SL);
      double tp       = HistoryDealGetDouble(dealTicket, DEAL_TP);
      double comm     = HistoryDealGetDouble(dealTicket, DEAL_COMMISSION);
      double swap     = HistoryDealGetDouble(dealTicket, DEAL_SWAP);
      double profit   = HistoryDealGetDouble(dealTicket, DEAL_PROFIT);
      datetime exitDt = (datetime)HistoryDealGetInteger(dealTicket, DEAL_TIME);

      // Default values if entry deal is outside selection window
      datetime entryDt = exitDt;
      double entryPx   = exitPx;
      string direction = (dealType == DEAL_TYPE_SELL) ? "BUY" : "SELL";

      // Look up matching entry deal by Position ID
      if(HistorySelectByPosition(posId))
      {
         int posDeals = HistoryDealsTotal();
         for(int j = 0; j < posDeals; j++)
         {
            ulong pTicket = HistoryDealGetTicket(j);
            if(HistoryDealGetInteger(pTicket, DEAL_ENTRY) == DEAL_ENTRY_IN)
            {
               entryDt = (datetime)HistoryDealGetInteger(pTicket, DEAL_TIME);
               entryPx = HistoryDealGetDouble(pTicket, DEAL_PRICE);
               comm   += HistoryDealGetDouble(pTicket, DEAL_COMMISSION);
               long inType = HistoryDealGetInteger(pTicket, DEAL_TYPE);
               direction = (inType == DEAL_TYPE_BUY) ? "BUY" : "SELL";
               break;
            }
         }
         // Restore full history selection
         HistorySelect(fromTime, toTime);
      }

      if(count > 0) tradesJson += ",";

      string slJson = (sl > 0) ? DoubleToString(sl, 5) : "null";
      string tpJson = (tp > 0) ? DoubleToString(tp, 5) : "null";

      tradesJson += StringFormat(
         "{"mtTicketId":"%I64d","symbol":"%s","direction":"%s","lotSize":%.3f," +
         ""entryDate":"%s","exitDate":"%s","entryPrice":%.5f,"exitPrice":%.5f," +
         ""stopLoss":%s,"takeProfit":%s,"commission":%.2f,"swap":%.2f,"grossPnL":%.2f,"status":"CLOSED"}",
         posId > 0 ? posId : (long)dealTicket,
         JsonEscape(symbol),
         direction,
         volume,
         FormatIsoDate(entryDt),
         FormatIsoDate(exitDt),
         entryPx,
         exitPx,
         slJson,
         tpJson,
         comm,
         swap,
         profit
      );
      count++;
   }

   tradesJson += "]";
   return tradesJson;
}

//+------------------------------------------------------------------+
//| Push account snapshot + optional closed trades                   |
//+------------------------------------------------------------------+
void SyncNow(bool includeTrades, datetime fromTime)
{
   long login       = AccountInfoInteger(ACCOUNT_LOGIN);
   string broker    = AccountInfoString(ACCOUNT_COMPANY);
   string currency  = AccountInfoString(ACCOUNT_CURRENCY);
   double balance   = AccountInfoDouble(ACCOUNT_BALANCE);
   double equity    = AccountInfoDouble(ACCOUNT_EQUITY);
   double floating  = AccountInfoDouble(ACCOUNT_PROFIT);

   string tradesJson = includeTrades ? BuildClosedTradesJson(fromTime) : "[]";

   string payload = StringFormat(
      "{"mtAccountLogin":"%I64d","broker":"%s","platform":"MT5","currency":"%s"," +
      ""accountSnapshot":{"balance":%.2f,"equity":%.2f,"floatingPnL":%.2f},"trades":%s}",
      login,
      JsonEscape(broker),
      JsonEscape(currency),
      balance,
      equity,
      floating,
      tradesJson
   );

   if(PostToWebhook(payload))
   {
      g_lastSyncTime = TimeCurrent();
   }
}

//+------------------------------------------------------------------+
//| Expert initialization                                            |
//+------------------------------------------------------------------+
int OnInit()
{
   if(StringLen(InpSyncApiKey) < 10 || InpSyncApiKey == "PASTE_YOUR_SYNC_API_KEY_HERE")
   {
      Print("[JournalSyncEA] Please set InpSyncApiKey in EA inputs.");
      return(INIT_PARAMETERS_INCORRECT);
   }

   EventSetTimer(MathMax(10, InpSnapshotIntervalSec));
   datetime initialFrom = TimeCurrent() - (InpHistoryDays * 86400);
   SyncNow(true, initialFrom);
   return(INIT_SUCCEEDED);
}

void OnDeinit(const int reason)
{
   EventKillTimer();
}

//+------------------------------------------------------------------+
//| Periodic live equity snapshot for Prop Firm Drawdown Tracker     |
//+------------------------------------------------------------------+
void OnTimer()
{
   SyncNow(false, g_lastSyncTime);
}

//+------------------------------------------------------------------+
//| Trigger immediate trade sync when a position closes              |
//+------------------------------------------------------------------+
void OnTradeTransaction(const MqlTradeTransaction &trans,
                        const MqlTradeRequest &request,
                        const MqlTradeResult &result)
{
   if(trans.type == TRADE_TRANSACTION_DEAL_ADD)
   {
      datetime lookback = (g_lastSyncTime > 0) ? (g_lastSyncTime - 300) : (TimeCurrent() - 86400);
      SyncNow(true, lookback);
   }
}
