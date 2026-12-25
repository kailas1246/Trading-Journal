//+------------------------------------------------------------------+
//|                                               JournalSyncEA.mq4  |
//|                       Forex Trading Journal & Prop Firm Tracker  |
//|                    Zero-Cost MQL4 WebRequest Auto-Sync Bridge    |
//+------------------------------------------------------------------+
#property copyright "Forex Trading Journal"
#property version   "1.00"
#property strict

input string InpWebhookUrl          = "http://localhost:5000/api/sync/mt-webhook";
input string InpSyncApiKey          = "PASTE_YOUR_SYNC_API_KEY_HERE";
input int    InpHistoryDays         = 30;   // Days of history to sync on startup
input int    InpSnapshotIntervalSec = 60;   // Live equity snapshot interval (seconds)

int g_lastHistoryCount = 0;

string JsonEscape(string text)
{
   StringReplace(text, "\\", "\\\\");
   StringReplace(text, """, "\"");
   return text;
}

string FormatIsoDate(datetime dt)
{
   return StringFormat("%04d-%02d-%02dT%02d:%02d:%02dZ",
                       TimeYear(dt), TimeMonth(dt), TimeDay(dt),
                       TimeHour(dt), TimeMinute(dt), TimeSeconds(dt));
}

bool PostToWebhook(string jsonPayload)
{
   char postData[];
   char resultData[];
   string resultHeaders = "";

   StringToCharArray(jsonPayload, postData, 0, WHOLE_ARRAY, CP_UTF8);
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
      PrintFormat("[JournalSyncEA-MT4] WebRequest failed (Error %d). Whitelist URL in Tools -> Options -> Expert Advisors.", GetLastError());
      return false;
   }

   return (httpCode >= 200 && httpCode < 300);
}

string BuildClosedTradesJson(datetime fromTime)
{
   string tradesJson = "[";
   int count = 0;
   int total = OrdersHistoryTotal();

   for(int i = 0; i < total; i++)
   {
      if(!OrderSelect(i, SELECT_BY_POS, MODE_HISTORY)) continue;

      int type = OrderType();
      if(type != OP_BUY && type != OP_SELL) continue;
      if(OrderCloseTime() < fromTime) continue;

      if(count > 0) tradesJson += ",";

      string direction = (type == OP_BUY) ? "BUY" : "SELL";
      string slJson    = (OrderStopLoss() > 0) ? DoubleToString(OrderStopLoss(), 5) : "null";
      string tpJson    = (OrderTakeProfit() > 0) ? DoubleToString(OrderTakeProfit(), 5) : "null";

      tradesJson += StringFormat(
         "{"mtTicketId":"%d","symbol":"%s","direction":"%s","lotSize":%.3f," +
         ""entryDate":"%s","exitDate":"%s","entryPrice":%.5f,"exitPrice":%.5f," +
         ""stopLoss":%s,"takeProfit":%s,"commission":%.2f,"swap":%.2f,"grossPnL":%.2f,"status":"CLOSED"}",
         OrderTicket(),
         JsonEscape(OrderSymbol()),
         direction,
         OrderLots(),
         FormatIsoDate(OrderOpenTime()),
         FormatIsoDate(OrderCloseTime()),
         OrderOpenPrice(),
         OrderClosePrice(),
         slJson,
         tpJson,
         OrderCommission(),
         OrderSwap(),
         OrderProfit()
      );
      count++;
   }

   tradesJson += "]";
   return tradesJson;
}

void SyncNow(bool includeTrades, datetime fromTime)
{
   string tradesJson = includeTrades ? BuildClosedTradesJson(fromTime) : "[]";

   string payload = StringFormat(
      "{"mtAccountLogin":"%d","broker":"%s","platform":"MT4","currency":"%s"," +
      ""accountSnapshot":{"balance":%.2f,"equity":%.2f,"floatingPnL":%.2f},"trades":%s}",
      AccountNumber(),
      JsonEscape(AccountCompany()),
      JsonEscape(AccountCurrency()),
      AccountBalance(),
      AccountEquity(),
      AccountProfit(),
      tradesJson
   );

   PostToWebhook(payload);
}

int OnInit()
{
   if(StringLen(InpSyncApiKey) < 10 || InpSyncApiKey == "PASTE_YOUR_SYNC_API_KEY_HERE")
   {
      Print("[JournalSyncEA-MT4] Please set InpSyncApiKey in EA inputs.");
      return(INIT_PARAMETERS_INCORRECT);
   }

   EventSetTimer(MathMax(10, InpSnapshotIntervalSec));
   g_lastHistoryCount = OrdersHistoryTotal();
   SyncNow(true, TimeCurrent() - (InpHistoryDays * 86400));
   return(INIT_SUCCEEDED);
}

void OnDeinit(const int reason)
{
   EventKillTimer();
}

void OnTimer()
{
   int currentHistory = OrdersHistoryTotal();
   if(currentHistory != g_lastHistoryCount)
   {
      g_lastHistoryCount = currentHistory;
      SyncNow(true, TimeCurrent() - 86400);
   }
   else
   {
      SyncNow(false, TimeCurrent());
   }
}
