import { useEffect, useState } from "react";
import { X } from "lucide-react";
import type { MoversPosterRenderConfig } from "@/lib/social/moversPosterExport";
import { MOVERS_DIMENSIONS, type MoversItem } from "@/lib/social/moversStudio";

interface MoversPosterCardProps {
  config: MoversPosterRenderConfig;
  onExcludeItem?: (id: string) => void;
}

function PreviewSparkline({
  points,
  isPositive,
  isFlat,
  compact,
}: {
  points: number[];
  isPositive: boolean;
  isFlat: boolean;
  compact: boolean;
}) {
  if (points.length < 2) {
    return <div className={compact ? "w-[48px]" : "w-[58px]"} />;
  }
  const w = compact ? 48 : 58;
  const h = compact ? 18 : 22;
  const min = Math.min(...points);
  const max = Math.max(...points);
  const range = max - min;
  const flat = range < 0.0001;

  const d = points
    .map((val, idx) => {
      const px = (idx / (points.length - 1)) * w;
      const py = flat ? h / 2 : h - ((val - min) / range) * (h - 4) - 2;
      return `${idx === 0 ? "M" : "L"}${px.toFixed(1)},${py.toFixed(1)}`;
    })
    .join(" ");

  const stroke = isFlat ? "#94a3b8" : isPositive ? "#10b981" : "#ef4444";

  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} className="shrink-0 overflow-visible">
      <path d={d} fill="none" stroke={stroke} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function ItemAvatar({ item, compact }: { item: MoversItem; compact: boolean }) {
  const [failed, setFailed] = useState(false);
  const sizeClass = compact ? "w-8 h-8 text-[10px]" : "w-10 h-10 text-xs";

  useEffect(() => {
    setFailed(false);
  }, [item.logoUrl]);

  if (item.logoUrl && !failed) {
    return (
      <img
        src={item.logoUrl}
        alt=""
        onError={() => setFailed(true)}
        className={`${sizeClass} rounded-full object-cover bg-white border border-black/10 shrink-0`}
      />
    );
  }

  return (
    <div
      className={`${sizeClass} rounded-full shrink-0 flex items-center justify-center font-extrabold text-white border border-black/10`}
      style={{ backgroundColor: item.avatarBg }}
    >
      {item.avatarCode.slice(0, 4)}
    </div>
  );
}

function PreviewItemRow({
  item,
  isDark,
  isGlass,
  showMeta,
  compact,
  onExclude,
}: {
  item: MoversItem;
  isDark: boolean;
  isGlass: boolean;
  showMeta: boolean;
  compact: boolean;
  onExclude?: (id: string) => void;
}) {
  const cardBg = isDark
    ? isGlass
      ? "border-white/20 backdrop-blur-xl"
      : "bg-black border-white/15"
    : isGlass
      ? "bg-white/70 border-white/85 backdrop-blur-xl"
      : "bg-[#f8fafc] border-[#e2e8f0]";
  const cardInlineStyle = isGlass
    ? isDark
      ? {
          background:
            "linear-gradient(155deg, rgba(255,255,255,0.13) 0%, rgba(255,255,255,0.05) 45%, rgba(0,0,0,0.28) 100%)",
          boxShadow: "inset 0 1px 0 rgba(255,255,255,0.26), 0 10px 26px rgba(0,0,0,0.42)",
        }
      : {
          boxShadow: "inset 0 1px 0 rgba(255,255,255,0.9), 0 8px 22px rgba(15,23,42,0.06)",
        }
    : undefined;
  const titleColor = isDark ? "text-white" : "text-[#0f172a]";
  const subColor = isDark ? (isGlass ? "text-[#b6c9bf]" : "text-[#9fb0a8]") : "text-[#64748b]";
  const dividerColor = isDark ? "border-white/12" : "border-[#e2e8f0]";
  const badgeStyle = item.isFlat
    ? isDark
      ? "bg-slate-400/15 text-slate-300"
      : "bg-slate-500/10 text-slate-600"
    : item.isPositive
      ? isDark
        ? "bg-emerald-500/20 text-emerald-300 border border-emerald-400/25"
        : "bg-emerald-500/10 text-emerald-700"
      : isDark
        ? "bg-red-500/20 text-red-300 border border-red-400/25"
        : "bg-red-500/10 text-red-600";
  const arrow = item.isFlat ? "•" : item.isPositive ? "↗" : "↘";

  return (
    <div
      style={cardInlineStyle}
      className={`group relative border ${cardBg} shadow-sm ${compact ? "px-3 py-2 rounded-[14px]" : "px-3.5 py-3 rounded-[18px]"}`}
    >
      {onExclude && (
        <button
          type="button"
          onClick={() => onExclude(item.id)}
          title={`Exclude ${item.primaryLabel}`}
          className="absolute -top-2 -right-2 h-5 w-5 rounded-full bg-destructive text-destructive-foreground shadow opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center"
        >
          <X className="h-3 w-3" />
        </button>
      )}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0 flex-1">
          <ItemAvatar item={item} compact={compact} />
          <div className="min-w-0">
            <div className={`font-extrabold tracking-tight truncate ${compact ? "text-[12px]" : "text-[14px]"} ${titleColor}`}>
              {item.primaryLabel}
            </div>
            <div className={`truncate ${compact ? "text-[10px]" : "text-[11px]"} ${subColor}`}>
              {item.secondaryLabel}
            </div>
          </div>
        </div>

        <div className="px-0.5 shrink-0">
          <PreviewSparkline
            points={item.sparklinePoints}
            isPositive={item.isPositive}
            isFlat={item.isFlat}
            compact={compact}
          />
        </div>

        <div className="text-right shrink-0">
          <div className={`font-extrabold tabular-nums ${compact ? "text-[12px]" : "text-[14px]"} ${titleColor}`}>
            {item.valueText}
          </div>
          <div className="mt-0.5 flex justify-end">
            <span className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full text-[10px] font-bold tabular-nums ${badgeStyle}`}>
              <span>{arrow}</span>
              <span>{item.deltaText}</span>
            </span>
          </div>
        </div>
      </div>

      {showMeta && (
        <>
          <div className={`border-t ${dividerColor} ${compact ? "my-1.5" : "my-2"}`} />
          <div className={`flex items-center justify-between text-[10px] ${subColor}`}>
            <div className="flex items-center gap-2 truncate">
              <span>{item.metaLeft}</span>
              <span>•</span>
              <span>{item.metaRight}</span>
            </div>
            <span className="font-medium shrink-0 ml-2">{item.tagLabel}</span>
          </div>
        </>
      )}
    </div>
  );
}

export default function MoversPosterCard({ config, onExcludeItem }: MoversPosterCardProps) {
  const isDark = config.theme === "dark";
  const isGlass = (config.cardStyle ?? "glass") === "glass";
  const dims = MOVERS_DIMENSIONS[config.aspectRatio];
  const previewW = config.aspectRatio === "9:16" ? 360 : 420;
  const previewH = Math.round((previewW * dims.height) / dims.width);

  const bg = isDark
    ? "text-white border-emerald-400/20"
    : "bg-gradient-to-b from-[#ffffff] via-[#f8fafc] to-[#f1f5f9] text-[#0f172a] border-[#e2e8f0]";
  const bgStyle = isDark
    ? {
        background:
          "linear-gradient(180deg, #133b29 0%, #112f22 25%, #0f231a 50%, #0e1713 75%, #0c100e 100%)",
      }
    : undefined;
  const muted = isDark ? "text-[#9fb0a8]" : "text-[#64748b]";

  const badgeStyle =
    config.slideKind === "gainers"
      ? isDark
        ? "bg-[#07150e]/90 text-emerald-300 border-emerald-400/60 shadow-sm"
        : "bg-emerald-500/15 text-emerald-700 border-emerald-500/30"
      : config.slideKind === "losers"
        ? isDark
          ? "bg-[#22090b]/90 text-red-300 border-red-400/60 shadow-sm"
          : "bg-red-500/15 text-red-600 border-red-500/30"
        : isDark
          ? "bg-black/40 text-emerald-100 border-white/15"
          : "bg-slate-900/5 text-slate-700 border-slate-900/10";

  const compact = config.slideKind === "combined" || (config.aspectRatio === "1:1" && config.items.length >= 5);

  return (
    <div
      style={{ width: previewW, minHeight: previewH, ...bgStyle }}
      className={`${bg} border rounded-2xl shadow-lg p-5 flex flex-col justify-between select-none relative overflow-hidden`}
    >
      {isDark && isGlass && (
        <>
          <div
            className="pointer-events-none absolute -top-14 -right-12 w-52 h-52 rounded-full opacity-35 blur-3xl"
            style={{ background: "radial-gradient(circle, #10b981 0%, transparent 70%)" }}
          />
          <div
            className="pointer-events-none absolute bottom-8 -left-14 w-60 h-60 rounded-full opacity-25 blur-3xl"
            style={{ background: "radial-gradient(circle, #059669 0%, transparent 70%)" }}
          />
        </>
      )}

      {/* Header */}
      <div className="space-y-2.5 relative z-10">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <img
              src="/icon-512.png?v=20261111"
              alt="KenyaFundFinder"
              className="w-7 h-7 rounded-lg object-cover border border-emerald-500/30 bg-white"
            />
            <div>
              <div className="text-xs font-extrabold tracking-tight leading-none">KenyaFundFinder</div>
              <div className={`text-[10px] ${muted} leading-tight mt-0.5`}>
                {config.handle.trim() || "@kenyafundfinder"}
              </div>
            </div>
          </div>

          <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider border ${badgeStyle}`}>
            {config.badgeText}
          </span>
        </div>

        <div className="flex items-baseline justify-between gap-2 pt-0.5">
          <h3 className={`${config.aspectRatio === "1:1" ? "text-lg" : "text-xl"} font-black tracking-tight leading-tight truncate`}>
            {config.headline}
          </h3>
          <span className={`text-[11px] font-semibold ${muted} shrink-0`}>{config.dateLabel}</span>
        </div>
      </div>

      {/* Cards Body */}
      <div className="my-3 flex-1 flex flex-col justify-center relative z-10">
        {config.slideKind === "combined" ? (
          <div className="space-y-3">
            <div>
              <div className="flex items-center justify-between mb-1 px-0.5">
                <span
                  className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wider ${
                    isDark
                      ? "bg-[#07150e]/90 text-emerald-300 border border-emerald-400/50"
                      : "text-emerald-600"
                  }`}
                >
                  ▲ Top Gainers
                </span>
              </div>
              <div className="space-y-1.5">
                {(config.gainersItems || []).slice(0, 3).map((item) => (
                  <PreviewItemRow
                    key={item.id}
                    item={item}
                    isDark={isDark}
                    isGlass={isGlass}
                    showMeta={config.showMeta}
                    compact
                    onExclude={onExcludeItem}
                  />
                ))}
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1 px-0.5">
                <span
                  className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wider ${
                    isDark
                      ? "bg-[#22090b]/90 text-red-300 border border-red-400/50"
                      : "text-red-600"
                  }`}
                >
                  ▼ Top Losers
                </span>
              </div>
              <div className="space-y-1.5">
                {(config.losersItems || []).slice(0, 3).map((item) => (
                  <PreviewItemRow
                    key={item.id}
                    item={item}
                    isDark={isDark}
                    isGlass={isGlass}
                    showMeta={config.showMeta}
                    compact
                    onExclude={onExcludeItem}
                  />
                ))}
              </div>
            </div>
          </div>
        ) : config.items.length === 0 ? (
          <div className={`text-center py-10 text-xs font-medium ${muted}`}>
            No movers matched this filter today.
          </div>
        ) : (
          <div className={compact ? "space-y-1.5" : "space-y-2"}>
            {config.items.map((item) => (
              <PreviewItemRow
                key={item.id}
                item={item}
                isDark={isDark}
                isGlass={isGlass}
                showMeta={config.showMeta}
                compact={compact}
                onExclude={onExcludeItem}
              />
            ))}
          </div>
        )}
      </div>

      {/* Footer */}
      <div className={`pt-2.5 border-t ${isDark ? "border-white/10" : "border-slate-200"} flex items-center justify-between text-[10px] ${muted} relative z-10`}>
        <span className="font-semibold">{config.footerLeft}</span>
        <span>{config.footerRight}</span>
      </div>
    </div>
  );
}
