import L from "leaflet";
import { Marker, Popup } from "react-leaflet";
import {
  formatTaiwanDateTime,
  getRainfallByWindow,
  RAINFALL_WINDOWS,
} from "../../services/monitoringService";
import type { RainfallWindowKey, StationWithLatest } from "../../types/disaster";

function getRainPinColor(mm: number | null, status: StationWithLatest["status"]): string {
  if (status === "offline" || mm === null) return "#64748b";
  if (mm >= 200) return "#7f1d1d";
  if (mm >= 80) return "#dc2626";
  if (mm >= 40) return "#ea580c";
  if (mm > 0) return "#0284c7";
  return "#0f766e";
}

const STATUS_TEXT: Record<StationWithLatest["status"], string> = {
  normal: "正常更新",
  delayed: "資料延遲",
  warning: "達官方警戒",
  offline: "資料中斷／缺失",
};

interface RainfallLayerProps {
  enabled: boolean;
  stations: StationWithLatest[];
  windowKey: RainfallWindowKey;
  selectedStationId: string | null;
  onSelectStation: (stationId: string) => void;
}

export default function RainfallLayer({
  enabled,
  stations,
  windowKey,
  selectedStationId,
  onSelectStation,
}: RainfallLayerProps) {
  if (!enabled) return null;

  const rainStations = stations.filter((s) => s.stationType === "rainfall");
  const winMeta = RAINFALL_WINDOWS.find((w) => w.key === windowKey) ?? RAINFALL_WINDOWS[5];

  return (
    <>
      {rainStations.map((st) => {
        const val = getRainfallByWindow(st, windowKey);
        const color = getRainPinColor(val, st.status);
        const isSelected = st.id === selectedStationId;
        const badgeText = val !== null ? `${val.toFixed(1)}` : "--";

        const icon = L.divIcon({
          className: "hydro-marker-wrapper",
          html: `<div class="hydro-marker rain${isSelected ? " selected" : ""}" style="--pin-color:${color}">
            <span class="hydro-marker-val">${badgeText}</span>
            <span class="hydro-marker-name">${st.stationName}</span>
          </div>`,
          iconSize: [76, 36],
          iconAnchor: [38, 18],
        });

        return (
          <Marker
            key={st.id}
            position={[st.latitude, st.longitude]}
            icon={icon}
            zIndexOffset={isSelected ? 1500 : 400}
            eventHandlers={{
              click: () => onSelectStation(st.id),
            }}
          >
            <Popup>
              <div style={{ fontSize: "13px", minWidth: "210px", lineHeight: 1.5 }}>
                <div style={{ fontWeight: 800, fontSize: "15px", marginBottom: "4px", color: "#0f172a" }}>
                  🌧️ 雨量站：{st.stationName}（{st.stationCode}）
                </div>
                <p style={{ margin: "0 0 3px" }}>
                  <strong>位置：</strong>
                  {st.township} · {st.riverOrArea}
                </p>
                <p style={{ margin: "0 0 3px" }}>
                  <strong>{winMeta.label}：</strong>
                  <span style={{ fontWeight: 800, color }}>
                    {val !== null ? `${val.toFixed(1)} mm` : "無有效觀測（NULL）"}
                  </span>
                </p>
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
