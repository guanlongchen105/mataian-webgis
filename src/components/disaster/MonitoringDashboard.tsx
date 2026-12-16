import { useState } from "react";
import { RefreshCw } from "lucide-react";
import {
  formatTaiwanDateTime,
  getRainfallByWindow,
  RAINFALL_WINDOWS,
} from "../../services/monitoringService";
import type { RainfallWindowKey, StationWithLatest } from "../../types/disaster";
import StationDetailPanel from "./StationDetailPanel";

interface MonitoringDashboardProps {
  stations: StationWithLatest[];
  loading: boolean;
  error: string | null;
  notice: string | null;
  lastRefreshedAt: string | null;
  onRefresh: () => void;
  showRainLayer: boolean;
  onToggleRainLayer: (on: boolean) => void;
  showWaterLayer: boolean;
  onToggleWaterLayer: (on: boolean) => void;
  rainWindow: RainfallWindowKey;
  onRainWindowChange: (key: RainfallWindowKey) => void;
  selectedStationId: string | null;
  onSelectStation: (stationId: string) => void;
  onFlyTo: (lat: number, lng: number) => void;
}

export default function MonitoringDashboard({
  stations,
  loading,
  error,
  notice,
  lastRefreshedAt,
  onRefresh,
  showRainLayer,
  onToggleRainLayer,
  showWaterLayer,
  onToggleWaterLayer,
  rainWindow,
  onRainWindowChange,
  selectedStationId,
  onSelectStation,
  onFlyTo,
}: MonitoringDashboardProps) {
  const [filterType, setFilterType] = useState<"all" | "rainfall" | "water_level">("all");

  const rainStations = stations.filter((s) => s.stationType === "rainfall");
  const waterStations = stations.filter((s) => s.stationType === "water_level");

  // 挑選馬太鞍溪代表上游雨量站（馬太安或太安）與下游水位站（馬鞍溪橋）做重點指標卡
  const highlightRain =
    rainStations.find((s) => s.stationCode === "01T660" && s.latest?.rain24h !== null) ??
    rainStations.find((s) => s.latest?.rain24h !== null) ??
    rainStations.find((s) => s.stationCode === "01T660") ??
    rainStations[0];

  const highlightWater =
    waterStations.find((s) => s.stationCode === "2420H036") ?? waterStations[0];

  const selectedStation =
    stations.find((s) => s.id === selectedStationId) ?? highlightWater ?? highlightRain ?? null;

  const filteredList = stations.filter((s) =>
    filterType === "all" ? true : s.stationType === filterType
  );

  const winMeta = RAINFALL_WINDOWS.find((w) => w.key === rainWindow) ?? RAINFALL_WINDOWS[5];

  return (
    <div className="disaster-section">
      <div className="disaster-toolbar-row">
        <div className="disaster-check-inline">
          <label>
            <input
              type="checkbox"
              checked={showRainLayer}
              onChange={(e) => onToggleRainLayer(e.target.checked)}
            />
            <span>雨量站 ({rainStations.length})</span>
          </label>
          <label>
            <input
              type="checkbox"
              checked={showWaterLayer}
              onChange={(e) => onToggleWaterLayer(e.target.checked)}
            />
            <span>水位站 ({waterStations.length})</span>
          </label>
        </div>

        <button
          type="button"
          className="disaster-mini-btn"
          onClick={onRefresh}
          disabled={loading}
          title="重新讀取最新水情"
        >
          <RefreshCw size={13} className={loading ? "spin" : ""} />
          <span>{loading ? "更新中" : "更新"}</span>
        </button>
      </div>

      {lastRefreshedAt && (
        <div className="disaster-refresh-time">
          每 5 分鐘自動更新｜最後讀取：{formatTaiwanDateTime(lastRefreshedAt)}
        </div>
      )}

      {error && <div className="disaster-error-box">{error}</div>}
      {notice && <div className="disaster-info-box">{notice}</div>}

      {/* 流域重點雙指標摘要卡（對應實作計畫第 6 頁儀表板示意） */}
      <div className="hydro-kpi-grid">
        <button
          type="button"
          className="hydro-kpi-card"
          onClick={() => highlightRain && onSelectStation(highlightRain.id)}
        >
          <span className="kpi-value">
            {highlightRain && getRainfallByWindow(highlightRain, rainWindow) !== null
              ? `${getRainfallByWindow(highlightRain, rainWindow)!.toFixed(1)} mm`
              : "尚無即時值"}
          </span>
          <span className="kpi-title">{winMeta.label}</span>
          <span className="kpi-sub">
            {highlightRain ? `${highlightRain.stationName}站（${highlightRain.township}）` : "--"}
          </span>
        </button>

        <button
          type="button"
          className="hydro-kpi-card"
          onClick={() => highlightWater && onSelectStation(highlightWater.id)}
        >
          <span className="kpi-value">
            {highlightWater?.latest?.waterLevel !== null && highlightWater?.latest?.waterLevel !== undefined
              ? `${highlightWater.latest.waterLevel.toFixed(2)} m`
              : "尚無即時值"}
          </span>
          <span className="kpi-title">最新河川水位</span>
          <span className="kpi-sub">
            {highlightWater
              ? `${highlightWater.stationName}（${highlightWater.riverOrArea}）`
              : "--"}
          </span>
        </button>
      </div>

      <div className="disaster-control-group">
        <span className="disaster-label">地圖雨量站顯示時段</span>
        <div className="disaster-pill-row compact">
          {RAINFALL_WINDOWS.map((w) => (
            <button
              key={w.key}
              type="button"
              className={`disaster-pill${rainWindow === w.key ? " active" : ""}`}
              onClick={() => onRainWindowChange(w.key)}
            >
              {w.shortLabel}
            </button>
          ))}
        </div>
      </div>

      {selectedStation && <StationDetailPanel station={selectedStation} onFlyTo={onFlyTo} />}

      <div className="disaster-control-group">
        <div className="disaster-slider-head">
          <span className="disaster-label">流域測站清冊（點選切換圖表與定位）</span>
          <div className="disaster-filter-tabs">
            <button
              type="button"
              className={filterType === "all" ? "active" : ""}
              onClick={() => setFilterType("all")}
            >
              全部
            </button>
            <button
              type="button"
              className={filterType === "water_level" ? "active" : ""}
              onClick={() => setFilterType("water_level")}
            >
              水位
            </button>
            <button
              type="button"
              className={filterType === "rainfall" ? "active" : ""}
              onClick={() => setFilterType("rainfall")}
            >
              雨量
            </button>
          </div>
        </div>

        <ul className="hydro-station-list">
          {filteredList.map((st) => {
            const metric =
              st.stationType === "water_level"
                ? st.latest?.waterLevel !== null && st.latest?.waterLevel !== undefined
                  ? `${st.latest.waterLevel.toFixed(2)} m`
                  : "--"
                : getRainfallByWindow(st, rainWindow) !== null
                ? `${getRainfallByWindow(st, rainWindow)!.toFixed(1)} mm`
                : "--";

            return (
              <li key={st.id} className={selectedStation?.id === st.id ? "selected" : ""}>
                <button
                  type="button"
                  onClick={() => {
                    onSelectStation(st.id);
                    onFlyTo(st.latitude, st.longitude);
                  }}
                >
                  <div className="st-left">
                    <strong>
                      {st.stationType === "water_level" ? "🌊" : "🌧️"} {st.stationName}
                    </strong>
                    <span>
                      {st.township} · {st.riverOrArea}
                    </span>
                  </div>
                  <div className="st-right">
                    <strong>{metric}</strong>
                    <span className={`st-dot ${st.status}`}>
                      {st.status === "normal"
                        ? "正常"
                        : st.status === "warning"
                        ? "警戒"
                        : st.status === "delayed"
                        ? "延遲"
                        : "待同步"}
                    </span>
                  </div>
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}
