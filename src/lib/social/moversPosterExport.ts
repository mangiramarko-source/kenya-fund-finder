import {
  MOVERS_DIMENSIONS,
  type MoversAspectRatio,
  type MoversCardStyle,
  type MoversItem,
  type MoversSlideKind,
  type MoversTheme,
} from "./moversStudio";

export interface MoversPosterRenderConfig {
  aspectRatio: MoversAspectRatio;
  theme: MoversTheme;
  cardStyle?: MoversCardStyle;
  slideKind: MoversSlideKind;
  headline: string;
  badgeText: string;
  dateLabel: string;
  handle: string;
  footerLeft: string;
  footerRight: string;
  showMeta: boolean;
  items: MoversItem[];
  /** Used only when slideKind === "combined" */
  gainersItems?: MoversItem[];
  losersItems?: MoversItem[];
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function truncateText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  const ellipsis = "…";
  let low = 0;
  let high = text.length;
  while (low < high) {
    const mid = Math.ceil((low + high) / 2);
    if (ctx.measureText(text.slice(0, mid) + ellipsis).width <= maxWidth) {
      low = mid;
    } else {
      high = mid - 1;
    }
  }
  return text.slice(0, Math.max(0, low)) + ellipsis;
}

const logoImageCache = new Map<string, Promise<HTMLImageElement | null>>();

function loadElementFromSrc(
  src: string,
  useCrossOrigin: boolean,
  timeoutMs: number,
): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    if (useCrossOrigin) {
      img.crossOrigin = "anonymous";
    }
    let settled = false;
    const done = (result: HTMLImageElement | null) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(result);
    };
    const timer = window.setTimeout(() => done(null), timeoutMs);
    img.onload = () => done(img.naturalWidth > 0 ? img : null);
    img.onerror = () => done(null);
    img.src = src;
  });
}

async function fetchAndDecodeImage(url: string, timeoutMs: number): Promise<HTMLImageElement | null> {
  // Fetch as a CORS blob first (with cache: "no-store") so an existing non-CORS
  // <img> cache entry from /funds or /stocks never causes a CORS mismatch on canvas export.
  if (/^https?:\/\//i.test(url)) {
    let objectUrl: string | null = null;
    try {
      const controller = new AbortController();
      const timer = window.setTimeout(() => controller.abort(), timeoutMs);
      const res = await fetch(url, {
        mode: "cors",
        cache: "no-store",
        signal: controller.signal,
      });
      clearTimeout(timer);
      if (res.ok) {
        const blob = await res.blob();
        objectUrl = URL.createObjectURL(blob);
        const img = await loadElementFromSrc(objectUrl, false, timeoutMs);
        URL.revokeObjectURL(objectUrl);
        objectUrl = null;
        if (img) return img;
      }
    } catch {
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    }

    // Fallback: cache-busted anonymous Image load
    const sep = url.includes("?") ? "&" : "?";
    return loadElementFromSrc(`${url}${sep}kff_cors=1`, true, timeoutMs);
  }

  // Same-origin local assets (/images/stocks/..., /apple-touch-icon.png)
  return loadElementFromSrc(url, false, timeoutMs);
}

function loadImageSafe(url: string | null | undefined, timeoutMs = 2000): Promise<HTMLImageElement | null> {
  if (!url) return Promise.resolve(null);
  const existing = logoImageCache.get(url);
  if (existing) return existing;

  const promise = fetchAndDecodeImage(url, timeoutMs).then((img) => {
    // Don't cache transient failures so a retry can succeed later
    if (!img) logoImageCache.delete(url);
    return img;
  });
  logoImageCache.set(url, promise);
  return promise;
}

const BRAND_LOGO_URL = "/icon-512.png?v=20261111";

/** Pre-warms the CORS-safe image cache so clicking Download stays inside the browser's user-gesture window. */
export function preloadMoversLogos(urls: Array<string | null | undefined>) {
  loadImageSafe(BRAND_LOGO_URL);
  urls.forEach((url) => {
    if (url) loadImageSafe(url);
  });
}

function drawCircularLogo(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement | null,
  x: number,
  y: number,
  size: number,
  fallbackBg: string,
  fallbackText: string,
  borderColor: string,
) {
  const cx = x + size / 2;
  const cy = y + size / 2;
  const radius = size / 2;

  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.closePath();
  ctx.clip();

  if (img) {
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(x, y, size, size);
    const scale = Math.max(size / img.naturalWidth, size / img.naturalHeight);
    const dw = img.naturalWidth * scale;
    const dh = img.naturalHeight * scale;
    ctx.drawImage(img, cx - dw / 2, cy - dh / 2, dw, dh);
  } else {
    ctx.fillStyle = fallbackBg;
    ctx.fillRect(x, y, size, size);
    ctx.fillStyle = "#ffffff";
    ctx.font = `800 ${Math.round(size * 0.34)}px Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(fallbackText.slice(0, 4), cx, cy + 1);
  }
  ctx.restore();

  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.strokeStyle = borderColor;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.restore();
}

function drawBrandMark(
  ctx: CanvasRenderingContext2D,
  brandImg: HTMLImageElement | null,
  x: number,
  y: number,
  size: number,
) {
  ctx.save();
  drawRoundedRect(ctx, x, y, size, size, Math.round(size * 0.24));
  ctx.clip();

  if (brandImg) {
    ctx.drawImage(brandImg, x, y, size, size);
  } else {
    ctx.fillStyle = "#059669";
    ctx.fillRect(x, y, size, size);
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = Math.max(3, size * 0.09);
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.moveTo(x + size * 0.24, y + size * 0.66);
    ctx.lineTo(x + size * 0.42, y + size * 0.48);
    ctx.lineTo(x + size * 0.56, y + size * 0.58);
    ctx.lineTo(x + size * 0.76, y + size * 0.34);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x + size * 0.61, y + size * 0.34);
    ctx.lineTo(x + size * 0.76, y + size * 0.34);
    ctx.lineTo(x + size * 0.76, y + size * 0.49);
    ctx.stroke();
  }
  ctx.restore();
}

function drawSparkline(
  ctx: CanvasRenderingContext2D,
  points: number[],
  x: number,
  y: number,
  w: number,
  h: number,
  isPositive: boolean,
  isFlat: boolean,
) {
  if (points.length < 2) return;
  const min = Math.min(...points);
  const max = Math.max(...points);
  const range = max - min;
  const flat = range < 0.0001;

  ctx.save();
  ctx.strokeStyle = isFlat ? "#94a3b8" : isPositive ? "#10b981" : "#ef4444";
  ctx.lineWidth = 4;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.beginPath();

  points.forEach((val, idx) => {
    const px = x + (idx / (points.length - 1)) * w;
    const py = flat ? y + h / 2 : y + h - ((val - min) / range) * (h - 8) - 4;
    if (idx === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  });
  ctx.stroke();
  ctx.restore();
}

function drawItemCard(
  ctx: CanvasRenderingContext2D,
  item: MoversItem,
  logoImg: HTMLImageElement | null,
  x: number,
  y: number,
  w: number,
  h: number,
  isDark: boolean,
  isGlass: boolean,
  showMeta: boolean,
  compact: boolean,
) {
  const fontFamily = `Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif`;
  const titleColor = isDark ? "#ffffff" : "#0f172a";
  const mutedColor = isDark ? (isGlass ? "#b6c9bf" : "#9fb0a8") : "#64748b";
  const dividerColor = isDark ? "rgba(255,255,255,0.12)" : "rgba(15,23,42,0.08)";
  const radius = compact ? 28 : 36;

  ctx.save();
  if (isGlass) {
    ctx.shadowColor = isDark ? "rgba(0, 0, 0, 0.45)" : "rgba(15, 23, 42, 0.08)";
    ctx.shadowBlur = 28;
    ctx.shadowOffsetY = 12;
  }
  drawRoundedRect(ctx, x, y, w, h, radius);
  if (isGlass) {
    const glassGrad = ctx.createLinearGradient(x, y, x + w * 0.4, y + h);
    if (isDark) {
      glassGrad.addColorStop(0, "rgba(255, 255, 255, 0.14)");
      glassGrad.addColorStop(0.45, "rgba(255, 255, 255, 0.05)");
      glassGrad.addColorStop(1, "rgba(0, 0, 0, 0.28)");
    } else {
      glassGrad.addColorStop(0, "rgba(255, 255, 255, 0.88)");
      glassGrad.addColorStop(1, "rgba(248, 250, 252, 0.72)");
    }
    ctx.fillStyle = glassGrad;
  } else {
    ctx.fillStyle = isDark ? "#000000" : "#f8fafc";
  }
  ctx.fill();
  ctx.restore();

  // Card border + specular top edge highlight for Liquid Glass
  ctx.save();
  drawRoundedRect(ctx, x, y, w, h, radius);
  ctx.strokeStyle = isGlass
    ? isDark
      ? "rgba(255, 255, 255, 0.20)"
      : "rgba(255, 255, 255, 0.90)"
    : isDark
      ? "rgba(255, 255, 255, 0.15)"
      : "#e2e8f0";
  ctx.lineWidth = 2;
  ctx.stroke();

  if (isGlass) {
    ctx.clip();
    ctx.beginPath();
    ctx.moveTo(x + radius, y + 1.5);
    ctx.lineTo(x + w - radius, y + 1.5);
    ctx.strokeStyle = isDark ? "rgba(255, 255, 255, 0.34)" : "rgba(255, 255, 255, 0.95)";
    ctx.lineWidth = 2.5;
    ctx.stroke();
  }
  ctx.restore();

  const padX = compact ? 28 : 34;
  const topAreaH = showMeta ? h * 0.64 : h;
  const centerY = y + topAreaH / 2;

  const avatarSize = compact ? 66 : 82;
  const avatarX = x + padX;
  const avatarY = centerY - avatarSize / 2;

  drawCircularLogo(
    ctx,
    logoImg,
    avatarX,
    avatarY,
    avatarSize,
    item.avatarBg,
    item.avatarCode,
    isDark ? "rgba(255,255,255,0.14)" : "rgba(15,23,42,0.1)",
  );

  // Right column: value + delta badge
  const rightX = x + w - padX;
  const valueFontSize = compact ? 27 : 32;
  ctx.font = `800 ${valueFontSize}px ${fontFamily}`;
  ctx.fillStyle = titleColor;
  ctx.textAlign = "right";
  ctx.textBaseline = "middle";
  const valueWidth = ctx.measureText(item.valueText).width;
  ctx.fillText(item.valueText, rightX, centerY - (compact ? 14 : 18));

  // Delta pill
  const arrow = item.isFlat ? "•" : item.isPositive ? "↗" : "↘";
  const deltaLabel = `${arrow} ${item.deltaText}`;
  const deltaFontSize = compact ? 20 : 23;
  ctx.font = `700 ${deltaFontSize}px ${fontFamily}`;
  const deltaTextW = ctx.measureText(deltaLabel).width;
  const pillPadX = compact ? 14 : 16;
  const pillH = compact ? 32 : 36;
  const pillW = deltaTextW + pillPadX * 2;
  const pillX = rightX - pillW;
  const pillY = centerY + (compact ? 5 : 7);

  ctx.save();
  drawRoundedRect(ctx, pillX, pillY, pillW, pillH, pillH / 2);
  if (item.isFlat) {
    ctx.fillStyle = isDark ? "rgba(148,163,184,0.16)" : "rgba(100,116,139,0.12)";
  } else if (item.isPositive) {
    ctx.fillStyle = isDark ? "rgba(16,185,129,0.18)" : "rgba(16,185,129,0.12)";
  } else {
    ctx.fillStyle = isDark ? "rgba(239,68,68,0.18)" : "rgba(239,68,68,0.12)";
  }
  ctx.fill();
  ctx.fillStyle = item.isFlat
    ? mutedColor
    : item.isPositive
      ? isDark
        ? "#34d399"
        : "#059669"
      : isDark
        ? "#f87171"
        : "#dc2626";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(deltaLabel, pillX + pillW / 2, pillY + pillH / 2 + 1);
  ctx.restore();

  // Sparkline
  const rightColW = Math.max(valueWidth, pillW) + 20;
  const sparkW = compact ? 92 : 116;
  const sparkH = compact ? 36 : 44;
  const sparkX = rightX - rightColW - sparkW - 14;
  const sparkY = centerY - sparkH / 2;

  drawSparkline(ctx, item.sparklinePoints, sparkX, sparkY, sparkW, sparkH, item.isPositive, item.isFlat);

  // Left text: primary + secondary
  const textX = avatarX + avatarSize + 22;
  const maxTextW = Math.max(120, sparkX - textX - 20);

  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillStyle = titleColor;
  ctx.font = `800 ${compact ? 27 : 32}px ${fontFamily}`;
  ctx.fillText(truncateText(ctx, item.primaryLabel, maxTextW), textX, centerY - (compact ? 14 : 18));

  ctx.fillStyle = mutedColor;
  ctx.font = `500 ${compact ? 21 : 24}px ${fontFamily}`;
  ctx.fillText(truncateText(ctx, item.secondaryLabel, maxTextW), textX, centerY + (compact ? 17 : 20));

  // Optional bottom metadata row
  if (showMeta) {
    const divY = y + topAreaH;
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(x + padX, divY);
    ctx.lineTo(x + w - padX, divY);
    ctx.strokeStyle = dividerColor;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();

    const metaY = divY + (h - topAreaH) / 2;
    ctx.font = `600 ${compact ? 20 : 22}px ${fontFamily}`;
    ctx.fillStyle = mutedColor;
    ctx.textBaseline = "middle";

    ctx.textAlign = "left";
    const metaCombined = `${item.metaLeft}   •   ${item.metaRight}`;
    ctx.fillText(truncateText(ctx, metaCombined, w - padX * 2 - 200), x + padX, metaY);

    ctx.textAlign = "right";
    ctx.fillText(truncateText(ctx, item.tagLabel, 190), rightX, metaY);
  }
}

export async function renderMoversPosterToBlob(config: MoversPosterRenderConfig): Promise<Blob> {
  const { width, height } = MOVERS_DIMENSIONS[config.aspectRatio];
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Could not initialize 2D canvas context");
  }

  const isDark = config.theme === "dark";
  const isGlass = (config.cardStyle ?? "glass") === "glass";
  const fontFamily = `Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif`;
  const titleColor = isDark ? "#ffffff" : "#0f172a";
  const mutedColor = isDark ? "#9fb0a8" : "#64748b";

  // Preload brand icon + item logos concurrently (CORS-safe)
  const allItems =
    config.slideKind === "combined"
      ? [...(config.gainersItems || []), ...(config.losersItems || [])]
      : config.items;

  const [brandImg, ...loadedLogos] = await Promise.all([
    loadImageSafe(BRAND_LOGO_URL).then((img) => img ?? loadImageSafe("/apple-touch-icon.png?v=20261111")),
    ...allItems.map((it) => loadImageSafe(it.logoUrl)),
  ]);

  const logoMap = new Map<string, HTMLImageElement | null>();
  allItems.forEach((it, idx) => {
    logoMap.set(it.id, loadedLogos[idx] ?? null);
  });

  // 1. Background gradient
  const grad = ctx.createLinearGradient(0, 0, 0, height);
  if (isDark) {
    grad.addColorStop(0, "#133b29");
    grad.addColorStop(0.25, "#112f22");
    grad.addColorStop(0.5, "#0f231a");
    grad.addColorStop(0.75, "#0e1713");
    grad.addColorStop(1, "#0c100e");
  } else {
    grad.addColorStop(0, "#ffffff");
    grad.addColorStop(0.55, "#f8fafc");
    grad.addColorStop(1, "#f1f5f9");
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  if (isDark && isGlass) {
    const topGlow = ctx.createRadialGradient(width * 0.88, height * 0.12, 10, width * 0.88, height * 0.12, 340);
    topGlow.addColorStop(0, "rgba(16, 185, 129, 0.28)");
    topGlow.addColorStop(1, "rgba(16, 185, 129, 0)");
    ctx.fillStyle = topGlow;
    ctx.fillRect(0, 0, width, height);

    const botGlow = ctx.createRadialGradient(width * 0.1, height * 0.82, 10, width * 0.1, height * 0.82, 380);
    botGlow.addColorStop(0, "rgba(5, 150, 105, 0.22)");
    botGlow.addColorStop(1, "rgba(5, 150, 105, 0)");
    ctx.fillStyle = botGlow;
    ctx.fillRect(0, 0, width, height);
  }

  const padX = 60;
  const padTop = config.aspectRatio === "9:16" ? 96 : 56;
  const padBottom = config.aspectRatio === "9:16" ? 88 : 52;
  const contentW = width - padX * 2;

  // 2. Brand header row
  const brandSize = 64;
  drawBrandMark(ctx, brandImg, padX, padTop, brandSize);

  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillStyle = titleColor;
  ctx.font = `800 28px ${fontFamily}`;
  ctx.fillText("KenyaFundFinder", padX + brandSize + 18, padTop + 21);

  ctx.fillStyle = mutedColor;
  ctx.font = `600 22px ${fontFamily}`;
  ctx.fillText(config.handle.trim() || "@kenyafundfinder", padX + brandSize + 18, padTop + 49);

  // Top-right accent badge
  ctx.font = `800 22px ${fontFamily}`;
  const badgeW = ctx.measureText(config.badgeText).width + 44;
  const badgeH = 48;
  const badgeX = width - padX - badgeW;
  const badgeY = padTop + 8;

  ctx.save();
  drawRoundedRect(ctx, badgeX, badgeY, badgeW, badgeH, badgeH / 2);
  if (config.slideKind === "gainers") {
    ctx.fillStyle = isDark ? "rgba(7, 21, 14, 0.92)" : "rgba(16,185,129,0.14)";
    ctx.strokeStyle = isDark ? "rgba(52, 211, 153, 0.65)" : "rgba(16,185,129,0.35)";
  } else if (config.slideKind === "losers") {
    ctx.fillStyle = isDark ? "rgba(34, 9, 11, 0.92)" : "rgba(239,68,68,0.14)";
    ctx.strokeStyle = isDark ? "rgba(248, 113, 113, 0.65)" : "rgba(239,68,68,0.35)";
  } else {
    ctx.fillStyle = isDark ? "rgba(0, 0, 0, 0.40)" : "rgba(15,23,42,0.06)";
    ctx.strokeStyle = isDark ? "rgba(255,255,255,0.16)" : "rgba(15,23,42,0.12)";
  }
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.fillStyle =
    config.slideKind === "gainers"
      ? isDark
        ? "#6ee7b7"
        : "#047857"
      : config.slideKind === "losers"
        ? isDark
          ? "#fca5a5"
          : "#dc2626"
        : isDark
          ? "#d1fae5"
          : "#334155";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(config.badgeText, badgeX + badgeW / 2, badgeY + badgeH / 2 + 1);
  ctx.restore();

  // 3. Headline + Date
  const headlineY = padTop + brandSize + 54;
  ctx.textAlign = "right";
  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = mutedColor;
  ctx.font = `600 25px ${fontFamily}`;
  const dateW = ctx.measureText(config.dateLabel).width;
  ctx.fillText(config.dateLabel, width - padX, headlineY);

  ctx.textAlign = "left";
  ctx.fillStyle = titleColor;
  const headlineSize = config.aspectRatio === "1:1" ? 44 : 52;
  ctx.font = `900 ${headlineSize}px ${fontFamily}`;
  ctx.fillText(truncateText(ctx, config.headline, contentW - dateW - 28), padX, headlineY);

  // 4. Cards stage
  const footerLineY = height - padBottom - 44;
  const stageTop = headlineY + 34;
  const stageBottom = footerLineY - 28;
  const stageH = stageBottom - stageTop;

  if (config.slideKind === "combined") {
    const gItems = (config.gainersItems || []).slice(0, 3);
    const lItems = (config.losersItems || []).slice(0, 3);
    const sectionHeaderH = 38;
    const sectionGap = 24;
    const totalCards = Math.max(1, gItems.length + lItems.length);
    const cardGap = 14;
    const availableForCards = stageH - sectionHeaderH * 2 - sectionGap - cardGap * Math.max(0, totalCards - 2);
    const cardH = Math.min(config.showMeta ? 148 : 112, Math.floor(availableForCards / totalCards));

    let curY = stageTop;
    // Gainers section
    ctx.font = `800 22px ${fontFamily}`;
    ctx.fillStyle = isDark ? "#6ee7b7" : "#059669";
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText("▲ TOP GAINERS", padX + 4, curY + 14);
    curY += sectionHeaderH;

    gItems.forEach((it) => {
      drawItemCard(ctx, it, logoMap.get(it.id) ?? null, padX, curY, contentW, cardH, isDark, isGlass, config.showMeta, true);
      curY += cardH + cardGap;
    });

    curY += sectionGap - cardGap;

    // Losers section
    ctx.font = `800 22px ${fontFamily}`;
    ctx.fillStyle = isDark ? "#fca5a5" : "#dc2626";
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText("▼ TOP LOSERS", padX + 4, curY + 14);
    curY += sectionHeaderH;

    lItems.forEach((it) => {
      drawItemCard(ctx, it, logoMap.get(it.id) ?? null, padX, curY, contentW, cardH, isDark, isGlass, config.showMeta, true);
      curY += cardH + cardGap;
    });
  } else {
    const items = config.items;
    if (items.length === 0) {
      ctx.fillStyle = mutedColor;
      ctx.font = `600 30px ${fontFamily}`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("No movers matched this filter today", width / 2, stageTop + stageH / 2);
    } else {
      const compact = config.aspectRatio === "1:1" && items.length >= 5;
      const gap = compact ? 14 : 22;
      const maxCardH = config.showMeta ? (compact ? 142 : 186) : (compact ? 114 : 148);
      const fitCardH = Math.floor((stageH - gap * (items.length - 1)) / items.length);
      const cardH = Math.min(maxCardH, fitCardH);
      const totalBlockH = cardH * items.length + gap * (items.length - 1);
      let curY = stageTop + Math.max(0, Math.floor((stageH - totalBlockH) / 2));

      items.forEach((it) => {
        drawItemCard(ctx, it, logoMap.get(it.id) ?? null, padX, curY, contentW, cardH, isDark, isGlass, config.showMeta, compact);
        curY += cardH + gap;
      });
    }
  }

  // 5. Footer
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(padX, footerLineY);
  ctx.lineTo(width - padX, footerLineY);
  ctx.strokeStyle = isDark ? "rgba(255,255,255,0.12)" : "rgba(15,23,42,0.1)";
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.restore();

  const footerTextY = footerLineY + 28;
  ctx.font = `700 22px ${fontFamily}`;
  ctx.fillStyle = mutedColor;
  ctx.textBaseline = "middle";
  ctx.textAlign = "left";
  ctx.fillText(config.footerLeft, padX, footerTextY);

  ctx.font = `600 21px ${fontFamily}`;
  ctx.textAlign = "right";
  ctx.fillText(config.footerRight, width - padX, footerTextY);

  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (!blob || blob.size === 0) reject(new Error("Failed to export PNG blob"));
      else resolve(blob);
    }, "image/png");
  });
}

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    crc ^= bytes[i];
    for (let j = 0; j < 8; j++) {
      crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

/** Builds a standard uncompressed (STORE) ZIP archive so multi-slide carousels download as 1 file without browser blocks. */
export async function buildZipBlob(entries: Array<{ name: string; blob: Blob }>): Promise<Blob> {
  const encoder = new TextEncoder();
  const localParts: Uint8Array[] = [];
  const centralParts: Uint8Array[] = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBytes = encoder.encode(entry.name);
    const data = new Uint8Array(await entry.blob.arrayBuffer());
    const checksum = crc32(data);

    const localHeader = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(localHeader.buffer);
    lv.setUint32(0, 0x04034b50, true); // Local file header signature
    lv.setUint16(4, 20, true); // Version needed
    lv.setUint16(6, 0, true); // Flags
    lv.setUint16(8, 0, true); // Compression: STORE
    lv.setUint16(10, 0, true); // Mod time
    lv.setUint16(12, 0, true); // Mod date
    lv.setUint32(14, checksum, true);
    lv.setUint32(18, data.length, true);
    lv.setUint32(22, data.length, true);
    lv.setUint16(26, nameBytes.length, true);
    lv.setUint16(28, 0, true);
    localHeader.set(nameBytes, 30);

    localParts.push(localHeader, data);

    const centralHeader = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(centralHeader.buffer);
    cv.setUint32(0, 0x02014b50, true); // Central directory header signature
    cv.setUint16(4, 20, true); // Version made by
    cv.setUint16(6, 20, true); // Version needed
    cv.setUint16(8, 0, true);
    cv.setUint16(10, 0, true); // STORE
    cv.setUint16(12, 0, true);
    cv.setUint16(14, 0, true);
    cv.setUint32(16, checksum, true);
    cv.setUint32(20, data.length, true);
    cv.setUint32(24, data.length, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint16(30, 0, true);
    cv.setUint16(32, 0, true);
    cv.setUint16(34, 0, true);
    cv.setUint16(36, 0, true);
    cv.setUint32(38, 0, true);
    cv.setUint32(42, offset, true);
    centralHeader.set(nameBytes, 46);

    centralParts.push(centralHeader);
    offset += localHeader.length + data.length;
  }

  const centralSize = centralParts.reduce((sum, part) => sum + part.length, 0);
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true); // End of central directory signature
  ev.setUint16(4, 0, true);
  ev.setUint16(6, 0, true);
  ev.setUint16(8, entries.length, true);
  ev.setUint16(10, entries.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);
  ev.setUint16(20, 0, true);

  return new Blob([...localParts, ...centralParts, eocd], { type: "application/zip" });
}

export function triggerFileDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.rel = "noopener";
  a.style.display = "none";
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

export const triggerPngDownload = triggerFileDownload;
