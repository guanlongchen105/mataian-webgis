import L from "leaflet";
import { Marker, Popup } from "react-leaflet";
import { formatTaiwanDateTime } from "../../services/monitoringService";
import type { StationWithLatest } from "../../types/disaster";

const STATUS_TEXT: Record<StationWithLatest["status"], string> = {
  normal: "正常更新（不代表現場安全）",
  delayed: "資料延遲",
  warning: "達官方警戒水位",
  offline: "資料中斷／缺失",
};

function getWaterPinColor(status: StationWithLatest["status"]): string {
  switch (status) {
    case "warning":
      return "#dc2626";
    case "delayed":
      return "#d97706";
    case "offline":
      return "#64748b";
    case "normal":
      return "#1d4ed8";
  }
}

interface WaterLevelLayerProps {
  enabled: boolean;
  stations: StationWithLatest[];
  selectedStationId: string | null;
  onSelectStation: (stationId: string) => void;
}

export default function WaterLevelLayer({
  enabled,
  stations,
  selectedStationId,
  onSelectStation,
}: WaterLevelLayerProps) {
  if (!enabled) return null;

  const waterStations = stations.filter((s) => s.stationType === "water_level");

  return (
    <>
      {waterStations.map((st) => {
        const wl = st.latest?.waterLevel ?? null;
        const color = getWaterPinColor(st.status);
        const isSelected = st.id === selectedStationId;
        const valText = wl !== null ? `${wl.toFixed(2)}m` : "--";

        const icon = L.divIcon({
          className: "hydro-marker-wrapper",
          html: `<div class="hydro-marker water${isSelected ? " selected" : ""}${st.status === "warning" ? " alert" : ""}" style="--pin-color:${color}">
            <span class="hydro-marker-val">${valText}</span>
            <span class="hydro-marker-name">${st.stationName}</span>
          </div>`,
          iconSize: [86, 38],
          iconAnchor: [43, 19],
        });

        const { level1, level2, level3 } = st.warningLevels;
        const thresholdSummary =
          level1 || level2 || level3
            ? [
                level1 ? `一級 ${level1}m` : null,
                level2 ? `二級 ${level2}m` : null,
                level3 ? `三級 ${level3}m` : null,
              ]
                .filter(Boolean)
                .join("／")
            : "水利署公開站況未設定固定警戒值";

        return (
          <Marker
            key={st.id}
            position={[st.latitude, st.longitude]}
            icon={icon}
            zIndexOffset={isSelected ? 1600 : 500}
            eventHandlers={{
              click: () => onSelectStation(st.id),
            }}
          >
            <Popup>
              <div style={{ fontSize: "13px", minWidth: "220px", lineHeight: 1.5 }}>
                <div style={{ fontWeight: 800, fontSize: "15px", marginBottom: "4px", color: "#0f172a" }}>
                  🌊 水位站：{st.stationName}（{st.stationCode}）
                </div>
                <p style={{ margin: "0 0 3px" }}>
                  <strong>河川／位置：</strong>
                  {st.riverOrArea}（{st.township}）
                </p>
                <p style={{ margin: "0 0 3px" }}>
                  <strong>最新水位：</strong>
                  <span style={{ fontWeight: 800, color }}>
                    {wl !== null ? `${wl.toFixed(2)} m` : "無有效觀測（NULL）"}
                  </span>
                </p>
                <p style={{ margin: "0 0 3px" }}>
                  <strong>官方警戒門檻：</strong>
                  {thresholdSummary}
                </p>
                {st.warningBadge && (
                  <p style={{ margin: "0 0 3px", color: "#b91c1c", fontWeight: 800 }}>
                    ⚠️ {st.warningBadge}
                  </p>
                )}
                <p style={{ margin: "0 0 3px" }}>
                  <strong>觀測時間（臺灣）：</strong>
                  {formatTaiwanDateTime(st.latest?.observedAt)}
                </p>
                <p style={{ margin: "0 0 4px" }}>
                  <strong>狀態：</strong>
                  {STATUS_TEXT[st.status]}
                </p>
                <p style={{ margin: 0, fontSize: "11px", color: "#64748b" }}>來源：{st.source}</p>
              </div>
            </Popup>
          </Marker>
        );
      })}
    </>
  );
}
