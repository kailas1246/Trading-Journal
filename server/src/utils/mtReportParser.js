/**
 * Parses exported MetaTrader 4 HTML statements and MetaTrader 5 CSV/TSV history reports.
 * Filters out deposits, withdrawals, balance adjustments, and cancelled pending orders.
 */

const parseMtDate = (raw = '') => {
  const cleaned = String(raw).trim();
  if (!cleaned) return null;
  // Convert MT4/MT5 format "2025.03.14 10:32:00" -> ISO "2025-03-14T10:32:00Z"
  const normalized = cleaned.replace(/^(\d{4})\.(\d{2})\.(\d{2})\s+/, '$1-$2-$3T');
  const withTz = /Z|[+-]\d{2}:?\d{2}$/.test(normalized) ? normalized : `${normalized}Z`;
  const dt = new Date(withTz);
  return Number.isNaN(dt.getTime()) ? null : dt;
};

const parseNumber = (raw) => {
  if (raw === null || raw === undefined || raw === '') return 0;
  // Remove spaces (MT4/MT5 uses spaces as thousand separators like "1 250.50")
  const cleaned = String(raw).replace(/\s+/g, '').replace(/,/g, '');
  const num = Number(cleaned);
  return Number.isFinite(num) ? num : 0;
};

const normalizeDirection = (rawType = '') => {
  const t = String(rawType).trim().toLowerCase();
  if (t === 'buy' || t === '0' || t === 'long') return 'BUY';
  if (t === 'sell' || t === '1' || t === 'short') return 'SELL';
  return null;
};

const stripHtmlTags = (html = '') =>
  html
    .replace(/<[^>]*>/g, '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .trim();

/**
 * Parse MT4 HTML Statement (.htm / .html)
 * Standard Closed Transactions columns:
 * [0] Ticket, [1] Open Time, [2] Type, [3] Size, [4] Item (Symbol),
 * [5] Open Price, [6] S/L, [7] T/P, [8] Close Time, [9] Close Price,
 * [10] Commission, [11] Taxes, [12] Swap, [13] Profit
 */
export const parseMt4HtmlReport = (htmlText) => {
  const trades = [];
  const rowRegex = /<tr[^>]*>([\s\S]*?)<\/tr>/gi;
  const cellRegex = /<td[^>]*>([\s\S]*?)<\/td>/gi;

  let rowMatch;
  while ((rowMatch = rowRegex.exec(htmlText)) !== null) {
    const rowHtml = rowMatch[1];
    const cells = [];
    let cellMatch;
    while ((cellMatch = cellRegex.exec(rowHtml)) !== null) {
      cells.push(stripHtmlTags(cellMatch[1]));
    }

    if (cells.length < 13) continue;

    const ticket = cells[0];
    if (!/^\d+$/.test(ticket)) continue;

    const direction = normalizeDirection(cells[2]);
    if (!direction) continue; // Skips "balance", "credit", "buy limit", etc.

    const entryDate = parseMtDate(cells[1]);
    const exitDate = parseMtDate(cells[8]);
    const lotSize = parseNumber(cells[3]);
    const symbol = cells[4].toUpperCase().replace(/[^A-Z0-9._-]/g, '');
    const entryPrice = parseNumber(cells[5]);
    const stopLoss = parseNumber(cells[6]) || null;
    const takeProfit = parseNumber(cells[7]) || null;
    const exitPrice = parseNumber(cells[9]);

    // Some MT4 statements have 14 columns (with Taxes), some have 13 (without Taxes)
    const hasTaxes = cells.length >= 14;
    const commission = parseNumber(cells[10]);
    const swap = parseNumber(hasTaxes ? cells[12] : cells[11]);
    const grossPnL = parseNumber(hasTaxes ? cells[13] : cells[12]);

    if (!entryDate || !symbol || lotSize <= 0 || entryPrice <= 0) continue;

    trades.push({
      mtTicketId: ticket,
      symbol,
      direction,
      lotSize,
      entryDate,
      exitDate: exitDate || entryDate,
      entryPrice,
      exitPrice: exitPrice > 0 ? exitPrice : null,
      stopLoss,
      takeProfit,
      commission,
      swap,
      grossPnL,
      status: exitDate ? 'CLOSED' : 'OPEN',
    });
  }

  return trades;
};

/**
 * Split a CSV/TSV line respecting double-quoted values.
 */
const splitDelimitedLine = (line, delimiter) => {
  const result = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      inQuotes = !inQuotes;
    } else if (ch === delimiter && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
};

/**
 * Parse MT5 CSV / TSV History Report (.csv, .tsv, .txt)
 * Supports standard MT5 Positions export & generic journal CSV columns.
 */
export const parseMt5CsvReport = (csvText) => {
  const lines = csvText
    .replace(/^﻿/, '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  if (lines.length < 2) return [];

  // Detect delimiter from header line
  let headerIdx = -1;
  let delimiter = ',';

  for (let i = 0; i < Math.min(lines.length, 25); i += 1) {
    const lower = lines[i].toLowerCase();
    if (lower.includes('symbol') && (lower.includes('profit') || lower.includes('volume') || lower.includes('lots'))) {
      headerIdx = i;
      if (lines[i].includes('	')) delimiter = '	';
      else if (lines[i].includes(';') && !lines[i].includes(',')) delimiter = ';';
      else delimiter = ',';
      break;
    }
  }

  if (headerIdx === -1) return [];

  const rawHeaders = splitDelimitedLine(lines[headerIdx], delimiter).map((h) =>
    h.toLowerCase().replace(/[^a-z0-9]/g, '')
  );

  // Locate column indices (MT5 Positions exports often have duplicate "time" & "price" headers for open/close)
  const findCol = (candidates, occurrence = 0) => {
    let seen = 0;
    for (let i = 0; i < rawHeaders.length; i += 1) {
      if (candidates.includes(rawHeaders[i])) {
        if (seen === occurrence) return i;
        seen += 1;
      }
    }
    return -1;
  };

  const idxTicket = findCol(['position', 'ticket', 'order', 'deal', 'id']);
  const idxSymbol = findCol(['symbol', 'item', 'pair']);
  const idxType = findCol(['type', 'direction', 'side']);
  const idxVolume = findCol(['volume', 'lots', 'lotsize', 'size', 'qty']);
  const idxOpenTime = findCol(['opentime', 'entrydate', 'time'], 0);
  const idxCloseTime = findCol(['closetime', 'exitdate'], 0) !== -1
    ? findCol(['closetime', 'exitdate'], 0)
    : findCol(['time'], 1);
  const idxOpenPrice = findCol(['openprice', 'entryprice', 'price'], 0);
  const idxClosePrice = findCol(['closeprice', 'exitprice'], 0) !== -1
    ? findCol(['closeprice', 'exitprice'], 0)
    : findCol(['price'], 1);
  const idxSL = findCol(['sl', 'stoploss']);
  const idxTP = findCol(['tp', 'takeprofit']);
  const idxCommission = findCol(['commission', 'commissions', 'fee', 'fees']);
  const idxSwap = findCol(['swap', 'swaps']);
  const idxProfit = findCol(['profit', 'grosspnl', 'pnl', 'netpnl']);

  const trades = [];

  for (let i = headerIdx + 1; i < lines.length; i += 1) {
    const cols = splitDelimitedLine(lines[i], delimiter);
    if (cols.length < 5) continue;

    const direction = normalizeDirection(idxType >= 0 ? cols[idxType] : '');
    if (!direction) continue;

    const symbol = (idxSymbol >= 0 ? cols[idxSymbol] : '').toUpperCase().replace(/[^A-Z0-9._-]/g, '');
    const lotSize = parseNumber(idxVolume >= 0 ? cols[idxVolume] : 0);
    const entryPrice = parseNumber(idxOpenPrice >= 0 ? cols[idxOpenPrice] : 0);
    const exitPrice = idxClosePrice >= 0 ? parseNumber(cols[idxClosePrice]) : null;
    const entryDate = parseMtDate(idxOpenTime >= 0 ? cols[idxOpenTime] : '');
    const exitDate = parseMtDate(idxCloseTime >= 0 ? cols[idxCloseTime] : '');

    if (!symbol || lotSize <= 0 || entryPrice <= 0 || !entryDate) continue;

    const ticket = idxTicket >= 0 && cols[idxTicket] ? String(cols[idxTicket]).trim() : undefined;

    trades.push({
      mtTicketId: ticket,
      symbol,
      direction,
      lotSize,
      entryDate,
      exitDate: exitDate || entryDate,
      entryPrice,
      exitPrice: exitPrice && exitPrice > 0 ? exitPrice : null,
      stopLoss: idxSL >= 0 ? parseNumber(cols[idxSL]) || null : null,
      takeProfit: idxTP >= 0 ? parseNumber(cols[idxTP]) || null : null,
      commission: idxCommission >= 0 ? parseNumber(cols[idxCommission]) : 0,
      swap: idxSwap >= 0 ? parseNumber(cols[idxSwap]) : 0,
      grossPnL: idxProfit >= 0 ? parseNumber(cols[idxProfit]) : 0,
      status: exitDate ? 'CLOSED' : 'OPEN',
    });
  }

  return trades;
};

/**
 * Auto-detects report format (MT4 HTML vs MT5 CSV/TSV) and parses closed trades.
 */
export const parseMtReport = (buffer, filename = '') => {
  const text = buffer.toString('utf8');
  const lowerName = filename.toLowerCase();
  const looksLikeHtml = lowerName.endsWith('.html') || lowerName.endsWith('.htm') || /<table[\s>]/i.test(text);

  if (looksLikeHtml) {
    return { format: 'MT4_HTML', trades: parseMt4HtmlReport(text) };
  }
  return { format: 'MT5_CSV', trades: parseMt5CsvReport(text) };
};
