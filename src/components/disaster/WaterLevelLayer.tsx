import { useMemo } from "react";
import { Marker, Tooltip } from "react-leaflet";
import type { StationSnapshot } from "../../types/disaster";
import { waterStationIcon } from "./markerIcons";
import { ALERT_TEXT, FRESHNESS_TEXT, formatLevel } from "./statusText";

/** 水位站：顯示最新水位，顏色依官方警戒比較結果，資料延遲或中斷時變灰 */
export default function WaterLevelLayer({
  snapshots,
  selectedId,
  onSelect,
}: {
  snapshots: StationSnapshot[];
  selectedId: string | null;
  onSelect: (id: string) => void;
}) {
  const icons = useMemo(
    () =>
      Object.fromEntries(
        snapshots.map((s) => [
          s.station.id,
          waterStationIcon({
            name: s.station.name,
            levelText: formatLevel(s.reading),
            alert: s.alert,
            freshness: s.freshness,
            selected: s.station.id === selectedId,
          }),
        ])
      ),
    [snapshots, selectedId]
  );

  return (
    <>
      {snapshots.map((s) => (
        <Marker
          key={s.station.id}
          position={[s.station.lat, s.station.lng]}
          icon={icons[s.station.id]}
          zIndexOffset={s.station.id === selectedId ? 2500 : 1500}
          eventHandlers={{ click: () => onSelect(s.station.id) }}
          title={`${s.station.name} 水位站`}
        >
          <Tooltip direction="top" offset={[0, -18]} className="disaster-tooltip">
            {s.station.name}（{s.station.river}）・{ALERT_TEXT[s.alert]}・{FRESHNESS_TEXT[s.freshness]}
          </Tooltip>
        </Marker>
      ))}
    </>
  );
}
