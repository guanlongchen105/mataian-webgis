import { formatTaipeiHour, formatTaipeiShort } from "../../lib/geo";
import type { HistoryPoint, RainPoint, WaterStation } from "../../types/disaster";

const W = 360;
const PAD = { l: 34, r: 10, t: 12, b: 24 };

const niceMax = (v: number) => {
  if (v <= 2) return 2;
  if (v <= 5) return 5;
  if (v <= 10) return 10;
  const mag = 10 ** Math.floor(Math.log10(v));
  return Math.ceil(v / mag) * mag;
};

/** 逐時雨量柱狀圖（mm）。缺值以灰色短線標示，不畫成 0 */
export function RainBarChart({ series, height = 150 }: { series: RainPoint[]; height?: number }) {
  if (!series.length) return <p className="dz-empty">沒有雨量資料</p>;
  const values = series.map((p) => p.value ?? 0);
  const max = niceMax(Math.max(...values));
  const innerW = W - PAD.l - PAD.r;
  const innerH = height - PAD.t - PAD.b;
  const step = innerW / series.length;
  const barW = Math.max(2, step * 0.7);
  const y = (v: number) => PAD.t + innerH - (v / max) * innerH;
  const ticks = [0, max / 2, max];
  const total = series.reduce((a, p) => a + (p.value ?? 0), 0);

  return (
    <svg
      className="dz-chart"
      viewBox={`0 0 ${W} ${height}`}
      role="img"
      aria-label={`過去 ${series.length} 小時逐時雨量，合計約 ${total.toFixed(1)} 毫米`}
    >
      {ticks.map((t) => (
        <g key={t}>
          <line x1={PAD.l} x2={W - PAD.r} y1={y(t)} y2={y(t)} className="dz-grid" />
          <text x={PAD.l - 6} y={y(t) + 4} className="dz-axis" textAnchor="end">
            {Number.isInteger(t) ? t : t.toFixed(1)}
          </text>
        </g>
      ))}
      <text x={4} y={PAD.t - 2} className="dz-axis unit">mm</text>
      {series.map((p, i) => {
        const x = PAD.l + i * step + (step - barW) / 2;
        if (p.value === null) {
          return <rect key={i} x={x} y={y(0) - 3} width={barW} height={3} className="dz-bar-missing" />;
        }
        const h = Math.max(p.value > 0 ? 1.5 : 0, y(0) - y(p.value));
        return (
          <rect key={i} x={x} y={y(0) - h} width={barW} height={h} className="dz-bar">
            <title>{`${formatTaipeiShort(p.time)} · ${p.value} mm`}</title>
          </rect>
        );
      })}
      {series.map((p, i) =>
        i % 6 === 0 || i === series.length - 1 ? (
          <text key={`t${i}`} x={PAD.l + i * step + step / 2} y={height - 6} className="dz-axis" textAnchor="middle">
            {formatTaipeiHour(p.time)}
          </text>
        ) : null
      )}
    </svg>
  );
}

/** 水位折線圖，並畫出官方警戒水位線 */
export function LevelLineChart({
  points,
  station,
  height = 160,
}: {
  points: HistoryPoint[];
  station: WaterStation;
  height?: number;
}) {
  const valid = points.filter((p): p is { time: Date; value: number } => p.value !== null);
  if (valid.length < 2) return <p className="dz-empty">歷史資料不足</p>;
  const thresholds = [station.alert2, station.alert1].filter((v): v is number => v !== null);
  const all = [...valid.map((p) => p.value), ...thresholds];
  const lo = Math.floor((Math.min(...all) - 0.3) * 2) / 2;
  const hi = Math.ceil((Math.max(...all) + 0.3) * 2) / 2;
  const t0 = valid[0].time.getTime();
  const t1 = valid[valid.length - 1].time.getTime();
  const innerW = W - PAD.l - PAD.r;
  const innerH = height - PAD.t - PAD.b;
  const x = (t: number) => PAD.l + ((t - t0) / Math.max(1, t1 - t0)) * innerW;
  const y = (v: number) => PAD.t + innerH - ((v - lo) / (hi - lo)) * innerH;
  const path = valid.map((p, i) => `${i ? "L" : "M"}${x(p.time.getTime()).toFixed(1)},${y(p.value).toFixed(1)}`).join("");

  return (
    <svg className="dz-chart" viewBox={`0 0 ${W} ${height}`} role="img" aria-label="過去 24 小時水位變化">
      {[lo, (lo + hi) / 2, hi].map((t) => (
        <g key={t}>
          <line x1={PAD.l} x2={W - PAD.r} y1={y(t)} y2={y(t)} className="dz-grid" />
          <text x={PAD.l - 6} y={y(t) + 4} className="dz-axis" textAnchor="end">
            {t.toFixed(1)}
          </text>
        </g>
      ))}
      <text x={4} y={PAD.t - 2} className="dz-axis unit">m</text>
      {station.alert2 !== null && (
        <line x1={PAD.l} x2={W - PAD.r} y1={y(station.alert2)} y2={y(station.alert2)} className="dz-threshold a2" />
      )}
      {station.alert1 !== null && (
        <line x1={PAD.l} x2={W - PAD.r} y1={y(station.alert1)} y2={y(station.alert1)} className="dz-threshold a1" />
      )}
      <path d={path} className="dz-line" />
      <text x={PAD.l} y={height - 6} className="dz-axis">{formatTaipeiShort(valid[0].time)}</text>
      <text x={W - PAD.r} y={height - 6} className="dz-axis" textAnchor="end">
        {formatTaipeiShort(valid[valid.length - 1].time)}
      </text>
    </svg>
  );
}

/** 最新水位與官方警戒水位的相對位置 */
export function WaterLevelGauge({ level, station }: { level: number; station: WaterStation }) {
  const a1 = station.alert1;
  const a2 = station.alert2;
  if (a1 === null && a2 === null) return null;
  const top = Math.max(level, a1 ?? a2!) + 0.6;
  const bottom = Math.min(level, a2 ?? a1!) - 3;
  const pct = (v: number) => `${Math.min(100, Math.max(0, ((v - bottom) / (top - bottom)) * 100))}%`;
  const nearest = a2 ?? a1!;
  const gap = nearest - level;

  return (
    <div className="dz-gauge" aria-label="水位與警戒水位比較">
      <div className="dz-gauge-track">
        <div className="dz-gauge-fill" style={{ width: pct(level) }} />
        {a2 !== null && (
          <span className="dz-gauge-mark a2" style={{ left: pct(a2) }}>
            <em>二級 {a2}</em>
          </span>
        )}
        {a1 !== null && (
          <span className="dz-gauge-mark a1" style={{ left: pct(a1) }}>
            <em>一級 {a1}</em>
          </span>
        )}
      </div>
      <p className="dz-gauge-note">
        {gap > 0
          ? `距${a2 !== null ? "二級" : "一級"}警戒水位還有 ${gap.toFixed(2)} 公尺`
          : `已達${a1 !== null && level >= a1 ? "一級" : "二級"}警戒水位`}
      </p>
    </div>
  );
}
