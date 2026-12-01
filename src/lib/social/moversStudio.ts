import type { FundFromDB, PublicStock, YieldSnapshot } from "@/lib/api";
import { getFundManagerLogoUrl } from "@/lib/fundBranding";
import { isUnitPriceFund } from "@/lib/fundUtils";
import { getStockLogoUrl } from "@/lib/stockBranding";
import type { StockExchangeCode, StockHistoryPoint } from "@/lib/stockCache";
import { EAST_AFRICAN_MARKETS } from "@/lib/stockExchangeSelection";

export type MoversAssetType = "stocks" | "mmfs";
export type MoversLayoutMode = "carousel" | "combined";
export type MoversAspectRatio = "4:5" | "1:1" | "9:16";
export type MoversTheme = "light" | "dark";
export type MoversCardStyle = "glass" | "solid";
export type MoversSlideKind = "gainers" | "losers" | "combined";
export type MmfCurrencyFilter = "KES" | "USD" | "ALL";
export type MmfRankingMode = "movers" | "top_yields";

export interface MoversDimensions {
  width: number;
  height: number;
  label: string;
}

export const MOVERS_DIMENSIONS: Record<MoversAspectRatio, MoversDimensions> = {
  "4:5": { width: 1080, height: 1350, label: "1080 × 1350" },
  "1:1": { width: 1080, height: 1080, label: "1080 × 1080" },
  "9:16": { width: 1080, height: 1920, label: "1080 × 1920" },
};

export interface MoversItem {
  id: string;
  primaryLabel: string;
  secondaryLabel: string;
  avatarCode: string;
  avatarBg: string;
  logoUrl: string | null;
  valueText: string;
  deltaText: string;
  deltaValue: number;
  isPositive: boolean;
  isFlat: boolean;
  metaLeft: string;
  metaRight: string;
  tagLabel: string;
  sparklinePoints: number[];
}

export interface MoversSelectionResult {
  gainers: MoversItem[];
  losers: MoversItem[];
  totalGainersAvailable: number;
  totalLosersAvailable: number;
  isFallbackTopYields: boolean;
}

const AVATAR_PALETTE = [
  "#2563eb",
  "#7c3aed",
  "#db2777",
  "#4f46e5",
  "#e11d48",
  "#d97706",
  "#059669",
  "#0891b2",
];

export function deterministicAvatarColor(seed: string): string {
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = seed.charCodeAt(i) + ((hash << 5) - hash);
  }
  return AVATAR_PALETTE[Math.abs(hash) % AVATAR_PALETTE.length];
}

export function formatStockNumber(n: number, decimals = 2): string {
  return n.toLocaleString("en-KE", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

export function formatStockVolume(v: number): string {
  if (!Number.isFinite(v) || v <= 0) return "0";
  if (v >= 1_000_000) return `${(v / 1_000_000).toFixed(1)}M`;
  if (v >= 1_000) return `${(v / 1_000).toFixed(0)}K`;
  return String(Math.round(v));
}

export function formatStockMarketCap(mc: number | null, currencyCode = "KES"): string {
  if (mc == null || !Number.isFinite(mc) || mc <= 0) return "—";
  if (mc >= 1e12) return `${currencyCode} ${(mc / 1e12).toFixed(1)}T`;
  if (mc >= 1e9) return `${currencyCode} ${(mc / 1e9).toFixed(1)}B`;
  if (mc >= 1e6) return `${currencyCode} ${(mc / 1e6).toFixed(0)}M`;
  return `${currencyCode} ${mc.toLocaleString("en-KE")}`;
}

export function formatFundYieldValue(fund: FundFromDB): string {
  if (isUnitPriceFund(fund)) {
    return `KES ${fund.annual_yield.toFixed(2)} NAV`;
  }
  if (fund.yield_unit === "USD") {
    return `${fund.annual_yield.toFixed(2)}% USD`;
  }
  return `${fund.annual_yield.toFixed(2)}%`;
}

function buildStockSparkline(
  history: StockHistoryPoint[] | undefined,
  currentPrice: number,
  dayChange: number,
): number[] {
  const clean = (history || [])
    .filter((p) => Number.isFinite(p.price) && p.price > 0)
    .sort((a, b) => a.snapshot_date.localeCompare(b.snapshot_date))
    .map((p) => p.price);

  if (Number.isFinite(currentPrice) && currentPrice > 0) {
    if (clean.length === 0) {
      const prev = currentPrice - dayChange;
      if (Number.isFinite(prev) && prev > 0) {
        return [prev, currentPrice];
      }
      return [];
    }
    if (Math.abs(clean[clean.length - 1] - currentPrice) > 0.001) {
      clean.push(currentPrice);
    }
  }

  return clean.slice(-10);
}

function buildFundSparkline(
  history: YieldSnapshot[] | undefined,
  currentYield: number,
  prevSnapshotYield?: number,
): number[] {
  const clean = (history || [])
    .filter((d) => Number.isFinite(d.annual_yield) && d.annual_yield > 0)
    .sort((a, b) => a.snapshot_date.localeCompare(b.snapshot_date))
    .map((d) => d.annual_yield);

  if (Number.isFinite(currentYield) && currentYield > 0) {
    if (clean.length === 0) {
      if (prevSnapshotYield != null && Number.isFinite(prevSnapshotYield) && prevSnapshotYield > 0) {
        return [prevSnapshotYield, currentYield];
      }
      return [];
    }
    if (Math.abs(clean[clean.length - 1] - currentYield) > 0.001) {
      clean.push(currentYield);
    }
  }

  return clean.slice(-10);
}

function mapStockToItem(
  stock: PublicStock,
  historyByStock: Record<string, StockHistoryPoint[]>,
): MoversItem {
  const ticker = (stock.exchange_ticker || stock.symbol || "").trim();
  const currency = stock.currency || "KES";
  const pct = Number(stock.day_change_percent) || 0;
  const isFlat = Math.abs(pct) < 0.0001;
  const isPositive = pct > 0;
  const sign = isPositive ? "+" : "";

  return {
    id: stock.id,
    primaryLabel: ticker || stock.name,
    secondaryLabel: stock.name,
    avatarCode: (ticker || stock.symbol || "ST").slice(0, 4).toUpperCase(),
    avatarBg: deterministicAvatarColor(ticker || stock.name),
    logoUrl: getStockLogoUrl(stock.symbol, stock.logo_url, stock.name) || null,
    valueText: `${currency} ${formatStockNumber(Number(stock.price) || 0)}`,
    deltaText: isFlat ? "0.00%" : `${sign}${pct.toFixed(2)}%`,
    deltaValue: pct,
    isPositive,
    isFlat,
    metaLeft: `Vol ${formatStockVolume(Number(stock.volume) || 0)}`,
    metaRight: `Cap ${formatStockMarketCap(stock.market_cap, currency)}`,
    tagLabel: stock.sector || "General",
    sparklinePoints: buildStockSparkline(
      historyByStock[stock.id],
      Number(stock.price) || 0,
      Number(stock.day_change) || 0,
    ),
  };
}

function mapFundToItem(
  fund: FundFromDB,
  prevSnapshot: YieldSnapshot | undefined,
  allSnapshots: Record<string, YieldSnapshot[]>,
): MoversItem {
  const prev = prevSnapshot?.annual_yield;
  const diff = prev != null ? fund.annual_yield - prev : 0;
  const isFlat = prev == null || Math.abs(diff) < 0.0001;
  const isPositive = diff > 0;
  const sign = isPositive ? "+" : "";
  const currencyTag = fund.yield_unit === "USD" ? "USD MMF" : "KES MMF";

  const initials = fund.name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0])
    .join("")
    .toUpperCase();

  return {
    id: fund.id,
    primaryLabel: fund.name,
    secondaryLabel: fund.manager,
    avatarCode: initials || fund.name.slice(0, 2).toUpperCase(),
    avatarBg: deterministicAvatarColor(fund.manager || fund.name),
    logoUrl: getFundManagerLogoUrl(fund.manager, fund.logo_url) || null,
    valueText: formatFundYieldValue(fund),
    deltaText: prev == null
      ? (isUnitPriceFund(fund) ? "NAV" : "Annual")
      : isFlat
        ? "0.00%"
        : `${sign}${diff.toFixed(2)}%`,
    deltaValue: diff,
    isPositive,
    isFlat,
    metaLeft: `Min KES ${Number(fund.minimum_investment || 0).toLocaleString("en-KE")}`,
    metaRight: fund.management_fee > 0 ? `Fee ${fund.management_fee}%` : "No listed fee",
    tagLabel: currencyTag,
    sparklinePoints: buildFundSparkline(allSnapshots[fund.id], fund.annual_yield, prev),
  };
}

export function selectStockMovers({
  stocks,
  historyByStock,
  count,
  excludedIds,
}: {
  stocks: PublicStock[];
  historyByStock: Record<string, StockHistoryPoint[]>;
  count: number;
  excludedIds: Set<string>;
}): MoversSelectionResult {
  const eligible = stocks.filter((s) => !excludedIds.has(s.id) && Number.isFinite(s.price) && s.price > 0);

  const allGainers = eligible
    .filter((s) => (Number(s.day_change_percent) || 0) > 0)
    .sort((a, b) => (Number(b.day_change_percent) || 0) - (Number(a.day_change_percent) || 0));

  const allLosers = eligible
    .filter((s) => (Number(s.day_change_percent) || 0) < 0)
    .sort((a, b) => (Number(a.day_change_percent) || 0) - (Number(b.day_change_percent) || 0));

  return {
    gainers: allGainers.slice(0, count).map((s) => mapStockToItem(s, historyByStock)),
    losers: allLosers.slice(0, count).map((s) => mapStockToItem(s, historyByStock)),
    totalGainersAvailable: allGainers.length,
    totalLosersAvailable: allLosers.length,
    isFallbackTopYields: false,
  };
}

export function selectMmfMovers({
  funds,
  snapshots,
  allSnapshots,
  currencyFilter,
  rankingMode,
  padWithTopYields,
  count,
  excludedIds,
}: {
  funds: FundFromDB[];
  snapshots: Record<string, YieldSnapshot>;
  allSnapshots: Record<string, YieldSnapshot[]>;
  currencyFilter: MmfCurrencyFilter;
  rankingMode: MmfRankingMode;
  padWithTopYields: boolean;
  count: number;
  excludedIds: Set<string>;
}): MoversSelectionResult {
  const mmfs = funds.filter((f) => {
    if (f.fund_type !== "money_market") return false;
    if (excludedIds.has(f.id)) return false;
    if (!Number.isFinite(f.annual_yield) || f.annual_yield <= 0) return false;
    if (currencyFilter === "KES") return f.yield_unit !== "USD" && f.yield_unit !== "GBP";
    if (currencyFilter === "USD") return f.yield_unit === "USD";
    return true;
  });

  if (rankingMode === "top_yields") {
    const byYieldDesc = [...mmfs].sort((a, b) => b.annual_yield - a.annual_yield);
    const byYieldAsc = [...mmfs].sort((a, b) => a.annual_yield - b.annual_yield);
    return {
      gainers: byYieldDesc.slice(0, count).map((f) => mapFundToItem(f, snapshots[f.id], allSnapshots)),
      losers: byYieldAsc.slice(0, count).map((f) => mapFundToItem(f, snapshots[f.id], allSnapshots)),
      totalGainersAvailable: byYieldDesc.length,
      totalLosersAvailable: byYieldAsc.length,
      isFallbackTopYields: true,
    };
  }

  const withDiff = mmfs.map((f) => {
    const prev = snapshots[f.id]?.annual_yield;
    const diff = prev != null ? f.annual_yield - prev : 0;
    return { fund: f, diff };
  });

  const allGainers = withDiff
    .filter((entry) => entry.diff > 0.0001)
    .sort((a, b) => b.diff - a.diff || b.fund.annual_yield - a.fund.annual_yield);

  const allLosers = withDiff
    .filter((entry) => entry.diff < -0.0001)
    .sort((a, b) => a.diff - b.diff || a.fund.annual_yield - b.fund.annual_yield);

  let gainers = allGainers.slice(0, count).map((e) => mapFundToItem(e.fund, snapshots[e.fund.id], allSnapshots));
  let losers = allLosers.slice(0, count).map((e) => mapFundToItem(e.fund, snapshots[e.fund.id], allSnapshots));

  if (padWithTopYields && gainers.length < count) {
    const existingIds = new Set(gainers.map((g) => g.id));
    const extras = [...mmfs]
      .filter((f) => !existingIds.has(f.id))
      .sort((a, b) => b.annual_yield - a.annual_yield)
      .slice(0, count - gainers.length)
      .map((f) => mapFundToItem(f, snapshots[f.id], allSnapshots));
    gainers = [...gainers, ...extras];
  }

  if (padWithTopYields && losers.length < count) {
    const existingIds = new Set(losers.map((l) => l.id));
    const extras = [...mmfs]
      .filter((f) => !existingIds.has(f.id))
      .sort((a, b) => a.annual_yield - b.annual_yield)
      .slice(0, count - losers.length)
      .map((f) => mapFundToItem(f, snapshots[f.id], allSnapshots));
    losers = [...losers, ...extras];
  }

  return {
    gainers,
    losers,
    totalGainersAvailable: allGainers.length,
    totalLosersAvailable: allLosers.length,
    isFallbackTopYields: false,
  };
}

export function getDefaultSlideHeadline({
  assetType,
  exchange,
  slideKind,
  rankingMode,
  currencyFilter,
}: {
  assetType: MoversAssetType;
  exchange: StockExchangeCode;
  slideKind: MoversSlideKind;
  rankingMode: MmfRankingMode;
  currencyFilter: MmfCurrencyFilter;
}): string {
  if (assetType === "stocks") {
    if (slideKind === "gainers") return `${exchange} Top Gainers`;
    if (slideKind === "losers") return `${exchange} Top Losers`;
    return `${exchange} Gainers & Losers`;
  }

  const currPrefix = currencyFilter === "ALL" ? "" : `${currencyFilter} `;
  if (rankingMode === "top_yields") {
    if (slideKind === "gainers") return `Top Yielding ${currPrefix}MMFs`;
    if (slideKind === "losers") return `Lowest Yielding ${currPrefix}MMFs`;
    return `${currPrefix}MMF Yield Leaderboard`;
  }

  if (slideKind === "gainers") return `${currPrefix}MMF Yield Gainers`;
  if (slideKind === "losers") return `${currPrefix}MMF Yield Losers`;
  return `${currPrefix}MMF Yield Movers`;
}

export function buildInstagramCaption({
  assetType,
  exchange,
  dateLabel,
  gainers,
  losers,
  handle,
  rankingMode,
  currencyFilter,
}: {
  assetType: MoversAssetType;
  exchange: StockExchangeCode;
  dateLabel: string;
  gainers: MoversItem[];
  losers: MoversItem[];
  handle: string;
  rankingMode: MmfRankingMode;
  currencyFilter: MmfCurrencyFilter;
}): string {
  const market = EAST_AFRICAN_MARKETS.find((m) => m.exchange === exchange);
  const marketLabel = market ? `${market.exchange} ${market.countryName}` : exchange;

  const title =
    assetType === "stocks"
      ? `📊 ${marketLabel} Market Movers — ${dateLabel}`
      : rankingMode === "top_yields"
        ? `💰 Kenya ${currencyFilter === "ALL" ? "" : `${currencyFilter} `}MMF Yield Leaderboard — ${dateLabel}`
        : `💰 Kenya ${currencyFilter === "ALL" ? "" : `${currencyFilter} `}MMF Yield Movers — ${dateLabel}`;

  const gainersHeading =
    assetType === "mmfs" && rankingMode === "top_yields" ? "🟢 Highest Yields:" : "🟢 Top Gainers:";
  const losersHeading =
    assetType === "mmfs" && rankingMode === "top_yields" ? "🔴 Lowest Yields:" : "🔴 Top Losers:";

  const lines: string[] = [title, ""];

  if (gainers.length > 0) {
    lines.push(gainersHeading);
    gainers.forEach((item, idx) => {
      const detail = item.deltaText && item.deltaText !== "Annual" ? ` (${item.deltaText})` : "";
      lines.push(`${idx + 1}. ${item.primaryLabel} — ${item.valueText}${detail}`);
    });
    lines.push("");
  }

  if (losers.length > 0) {
    lines.push(losersHeading);
    losers.forEach((item, idx) => {
      const detail = item.deltaText && item.deltaText !== "Annual" ? ` (${item.deltaText})` : "";
      lines.push(`${idx + 1}. ${item.primaryLabel} — ${item.valueText}${detail}`);
    });
    lines.push("");
  }

  lines.push(`Track live daily yields & ${exchange} stock prices at kenyafundfinder.com 🔗`);
  if (handle.trim()) {
    lines.push(`Follow ${handle.trim()} for daily market snapshots.`);
  }
  lines.push("");

  if (assetType === "stocks") {
    lines.push(
      exchange === "NSE"
        ? "#NSEKenya #KenyaStocks #NairobiSecuritiesExchange #KenyaFundFinder #InvestingKE"
        : `#${exchange}Stocks #EastAfricaStocks #KenyaFundFinder #AfricanMarkets`,
    );
  } else {
    lines.push("#KenyaMMF #MoneyMarketFund #KenyaFinance #KenyaFundFinder #PassiveIncomeKE");
  }

  return lines.join("\n");
}
