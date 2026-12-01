import { describe, expect, it } from "vitest";
import type { FundFromDB, PublicStock, YieldSnapshot } from "@/lib/api";
import { buildZipBlob } from "./moversPosterExport";
import {
  buildInstagramCaption,
  getDefaultSlideHeadline,
  selectMmfMovers,
  selectStockMovers,
} from "./moversStudio";

function makeStock(overrides: Partial<PublicStock>): PublicStock {
  return {
    id: "st-1",
    symbol: "SCOM",
    exchange: "NSE",
    exchange_ticker: "SCOM",
    currency: "KES",
    country_code: "KE",
    name: "Safaricom Plc",
    sector: "Telecom",
    price: 18.0,
    previous_price: 17.5,
    day_change: 0.5,
    day_change_percent: 2.86,
    volume: 1_500_000,
    market_cap: 720_000_000_000,
    year_high: 20,
    year_low: 14,
    pe_ratio: 11,
    dividend_yield: 6.5,
    logo_url: null,
    updated_at: "2026-12-01T10:00:00Z",
    ...overrides,
  };
}

function makeFund(overrides: Partial<FundFromDB>): FundFromDB {
  return {
    id: "f-1",
    slug: "etica-mmf",
    name: "Etica Money Market",
    manager: "Etica Capital Ltd",
    cma_licensed: true,
    annual_yield: 13.5,
    daily_yield: 13.1,
    seven_day_yield: 13.3,
    thirty_day_yield: 13.4,
    fund_type: "money_market",
    minimum_investment: 100,
    management_fee: 2.0,
    withdrawal_time: "24 hours",
    description: "",
    website: "",
    fact_sheet_date: null,
    yield_unit: "%",
    is_published: true,
    logo_url: null,
    updated_at: "2026-12-01T10:00:00Z",
    ...overrides,
  };
}

describe("moversStudio", () => {
  it("ranks stock gainers descending and losers ascending while respecting exclusions", () => {
    const stocks: PublicStock[] = [
      makeStock({ id: "1", symbol: "EQTY", exchange_ticker: "EQTY", day_change_percent: 6.2 }),
      makeStock({ id: "2", symbol: "KCB", exchange_ticker: "KCB", day_change_percent: 3.1 }),
      makeStock({ id: "3", symbol: "SCOM", exchange_ticker: "SCOM", day_change_percent: 0 }),
      makeStock({ id: "4", symbol: "BAMB", exchange_ticker: "BAMB", day_change_percent: -5.4 }),
      makeStock({ id: "5", symbol: "KPLC", exchange_ticker: "KPLC", day_change_percent: -2.1 }),
    ];

    const res = selectStockMovers({
      stocks,
      historyByStock: {},
      count: 5,
      excludedIds: new Set(["1"]),
    });

    expect(res.gainers.map((g) => g.primaryLabel)).toEqual(["KCB"]);
    expect(res.losers.map((l) => l.primaryLabel)).toEqual(["BAMB", "KPLC"]);
    expect(res.totalGainersAvailable).toBe(1);
    expect(res.totalLosersAvailable).toBe(2);
  });

  it("ranks MMF yield movers using snapshot diff and filters KES vs USD", () => {
    const funds: FundFromDB[] = [
      makeFund({ id: "f1", name: "Lofty MMF", annual_yield: 14.2, yield_unit: "%" }),
      makeFund({ id: "f2", name: "Etica MMF", annual_yield: 13.8, yield_unit: "%" }),
      makeFund({ id: "f3", name: "Sanlam MMF", annual_yield: 11.4, yield_unit: "%" }),
      makeFund({ id: "f4", name: "USD Fund", annual_yield: 6.5, yield_unit: "USD" }),
      makeFund({ id: "f5", name: "Fixed Income", annual_yield: 15.0, fund_type: "fixed_income" }),
    ];

    const snapshots: Record<string, YieldSnapshot> = {
      f1: { fund_id: "f1", annual_yield: 13.9, daily_yield: 13.5, snapshot_date: "2026-11-30" },
      f2: { fund_id: "f2", annual_yield: 13.8, daily_yield: 13.5, snapshot_date: "2026-11-30" },
      f3: { fund_id: "f3", annual_yield: 11.7, daily_yield: 11.4, snapshot_date: "2026-11-30" },
      f4: { fund_id: "f4", annual_yield: 6.0, daily_yield: 5.9, snapshot_date: "2026-11-30" },
    };

    const kesRes = selectMmfMovers({
      funds,
      snapshots,
      allSnapshots: {},
      currencyFilter: "KES",
      rankingMode: "movers",
      padWithTopYields: false,
      count: 3,
      excludedIds: new Set(),
    });

    expect(kesRes.gainers.map((g) => g.primaryLabel)).toEqual(["Lofty MMF"]);
    expect(kesRes.losers.map((l) => l.primaryLabel)).toEqual(["Sanlam MMF"]);
    expect(kesRes.gainers[0].deltaText).toBe("+0.30%");
    expect(kesRes.losers[0].deltaText).toBe("-0.30%");

    const paddedRes = selectMmfMovers({
      funds,
      snapshots,
      allSnapshots: {},
      currencyFilter: "KES",
      rankingMode: "movers",
      padWithTopYields: true,
      count: 3,
      excludedIds: new Set(),
    });

    expect(paddedRes.gainers).toHaveLength(3);
    expect(paddedRes.gainers[0].primaryLabel).toBe("Lofty MMF");
    expect(paddedRes.gainers[1].primaryLabel).toBe("Etica MMF");
  });

  it("supports top_yields leaderboard mode for MMFs", () => {
    const funds: FundFromDB[] = [
      makeFund({ id: "f1", name: "Alpha MMF", annual_yield: 14.5 }),
      makeFund({ id: "f2", name: "Beta MMF", annual_yield: 11.0 }),
      makeFund({ id: "f3", name: "Gamma MMF", annual_yield: 13.0 }),
    ];

    const res = selectMmfMovers({
      funds,
      snapshots: {},
      allSnapshots: {},
      currencyFilter: "KES",
      rankingMode: "top_yields",
      padWithTopYields: false,
      count: 2,
      excludedIds: new Set(),
    });

    expect(res.gainers.map((g) => g.primaryLabel)).toEqual(["Alpha MMF", "Gamma MMF"]);
    expect(res.losers.map((l) => l.primaryLabel)).toEqual(["Beta MMF", "Gamma MMF"]);
  });

  it("generates accurate default headlines and Instagram captions", () => {
    expect(
      getDefaultSlideHeadline({
        assetType: "stocks",
        exchange: "NSE",
        slideKind: "gainers",
        rankingMode: "movers",
        currencyFilter: "KES",
      }),
    ).toBe("NSE Top Gainers");

    const caption = buildInstagramCaption({
      assetType: "stocks",
      exchange: "NSE",
      dateLabel: "Dec 1, 2026",
      gainers: [
        {
          id: "1",
          primaryLabel: "EQTY",
          secondaryLabel: "Equity Group",
          avatarCode: "EQTY",
          avatarBg: "#000",
          logoUrl: null,
          valueText: "KES 46.80",
          deltaText: "+6.36%",
          deltaValue: 6.36,
          isPositive: true,
          isFlat: false,
          metaLeft: "Vol 2.4M",
          metaRight: "Cap KES 176.6B",
          tagLabel: "Banking",
          sparklinePoints: [],
        },
      ],
      losers: [],
      handle: "@kenyafundfinder",
      rankingMode: "movers",
      currencyFilter: "KES",
    });

    expect(caption).toContain("NSE Kenya Market Movers — Dec 1, 2026");
    expect(caption).toContain("1. EQTY — KES 46.80 (+6.36%)");
    expect(caption).toContain("@kenyafundfinder");
    expect(caption).toContain("#NSEKenya");
  });

  it("builds a valid uncompressed ZIP archive containing both carousel slides", async () => {
    const zip = await buildZipBlob([
      { name: "slide-1.png", blob: new Blob([new Uint8Array([137, 80, 78, 71])], { type: "image/png" }) },
      { name: "slide-2.png", blob: new Blob([new Uint8Array([1, 2, 3, 4, 5])], { type: "image/png" }) },
    ]);

    const bytes = new Uint8Array(await zip.arrayBuffer());
    const view = new DataView(bytes.buffer);
    // Starts with PKZIP local file header signature 0x04034b50
    expect(view.getUint32(0, true)).toBe(0x04034b50);
    // Ends with End of Central Directory signature 0x06054b50
    expect(view.getUint32(bytes.length - 22, true)).toBe(0x06054b50);
    // Entry count in EOCD === 2
    expect(view.getUint16(bytes.length - 12, true)).toBe(2);
    const asText = new TextDecoder().decode(bytes);
    expect(asText).toContain("slide-1.png");
    expect(asText).toContain("slide-2.png");
  });
});
