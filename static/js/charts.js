/** Clean responsive SVG charts (Line chart for multi-quiz topic progress). */
import { escapeHtml } from "./api.js";

const PALETTE = ["#6366f1", "#8b5cf6", "#3b82f6", "#10b981", "#f59e0b", "#ec4899"];

/**
 * Render an interactive multi-series SVG line chart showing score progression across tests.
 * seriesList: [{ name: string, color?: string, points: [{ label: string, value: number }] }]
 */
export function renderTopicLineChart(seriesList, options = {}) {
  const validSeries = (seriesList || []).filter((s) => s.points && s.points.length > 0);
  if (!validSeries.length) {
    return `<div style="padding:36px 16px;text-align:center;color:var(--text-muted);">Take at least one quiz to visualize your topic progress chart.</div>`;
  }

  const width = options.width || 680;
  const height = options.height || 260;
  const padL = 44;
  const padR = 24;
  const padT = 22;
  const padB = 38;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  const maxLen = Math.max(...validSeries.map((s) => s.points.length), 2);
  const xFor = (idx, count) => {
    if (count === 1) return padL + plotW / 2;
    return padL + (idx / (maxLen - 1)) * plotW;
  };
  const yFor = (val) => padT + plotH - (Math.max(0, Math.min(100, val)) / 100) * plotH;

  // Horizontal gridlines at 0, 25, 50, 65 (target threshold), 75, 100
  const yTicks = [0, 25, 50, 75, 100];
  const gridSvg = yTicks
    .map((t) => {
      const y = yFor(t);
      return `
        <line x1="${padL}" y1="${y}" x2="${width - padR}" y2="${y}" stroke="#e5e9f5" stroke-width="1"/>
        <text x="${padL - 8}" y="${y + 4}" text-anchor="end" font-size="11" fill="#7f87a6">${t}%</text>
      `;
    })
    .join("");

  const thresholdY = yFor(65);
  const thresholdSvg = `
    <line x1="${padL}" y1="${thresholdY}" x2="${width - padR}" y2="${thresholdY}" stroke="#f59e0b" stroke-width="1.2" stroke-dasharray="5 4" opacity="0.75"/>
    <text x="${width - padR}" y="${thresholdY - 5}" text-anchor="end" font-size="10" fill="#b45309">Weakness threshold (65%)</text>
  `;

  // X-axis labels
  const xLabels = Array.from({ length: maxLen }, (_, i) => {
    const x = xFor(i, maxLen);
    return `<text x="${x}" y="${height - 12}" text-anchor="middle" font-size="11" fill="#7f87a6">Test ${i + 1}</text>`;
  }).join("");

  const pathsSvg = validSeries
    .map((series, sIdx) => {
      const color = series.color || PALETTE[sIdx % PALETTE.length];
      const pts = series.points.map((p, idx) => ({
        x: xFor(idx, series.points.length === 1 ? 1 : maxLen),
        y: yFor(p.value),
        val: p.value,
        label: p.label || `Test ${idx + 1}`,
      }));

      const pathD = pts.map((p, i) => `${i === 0 ? "M" : "L"} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(" ");
      const dots = pts
        .map(
          (p) => `
          <g>
            <circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="5" fill="#fff" stroke="${color}" stroke-width="2.8">
              <title>${escapeHtml(series.name)} — ${escapeHtml(p.label)}: ${p.val}%</title>
            </circle>
            <text x="${p.x.toFixed(1)}" y="${(p.y - 10).toFixed(1)}" text-anchor="middle" font-size="10.5" font-weight="650" fill="${color}">${Math.round(p.val)}%</text>
          </g>
        `
        )
        .join("");

      return `
        ${pts.length > 1 ? `<path d="${pathD}" fill="none" stroke="${color}" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/>` : ""}
        ${dots}
      `;
    })
    .join("");

  const legend = validSeries
    .map((s, idx) => {
      const color = s.color || PALETTE[idx % PALETTE.length];
      return `<span class="row" style="gap:6px;font-size:0.8rem;font-weight:600;color:var(--text-secondary);">
        <span style="width:10px;height:10px;border-radius:50%;background:${color};display:inline-block;"></span>
        ${escapeHtml(s.name)}
      </span>`;
    })
    .join("");

  return `
    <div>
      <svg viewBox="0 0 ${width} ${height}" style="width:100%;height:auto;display:block;overflow:visible;">
        ${gridSvg}
        ${thresholdSvg}
        ${xLabels}
        ${pathsSvg}
      </svg>
      <div class="row" style="gap:14px;margin-top:8px;justify-content:center;">${legend}</div>
    </div>
  `;
}

export function scoreColor(pct) {
  if (pct === null || pct === undefined) return "#94a3b8";
  if (pct >= 80) return "#10b981";
  if (pct >= 65) return "#3b82f6";
  return "#ef4444";
}
