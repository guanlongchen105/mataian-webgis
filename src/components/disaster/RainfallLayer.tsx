import { Marker, Tooltip } from "react-leaflet";
import { formatTaipeiShort } from "../../lib/geo";
import type { CwaRainStation } from "../../services/monitoringService";
import { rainStationIcon } from "./markerIcons";

/**
 * 氣象署雨量站（經 Supabase Edge Function fetch-rainfall 寫入資料庫）。
 * 後端尚未部署或沒有近 3 小時的資料時，這個圖層不會出現任何點。
 */
export default function RainfallLayer({ stations }: { stations: CwaRainStation[] }) {
  return (
    <>
      {stations.map((s) => (
        <Marker
          key={s.id}
          position={[s.lat, s.lng]}
          icon={rainStationIcon(s.name, s.rain24h !== null ? `${s.rain24h} mm` : "—")}
          zIndexOffset={1000}
        >
          <Tooltip direction="top" offset={[0, -12]} className="disaster-tooltip">
            氣象署 {s.name}・24 小時累積雨量 {s.rain24h ?? "—"} mm・1 小時 {s.rain1h ?? "—"} mm・觀測 {formatTaipeiShort(s.observedAt)}
          </Tooltip>
        </Marker>
      ))}
    </>
  );
}
