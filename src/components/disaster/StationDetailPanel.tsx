import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { formatTaiwanDateTime } from "../../services/monitoringService";
import type { StationWithLatest } from "../../types/disaster";

const STATUS_BADGE: Record<StationWithLatest["status"], { label: string; cls: string; hint: string }> = {
  normal: {
    label: "正常更新",
    cls: "normal",
    hint: "觀測時間位於預期更新範圍內（僅代表儀器連線正常，不代表現場絕對安全）。",
  },
  delayed: {
    label: "資料延遲",
    cls: "delayed",
    hint: "已超過該來源預期更新頻率，請留意最後觀測時間，勿直接視為當下數值。",
  },
  warning: {
    label: "達官方警戒",
    cls: "warning",
    hint: "已達經濟部水利署公告之該站警戒水位門檻，請密切注意官方防汛警報。",
  },
  offline: {
    label: "資料中斷／缺失",
    cls: "offline",
    hint: "目前無有效即時回傳值（缺值以 NULL 處理不補 0），不得當成即時觀測依據。",
  },
};

interface StationDetailPanelProps {
  station: StationWithLatest;
  onFlyTo: (lat: number, lng: number) => void;
}

export default function StationDetailPanel({ station, onFlyTo }: StationDetailPanelProps) {
  const badge = STATUS_BADGE[station.status];
  const latest = station.latest;

  const rainBreakdown =
    station.stationType === "rainfall"
      ? [
          { name: "10分", mm: latest?.rain10min ?? null },
          { name: "1h", mm: latest?.rain1h ?? null },
          { name: "3h", mm: latest?.rain3h ?? null },
          { name: "6h", mm: latest?.rain6h ?? null },
          { name: "12h", mm: latest?.rain12h ?? null },
          { name: "24h", mm: latest?.rain24h ?? null },
        ]
      : [];

  const historySeries = station.history.map((h) => ({
    time: new Date(h.observedAt).toLocaleTimeString("zh-TW", {
      timeZone: "Asia/Taipei",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }),
    rain1h: h.rain1h,
    rain24h: h.rain24h,
    waterLevel: h.waterLevel,
  }));

  return (
    <div className="station-detail-card">
      <div className="station-detail-head">
        <div>
          <h4>
            {station.stationType === "rainfall" ? "🌧️ " : "🌊 "}
            {station.stationName}
            <span className="station-code">#{station.stationCode}</span>
          </h4>
          <p className="station-sub">
            {station.township} · {station.riverOrArea}
            {station.altitudeMeters ? ` · 海拔 ${station.altitudeMeters}m` : ""}
          </p>
        </div>
        <button
          type="button"
          className="disaster-mini-btn"
          onClick={() => onFlyTo(station.latitude, station.longitude)}
        >
          定位測站
        </button>
      </div>

      <div className="station-status-row">
        <span className={`disaster-chip ${badge.cls}`}>{badge.label}</span>
        {station.warningBadge && <span className="disaster-chip warning">{station.warningBadge}</span>}
        <span className="station-time">
          觀測時間：{formatTaiwanDateTime(latest?.observedAt)}（臺灣時間）
        </span>
      </div>
      <p className="station-status-hint">{badge.hint}</p>

      {station.stationType === "rainfall" ? (
        <>
          <div className="station-metrics-grid">
            {rainBreakdown.map((item) => (
              <div key={item.name} className="metric-cell">
                <span className="metric-label">{item.name}累積</span>
                <strong className="metric-val">
                  {item.mm !== null ? `${item.mm.toFixed(1)} mm` : "NULL"}
                </strong>
              </div>
            ))}
          </div>

          {historySeries.length >= 2 ? (
            <div className="station-chart-box">
              <div className="chart-caption">歷史時雨量趨勢（單位：mm，獨立座標軸）</div>
              <ResponsiveContainer width="100%" height={155}>
                <BarChart data={historySeries} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#cbd5e1" />
                  <XAxis dataKey="time" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} unit="mm" />
                  <Tooltip formatter={(value) => [`${value ?? "無資料"} mm`, "1小時雨量"]} />
                  <Bar dataKey="rain1h" fill="#0284c7" radius={[2, 2, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : latest ? (
            <div className="station-chart-box">
              <div className="chart-caption">各時段累積雨量分佈（單位：mm）</div>
              <ResponsiveContainer width="100%" height={145}>
                <BarChart
                  data={rainBreakdown.map((r) => ({ name: r.name, mm: r.mm }))}
                  margin={{ top: 8, right: 8, left: -16, bottom: 0 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#cbd5e1" />
                  <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} unit="mm" />
                  <Tooltip formatter={(value) => [`${value ?? "NULL"} mm`, "累積雨量"]} />
                  <Bar dataKey="mm" fill="#0284c7" radius={[2, 2, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : null}
        </>
      ) : (
        <>
          <div className="station-metrics-grid two-col">
            <div className="metric-cell">
              <span className="metric-label">最新河川水位</span>
              <strong className="metric-val">
                {latest?.waterLevel !== null && latest?.waterLevel !== undefined
                  ? `${latest.waterLevel.toFixed(2)} m`
                  : "NULL"}
              </strong>
            </div>
            <div className="metric-cell">
              <span className="metric-label">官方警戒門檻</span>
              <strong className="metric-val small">
                {station.warningLevels.level1 || station.warningLevels.level2
                  ? `一級 ${station.warningLevels.level1 ?? "--"}m ／ 二級 ${station.warningLevels.level2 ?? "--"}m`
                  : "官方未設定"}
              </strong>
            </div>
          </div>

          {historySeries.length >= 2 && (
            <div className="station-chart-box">
              <div className="chart-caption">歷史水位變化趨勢（單位：m，獨立座標軸）</div>
              <ResponsiveContainer width="100%" height={160}>
                <LineChart data={historySeries} margin={{ top: 8, right: 12, left: -10, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#cbd5e1" />
                  <XAxis dataKey="time" tick={{ fontSize: 11 }} />
                  <YAxis domain={["auto", "auto"]} tick={{ fontSize: 11 }} unit="m" />
                  <Tooltip formatter={(value) => [`${value ?? "NULL"} m`, "水位"]} />
                  {typeof station.warningLevels.level1 === "number" && (
                    <ReferenceLine
                      y={station.warningLevels.level1}
                      stroke="#dc2626"
                      strokeDasharray="4 4"
                      label={{ value: "一級警戒", fill: "#dc2626", fontSize: 10 }}
                    />
                  )}
                  {typeof station.warningLevels.level2 === "number" && (
                    <ReferenceLine
                      y={station.warningLevels.level2}
                      stroke="#d97706"
                      strokeDasharray="4 4"
                      label={{ value: "二級警戒", fill: "#d97706", fontSize: 10 }}
                    />
                  )}
                  <Line
                    type="monotone"
                    dataKey="waterLevel"
                    stroke="#1d4ed8"
                    strokeWidth={2.5}
                    dot={{ r: 3 }}
                    connectNulls={false}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}
        </>
      )}

      <div className="station-source-line">
        資料來源：{station.source}｜集水區：{station.basin}
      </div>
    </div>
  );
}
