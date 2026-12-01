import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  Check,
  Copy,
  Download,
  Image as ImageIcon,
  Loader2,
  Moon,
  RefreshCw,
  RotateCcw,
  Sun,
  TrendingUp,
  Landmark,
} from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { toast } from "@/hooks/use-toast";
import {
  fetchAllFundSnapshots,
  fetchFunds,
  fetchLatestSnapshots,
  fetchPublicStocks,
  type YieldSnapshot,
} from "@/lib/api";
import { fetchPublicData } from "@/lib/gateway";
import { stockCache, type StockExchangeCode, type StockHistoryPoint } from "@/lib/stockCache";
import { EAST_AFRICAN_MARKETS } from "@/lib/stockExchangeSelection";
import MoversPosterCard from "@/components/admin/social/MoversPosterCard";
import {
  buildZipBlob,
  preloadMoversLogos,
  renderMoversPosterToBlob,
  triggerFileDownload,
  type MoversPosterRenderConfig,
} from "@/lib/social/moversPosterExport";
import {
  buildInstagramCaption,
  getDefaultSlideHeadline,
  MOVERS_DIMENSIONS,
  selectMmfMovers,
  selectStockMovers,
  type MmfCurrencyFilter,
  type MmfRankingMode,
  type MoversAspectRatio,
  type MoversAssetType,
  type MoversCardStyle,
  type MoversLayoutMode,
  type MoversTheme,
} from "@/lib/social/moversStudio";

function formatDefaultDateLabel(): string {
  return new Date().toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function slugDate(): string {
  return new Date().toISOString().slice(0, 10);
}

async function fetchStockHistoryBulk(): Promise<Record<string, StockHistoryPoint[]>> {
  try {
    const { data } = await fetchPublicData<{
      stock_id: string;
      price: number | string;
      snapshot_date: string;
    }>("stock-history-bulk", {
      select: ["stock_id", "price", "snapshot_date"],
      order: "snapshot_date.desc",
      days: 30,
      limit: 3000,
    });
    if (Array.isArray(data) && data.length > 0) {
      const grouped: Record<string, StockHistoryPoint[]> = {};
      for (const row of data) {
        if (!grouped[row.stock_id]) grouped[row.stock_id] = [];
        grouped[row.stock_id].push({
          snapshot_date: row.snapshot_date,
          price: Number(row.price),
        });
      }
      for (const sid of Object.keys(grouped)) {
        grouped[sid].sort((a, b) => a.snapshot_date.localeCompare(b.snapshot_date));
      }
      return grouped;
    }
  } catch (err) {
    console.warn("Movers Studio stock-history-bulk fetch failed, using cache fallback", err);
  }
  return stockCache.loadStockHistoryBulk() ?? {};
}

export default function SocialMoversStudio() {
  const [assetType, setAssetType] = useState<MoversAssetType>("stocks");
  const [exchange, setExchange] = useState<StockExchangeCode>("NSE");
  const [mmfCurrency, setMmfCurrency] = useState<MmfCurrencyFilter>("KES");
  const [mmfRankingMode, setMmfRankingMode] = useState<MmfRankingMode>("movers");
  const [padWithTopYields, setPadWithTopYields] = useState(false);

  const [layoutMode, setLayoutMode] = useState<MoversLayoutMode>("carousel");
  const [aspectRatio, setAspectRatio] = useState<MoversAspectRatio>("4:5");
  const [count, setCount] = useState<3 | 5>(5);
  const [theme, setTheme] = useState<MoversTheme>("dark");
  const [cardStyle, setCardStyle] = useState<MoversCardStyle>("glass");
  const [showMeta, setShowMeta] = useState(true);

  const [dateLabel, setDateLabel] = useState<string>(() => formatDefaultDateLabel());
  const [handle, setHandle] = useState("@kenyafundfinder");
  const [customGainersHeadline, setCustomGainersHeadline] = useState("");
  const [customLosersHeadline, setCustomLosersHeadline] = useState("");
  const [customCombinedHeadline, setCustomCombinedHeadline] = useState("");
  const [excludedIds, setExcludedIds] = useState<string[]>([]);
  const [captionOverride, setCaptionOverride] = useState<string | null>(null);

  const [exportingKey, setExportingKey] = useState<string | null>(null);
  const [copiedCaption, setCopiedCaption] = useState(false);

  const stocksQuery = useQuery({
    queryKey: ["movers-studio-stocks", exchange],
    queryFn: () => fetchPublicStocks(exchange),
    enabled: assetType === "stocks",
    staleTime: 60_000,
  });

  const stockHistoryQuery = useQuery({
    queryKey: ["movers-studio-stock-history"],
    queryFn: fetchStockHistoryBulk,
    enabled: assetType === "stocks",
    staleTime: 5 * 60_000,
  });

  const fundsQuery = useQuery({
    queryKey: ["movers-studio-funds"],
    queryFn: fetchFunds,
    enabled: assetType === "mmfs",
    staleTime: 60_000,
  });

  const latestSnapshotsQuery = useQuery({
    queryKey: ["movers-studio-latest-snapshots"],
    queryFn: async () => {
      const rows = await fetchLatestSnapshots();
      const map: Record<string, YieldSnapshot> = {};
      rows.forEach((r) => {
        map[r.fund_id] = r;
      });
      return map;
    },
    enabled: assetType === "mmfs",
    staleTime: 60_000,
  });

  const allFundSnapshotsQuery = useQuery({
    queryKey: ["movers-studio-all-fund-snapshots"],
    queryFn: fetchAllFundSnapshots,
    enabled: assetType === "mmfs",
    staleTime: 5 * 60_000,
  });

  const excludedSet = useMemo(() => new Set(excludedIds), [excludedIds]);

  const selection = useMemo(() => {
    if (assetType === "stocks") {
      return selectStockMovers({
        stocks: stocksQuery.data ?? [],
        historyByStock: stockHistoryQuery.data ?? {},
        count,
        excludedIds: excludedSet,
      });
    }
    return selectMmfMovers({
      funds: fundsQuery.data ?? [],
      snapshots: latestSnapshotsQuery.data ?? {},
      allSnapshots: allFundSnapshotsQuery.data ?? {},
      currencyFilter: mmfCurrency,
      rankingMode: mmfRankingMode,
      padWithTopYields,
      count,
      excludedIds: excludedSet,
    });
  }, [
    assetType,
    stocksQuery.data,
    stockHistoryQuery.data,
    fundsQuery.data,
    latestSnapshotsQuery.data,
    allFundSnapshotsQuery.data,
    mmfCurrency,
    mmfRankingMode,
    padWithTopYields,
    count,
    excludedSet,
  ]);

  useEffect(() => {
    const urls = [...selection.gainers, ...selection.losers].map((item) => item.logoUrl);
    if (urls.length > 0) {
      preloadMoversLogos(urls);
    }
  }, [selection.gainers, selection.losers]);

  const defaultGainersHeadline = getDefaultSlideHeadline({
    assetType,
    exchange,
    slideKind: "gainers",
    rankingMode: mmfRankingMode,
    currencyFilter: mmfCurrency,
  });
  const defaultLosersHeadline = getDefaultSlideHeadline({
    assetType,
    exchange,
    slideKind: "losers",
    rankingMode: mmfRankingMode,
    currencyFilter: mmfCurrency,
  });
  const defaultCombinedHeadline = getDefaultSlideHeadline({
    assetType,
    exchange,
    slideKind: "combined",
    rankingMode: mmfRankingMode,
    currencyFilter: mmfCurrency,
  });

  const gainersConfig: MoversPosterRenderConfig = useMemo(
    () => ({
      aspectRatio,
      theme,
      cardStyle,
      slideKind: "gainers",
      headline: customGainersHeadline.trim() || defaultGainersHeadline,
      badgeText: assetType === "mmfs" && mmfRankingMode === "top_yields" ? "▲ TOP YIELDS" : "▲ GAINERS",
      dateLabel,
      handle,
      footerLeft: "kenyafundfinder.com",
      footerRight: "Slide 1/2 · Swipe for Losers →",
      showMeta,
      items: selection.gainers,
    }),
    [
      aspectRatio,
      theme,
      cardStyle,
      customGainersHeadline,
      defaultGainersHeadline,
      assetType,
      mmfRankingMode,
      dateLabel,
      handle,
      showMeta,
      selection.gainers,
    ],
  );

  const losersConfig: MoversPosterRenderConfig = useMemo(
    () => ({
      aspectRatio,
      theme,
      cardStyle,
      slideKind: "losers",
      headline: customLosersHeadline.trim() || defaultLosersHeadline,
      badgeText: assetType === "mmfs" && mmfRankingMode === "top_yields" ? "▼ LOWEST YIELDS" : "▼ LOSERS",
      dateLabel,
      handle,
      footerLeft: "kenyafundfinder.com",
      footerRight: "Slide 2/2 · Indicative data",
      showMeta,
      items: selection.losers,
    }),
    [
      aspectRatio,
      theme,
      cardStyle,
      customLosersHeadline,
      defaultLosersHeadline,
      assetType,
      mmfRankingMode,
      dateLabel,
      handle,
      showMeta,
      selection.losers,
    ],
  );

  const combinedConfig: MoversPosterRenderConfig = useMemo(
    () => ({
      aspectRatio,
      theme,
      cardStyle,
      slideKind: "combined",
      headline: customCombinedHeadline.trim() || defaultCombinedHeadline,
      badgeText: assetType === "stocks" ? `${exchange} MOVERS` : `${mmfCurrency === "ALL" ? "KENYA" : mmfCurrency} MMFs`,
      dateLabel,
      handle,
      footerLeft: "kenyafundfinder.com",
      footerRight: "Indicative data · Not financial advice",
      showMeta,
      items: [],
      gainersItems: selection.gainers.slice(0, 3),
      losersItems: selection.losers.slice(0, 3),
    }),
    [
      aspectRatio,
      theme,
      cardStyle,
      customCombinedHeadline,
      defaultCombinedHeadline,
      assetType,
      exchange,
      mmfCurrency,
      dateLabel,
      handle,
      showMeta,
      selection.gainers,
      selection.losers,
    ],
  );

  const autoCaption = useMemo(
    () =>
      buildInstagramCaption({
        assetType,
        exchange,
        dateLabel,
        gainers: selection.gainers,
        losers: selection.losers,
        handle,
        rankingMode: mmfRankingMode,
        currencyFilter: mmfCurrency,
      }),
    [assetType, exchange, dateLabel, selection.gainers, selection.losers, handle, mmfRankingMode, mmfCurrency],
  );

  const displayedCaption = captionOverride ?? autoCaption;

  const isLoading =
    assetType === "stocks"
      ? stocksQuery.isLoading
      : fundsQuery.isLoading || latestSnapshotsQuery.isLoading;

  const isSparseMmfMovers =
    assetType === "mmfs" &&
    mmfRankingMode === "movers" &&
    (selection.totalGainersAvailable < 3 || selection.totalLosersAvailable < 3);

  const handleRefresh = () => {
    if (assetType === "stocks") {
      stocksQuery.refetch();
      stockHistoryQuery.refetch();
    } else {
      fundsQuery.refetch();
      latestSnapshotsQuery.refetch();
      allFundSnapshotsQuery.refetch();
    }
    toast({ title: "Refreshing live market data…" });
  };

  const handleExclude = (id: string) => {
    setExcludedIds((prev) => (prev.includes(id) ? prev : [...prev, id]));
  };

  const handleExportSingle = async (
    key: "gainers" | "losers" | "combined",
    config: MoversPosterRenderConfig,
  ) => {
    setExportingKey(key);
    try {
      const blob = await renderMoversPosterToBlob(config);
      const prefix = assetType === "stocks" ? exchange.toLowerCase() : `mmf-${mmfCurrency.toLowerCase()}`;
      const filename = `kff-${prefix}-${key}-${aspectRatio.replace(":", "x")}-${slugDate()}.png`;
      triggerFileDownload(blob, filename);
      toast({ title: "PNG downloaded", description: `${filename} (${MOVERS_DIMENSIONS[aspectRatio].label} px)` });
    } catch (err) {
      toast({
        title: "Export failed",
        description: err instanceof Error ? err.message : "Could not render PNG",
        variant: "destructive",
      });
    } finally {
      setExportingKey(null);
    }
  };

  const handleExportBoth = async () => {
    setExportingKey("both");
    try {
      const prefix = assetType === "stocks" ? exchange.toLowerCase() : `mmf-${mmfCurrency.toLowerCase()}`;
      const dateStr = slugDate();
      const ratioStr = aspectRatio.replace(":", "x");

      const [gainersBlob, losersBlob] = await Promise.all([
        renderMoversPosterToBlob(gainersConfig),
        renderMoversPosterToBlob(losersConfig),
      ]);

      const zipBlob = await buildZipBlob([
        { name: `kff-${prefix}-1-gainers-${ratioStr}-${dateStr}.png`, blob: gainersBlob },
        { name: `kff-${prefix}-2-losers-${ratioStr}-${dateStr}.png`, blob: losersBlob },
      ]);

      const zipFilename = `kff-${prefix}-carousel-${ratioStr}-${dateStr}.zip`;
      triggerFileDownload(zipBlob, zipFilename);

      toast({
        title: "Carousel ZIP downloaded",
        description: `${zipFilename} contains both ${MOVERS_DIMENSIONS[aspectRatio].label} px PNG slides.`,
      });
    } catch (err) {
      toast({
        title: "Export failed",
        description: err instanceof Error ? err.message : "Could not render carousel ZIP",
        variant: "destructive",
      });
    } finally {
      setExportingKey(null);
    }
  };

  const handleCopyCaption = async () => {
    try {
      await navigator.clipboard.writeText(displayedCaption);
      setCopiedCaption(true);
      toast({ title: "Instagram caption copied" });
      window.setTimeout(() => setCopiedCaption(false), 1800);
    } catch {
      toast({ title: "Copy failed", description: "Select and copy the caption manually.", variant: "destructive" });
    }
  };

  return (
    <div className="space-y-5">
      {/* Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold tracking-tight flex items-center gap-2">
            <ImageIcon className="h-5 w-5 text-emerald-500" />
            Instagram Movers Studio
          </h2>
          <p className="text-xs text-muted-foreground">
            Generate mobile-UI-styled Top Gainers &amp; Losers PNGs from live market data.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="outline" className="font-mono text-xs">
            {MOVERS_DIMENSIONS[aspectRatio].label} px
          </Badge>
          <Button variant="outline" size="sm" onClick={handleRefresh} disabled={isLoading}>
            <RefreshCw className={`h-3.5 w-3.5 mr-1.5 ${isLoading ? "animate-spin" : ""}`} />
            Refresh Data
          </Button>
          {layoutMode === "carousel" ? (
            <Button
              size="sm"
              onClick={handleExportBoth}
              disabled={isLoading || exportingKey !== null}
              className="bg-emerald-600 hover:bg-emerald-700 text-white"
            >
              {exportingKey === "both" ? (
                <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />
              ) : (
                <Download className="h-3.5 w-3.5 mr-1.5" />
              )}
              Download Both (ZIP)
            </Button>
          ) : (
            <Button
              size="sm"
              onClick={() => handleExportSingle("combined", combinedConfig)}
              disabled={isLoading || exportingKey !== null}
              className="bg-emerald-600 hover:bg-emerald-700 text-white"
            >
              {exportingKey === "combined" ? (
                <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />
              ) : (
                <Download className="h-3.5 w-3.5 mr-1.5" />
              )}
              Download PNG
            </Button>
          )}
        </div>
      </div>

      {/* Controls Card */}
      <Card className="p-4 space-y-4">
        <div className="flex flex-wrap items-center gap-3">
          {/* Feed Selector */}
          <div className="inline-flex rounded-lg bg-muted p-0.5 border border-border">
            <button
              type="button"
              onClick={() => {
                setAssetType("stocks");
                setExcludedIds([]);
                setCaptionOverride(null);
              }}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-all ${
                assetType === "stocks" ? "bg-emerald-600 text-white shadow-sm" : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <TrendingUp className="h-3.5 w-3.5" />
              Stocks
            </button>
            <button
              type="button"
              onClick={() => {
                setAssetType("mmfs");
                setExcludedIds([]);
                setCaptionOverride(null);
              }}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-all ${
                assetType === "mmfs" ? "bg-emerald-600 text-white shadow-sm" : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <Landmark className="h-3.5 w-3.5" />
              MMFs
            </button>
          </div>

          {/* Asset-specific Controls */}
          {assetType === "stocks" ? (
            <Select
              value={exchange}
              onValueChange={(v) => {
                setExchange(v as StockExchangeCode);
                setExcludedIds([]);
                setCaptionOverride(null);
              }}
            >
              <SelectTrigger className="w-40 h-8 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {EAST_AFRICAN_MARKETS.map((m) => (
                  <SelectItem key={m.exchange} value={m.exchange}>
                    {m.exchange} ({m.countryName})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          ) : (
            <>
              <Select
                value={mmfCurrency}
                onValueChange={(v) => {
                  setMmfCurrency(v as MmfCurrencyFilter);
                  setExcludedIds([]);
                  setCaptionOverride(null);
                }}
              >
                <SelectTrigger className="w-28 h-8 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="KES">KES MMFs</SelectItem>
                  <SelectItem value="USD">USD MMFs</SelectItem>
                  <SelectItem value="ALL">All MMFs</SelectItem>
                </SelectContent>
              </Select>

              <Select
                value={mmfRankingMode}
                onValueChange={(v) => {
                  setMmfRankingMode(v as MmfRankingMode);
                  setCaptionOverride(null);
                }}
              >
                <SelectTrigger className="w-36 h-8 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="movers">Yield Movers</SelectItem>
                  <SelectItem value="top_yields">Top Yielding MMFs</SelectItem>
                </SelectContent>
              </Select>
            </>
          )}

          {/* Layout Mode */}
          <div className="inline-flex rounded-lg bg-muted p-0.5 border border-border">
            <button
              type="button"
              onClick={() => setLayoutMode("carousel")}
              className={`px-2.5 py-1.5 rounded-md text-xs font-semibold transition-all ${
                layoutMode === "carousel" ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"
              }`}
            >
              Carousel (2)
            </button>
            <button
              type="button"
              onClick={() => setLayoutMode("combined")}
              className={`px-2.5 py-1.5 rounded-md text-xs font-semibold transition-all ${
                layoutMode === "combined" ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"
              }`}
            >
              Combined (1)
            </button>
          </div>

          {/* Aspect Ratio */}
          <div className="inline-flex rounded-lg bg-muted p-0.5 border border-border">
            {(["4:5", "1:1", "9:16"] as const).map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => setAspectRatio(r)}
                className={`px-2.5 py-1.5 rounded-md text-xs font-semibold transition-all ${
                  aspectRatio === r ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"
                }`}
              >
                {r}
              </button>
            ))}
          </div>

          {/* Count */}
          <div className="inline-flex rounded-lg bg-muted p-0.5 border border-border">
            {([5, 3] as const).map((n) => (
              <button
                key={n}
                type="button"
                onClick={() => setCount(n)}
                className={`px-2.5 py-1.5 rounded-md text-xs font-semibold transition-all ${
                  count === n ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"
                }`}
              >
                Top {n}
              </button>
            ))}
          </div>

          {/* Poster Theme */}
          <div className="inline-flex rounded-lg bg-muted p-0.5 border border-border">
            <button
              type="button"
              onClick={() => setTheme("light")}
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md text-xs font-semibold transition-all ${
                theme === "light" ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <Sun className="h-3.5 w-3.5" />
              Light
            </button>
            <button
              type="button"
              onClick={() => setTheme("dark")}
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md text-xs font-semibold transition-all ${
                theme === "dark" ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <Moon className="h-3.5 w-3.5" />
              Dark
            </button>
          </div>

          {/* Card Style */}
          <div className="inline-flex rounded-lg bg-muted p-0.5 border border-border">
            <button
              type="button"
              onClick={() => setCardStyle("glass")}
              className={`px-2.5 py-1.5 rounded-md text-xs font-semibold transition-all ${
                cardStyle === "glass" ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"
              }`}
            >
              Liquid Glass
            </button>
            <button
              type="button"
              onClick={() => setCardStyle("solid")}
              className={`px-2.5 py-1.5 rounded-md text-xs font-semibold transition-all ${
                cardStyle === "solid" ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"
              }`}
            >
              Solid
            </button>
          </div>

          <label className="inline-flex items-center gap-2 text-xs font-medium ml-auto cursor-pointer">
            <Switch checked={showMeta} onCheckedChange={setShowMeta} />
            <span>{assetType === "stocks" ? "Show Vol / Cap" : "Show Min / Fee"}</span>
          </label>
        </div>

        {/* Sparse MMF Movers Helper Banner */}
        {isSparseMmfMovers && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs">
            <span className="text-foreground">
              Only <strong>{selection.totalGainersAvailable}</strong> gainer(s) and{" "}
              <strong>{selection.totalLosersAvailable}</strong> loser(s) moved vs the previous snapshot.
            </span>
            <div className="flex items-center gap-2">
              <Button
                size="sm"
                variant={padWithTopYields ? "default" : "outline"}
                className="h-7 text-xs"
                onClick={() => setPadWithTopYields((v) => !v)}
              >
                {padWithTopYields ? "Padding Active" : "Pad with Top Yields"}
              </Button>
              <Button
                size="sm"
                variant="outline"
                className="h-7 text-xs"
                onClick={() => setMmfRankingMode("top_yields")}
              >
                Switch to Top Yielding MMFs
              </Button>
            </div>
          </div>
        )}

        {/* Light Text Overrides */}
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-1 border-t border-border/60">
          <div>
            <Label className="text-xs">Date label</Label>
            <Input
              value={dateLabel}
              onChange={(e) => setDateLabel(e.target.value)}
              className="h-8 text-xs mt-1"
            />
          </div>
          <div>
            <Label className="text-xs">Instagram handle</Label>
            <Input
              value={handle}
              onChange={(e) => setHandle(e.target.value)}
              placeholder="@kenyafundfinder"
              className="h-8 text-xs mt-1"
            />
          </div>
          {layoutMode === "carousel" ? (
            <>
              <div>
                <Label className="text-xs">Slide 1 headline (optional)</Label>
                <Input
                  value={customGainersHeadline}
                  onChange={(e) => setCustomGainersHeadline(e.target.value)}
                  placeholder={defaultGainersHeadline}
                  className="h-8 text-xs mt-1"
                />
              </div>
              <div>
                <Label className="text-xs">Slide 2 headline (optional)</Label>
                <Input
                  value={customLosersHeadline}
                  onChange={(e) => setCustomLosersHeadline(e.target.value)}
                  placeholder={defaultLosersHeadline}
                  className="h-8 text-xs mt-1"
                />
              </div>
            </>
          ) : (
            <div className="sm:col-span-2">
              <Label className="text-xs">Poster headline (optional)</Label>
              <Input
                value={customCombinedHeadline}
                onChange={(e) => setCustomCombinedHeadline(e.target.value)}
                placeholder={defaultCombinedHeadline}
                className="h-8 text-xs mt-1"
              />
            </div>
          )}
        </div>

        {/* Excluded Items Bar */}
        {excludedIds.length > 0 && (
          <div className="flex items-center justify-between gap-2 text-xs pt-1 border-t border-border/60">
            <span className="text-muted-foreground">
              {excludedIds.length} outlier item{excludedIds.length === 1 ? "" : "s"} excluded from slides.
            </span>
            <Button
              size="sm"
              variant="ghost"
              className="h-7 text-xs"
              onClick={() => setExcludedIds([])}
            >
              <RotateCcw className="h-3 w-3 mr-1" />
              Restore all
            </Button>
          </div>
        )}
      </Card>

      {/* Live Preview Stage */}
      {isLoading ? (
        <Card className="p-12 flex flex-col items-center justify-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="h-6 w-6 animate-spin text-emerald-500" />
          <span>Loading live {assetType === "stocks" ? `${exchange} stocks` : "MMF yields"}…</span>
        </Card>
      ) : (
        <div className="flex flex-wrap items-start justify-center gap-6 py-2">
          {layoutMode === "carousel" ? (
            <>
              <div className="flex flex-col items-center gap-2.5">
                <MoversPosterCard config={gainersConfig} onExcludeItem={handleExclude} />
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => handleExportSingle("gainers", gainersConfig)}
                  disabled={exportingKey !== null}
                >
                  {exportingKey === "gainers" ? (
                    <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />
                  ) : (
                    <Download className="h-3.5 w-3.5 mr-1.5" />
                  )}
                  Download Slide 1 (Gainers)
                </Button>
              </div>

              <div className="flex flex-col items-center gap-2.5">
                <MoversPosterCard config={losersConfig} onExcludeItem={handleExclude} />
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => handleExportSingle("losers", losersConfig)}
                  disabled={exportingKey !== null}
                >
                  {exportingKey === "losers" ? (
                    <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />
                  ) : (
                    <Download className="h-3.5 w-3.5 mr-1.5" />
                  )}
                  Download Slide 2 (Losers)
                </Button>
              </div>
            </>
          ) : (
            <div className="flex flex-col items-center gap-2.5">
              <MoversPosterCard config={combinedConfig} onExcludeItem={handleExclude} />
              <Button
                size="sm"
                variant="outline"
                onClick={() => handleExportSingle("combined", combinedConfig)}
                disabled={exportingKey !== null}
              >
                {exportingKey === "combined" ? (
                  <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />
                ) : (
                  <Download className="h-3.5 w-3.5 mr-1.5" />
                )}
                Download Combined PNG
              </Button>
            </div>
          )}
        </div>
      )}

      {/* Auto-generated Instagram Caption */}
      <Card className="p-4 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold">Instagram Caption &amp; Hashtags</h3>
            <p className="text-xs text-muted-foreground">
              Auto-populated from the current slide items. Hover any card above and click × to exclude an outlier.
            </p>
          </div>
          <div className="flex items-center gap-2">
            {captionOverride !== null && (
              <Button size="sm" variant="ghost" onClick={() => setCaptionOverride(null)}>
                <RotateCcw className="h-3.5 w-3.5 mr-1" />
                Reset
              </Button>
            )}
            <Button size="sm" onClick={handleCopyCaption}>
              {copiedCaption ? (
                <Check className="h-3.5 w-3.5 mr-1.5" />
              ) : (
                <Copy className="h-3.5 w-3.5 mr-1.5" />
              )}
              {copiedCaption ? "Copied" : "Copy Caption"}
            </Button>
          </div>
        </div>
        <Textarea
          value={displayedCaption}
          onChange={(e) => setCaptionOverride(e.target.value)}
          rows={10}
          className="text-xs font-sans leading-relaxed"
        />
      </Card>
    </div>
  );
}
