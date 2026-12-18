import { Marker, Tooltip } from "react-leaflet";
import type { Shelter } from "../../types/disaster";
import { shelterIcon } from "./markerIcons";

/** 避難收容處所：篩選條件以外的點變淡，最近的前幾處標上名次 */
export default function ShelterLayer({
  shelters,
  visibleIds,
  ranks,
  selectedId,
  onSelect,
}: {
  shelters: Shelter[];
  visibleIds: Set<string>;
  ranks: Record<string, number>;
  selectedId: string | null;
  onSelect: (id: string) => void;
}) {
  return (
    <>
      {shelters.map((s) => {
        const visible = visibleIds.has(s.id);
        const selected = s.id === selectedId;
        return (
          <Marker
            key={s.id}
            position={[s.lat, s.lng]}
            icon={shelterIcon(selected, !visible, ranks[s.id])}
            zIndexOffset={selected ? 2400 : visible ? 1200 : 0}
            eventHandlers={{ click: () => onSelect(s.id) }}
            title={s.name}
          >
            <Tooltip direction="top" offset={[0, -14]} className="disaster-tooltip">
              {s.name}
              {s.capacity ? `・可收容 ${s.capacity} 人` : ""}
            </Tooltip>
          </Marker>
        );
      })}
    </>
  );
}
