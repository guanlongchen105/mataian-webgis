import { useEffect, useMemo, useRef } from "react";
import { Marker, useMap, useMapEvents } from "react-leaflet";
import L from "leaflet";
import { depthClassInfo } from "../../config/floodScenarios";
import type { DisasterController } from "../../hooks/useDisasterController";
import EvacuationRouteLayer from "./EvacuationRouteLayer";
import FloodScenarioLayer from "./FloodScenarioLayer";
import { floodPointIcon, refPointIcon } from "./markerIcons";
import RainfallLayer from "./RainfallLayer";
import ShelterLayer from "./ShelterLayer";
import WaterLevelLayer from "./WaterLevelLayer";

/** 桌機左側防災面板佔的寬度（含間距），地圖置中時要扣掉 */
export const DISASTER_PANEL_WIDTH = 432;

const isNarrow = () => window.innerWidth <= 980;

// 研究區：光復鄉、鳳林鎮與萬榮鄉北段，含馬太鞍溪及萬里溪下游
const STUDY_AREA = L.latLngBounds([23.575, 121.33], [23.76, 121.53]);

/** 災害防救模式的地圖圖層，需放在 MapContainer 裡 */
export default function DisasterLayers({ ctrl }: { ctrl: DisasterController }) {
  const map = useMap();
  const {
    tab,
    layers,
    floodScenario,
    floodTransparency,
    floodPoint,
    queryFloodAt,
    setRefPoint,
    monitoring,
    selectedStationId,
    selectStation,
    shelters,
    visibleShelters,
    shelterRanks,
    selectedShelterId,
    selectShelter,
    refPoint,
    evacLayers,
    hazards,
    focus,
  } = ctrl;

  // 進入災害防救模式時，把研究區放進面板以外的可見範圍
  useEffect(() => {
    const narrow = isNarrow();
    map.flyToBounds(STUDY_AREA, {
      paddingTopLeft: [narrow ? 20 : DISASTER_PANEL_WIDTH + 20, 70],
      paddingBottomRight: [narrow ? 60 : 80, narrow ? Math.round(map.getSize().y * 0.45) : 40],
      duration: 1,
    });
  }, [map]);

  // 選取測站、收容處所時飛過去，讓目標落在面板以外的中央
  const lastSeq = useRef(0);
  useEffect(() => {
    if (!focus || focus.seq === lastSeq.current) return;
    lastSeq.current = focus.seq;
    const point = map.project([focus.lat, focus.lng], focus.zoom);
    const offset = isNarrow() ? L.point(0, Math.round(map.getSize().y * 0.22)) : L.point(-DISASTER_PANEL_WIDTH / 2, 0);
    map.flyTo(map.unproject(point.add(offset), focus.zoom), focus.zoom, { duration: 1 });
  }, [focus, map]);

  // 點地圖：淹水潛勢分頁查詢該點 10 種情境的深度；防災避難分頁設為找最近收容處所的起點
  useMapEvents({
    click(e) {
      if (tab === "flood") queryFloodAt(e.latlng.lat, e.latlng.lng);
      if (tab === "evacuation") setRefPoint({ lat: e.latlng.lat, lng: e.latlng.lng, source: "click" });
    },
  });

  const visibleIds = useMemo(() => new Set(visibleShelters.map((s) => s.id)), [visibleShelters]);

  const currentHit = floodPoint?.results[floodScenario.id];
  const floodLabel =
    floodPoint && currentHit !== undefined
      ? currentHit === "error"
        ? "查詢失敗"
        : currentHit
          ? `${depthClassInfo(currentHit.depthClass)?.label ?? currentHit.depthText}`
          : "不在潛勢範圍"
      : floodPoint
        ? "查詢中…"
        : null;
  const floodColor =
    currentHit && currentHit !== "error" ? depthClassInfo(currentHit.depthClass)?.color ?? null : null;
  const floodIcon = useMemo(() => floodPointIcon(floodLabel, floodColor), [floodLabel, floodColor]);

  return (
    <>
      {layers.flood && (
        <FloodScenarioLayer scenario={floodScenario} opacity={1 - floodTransparency / 100} />
      )}

      <EvacuationRouteLayer layers={evacLayers} hazards={hazards} showHazards={layers.hazards} />

      {layers.shelters && (
        <ShelterLayer
          shelters={shelters}
          visibleIds={visibleIds}
          ranks={shelterRanks}
          selectedId={selectedShelterId}
          onSelect={(id) => selectShelter(id, false)}
        />
      )}

      {layers.stations && (
        <>
          <WaterLevelLayer
            snapshots={monitoring.snapshots}
            selectedId={selectedStationId}
            onSelect={(id) => selectStation(id, false)}
          />
          <RainfallLayer stations={monitoring.cwaStations} />
        </>
      )}

      {tab === "flood" && floodPoint && (
        <Marker position={[floodPoint.lat, floodPoint.lng]} icon={floodIcon} interactive={false} zIndexOffset={3000} />
      )}

      {refPoint && (
        <Marker position={[refPoint.lat, refPoint.lng]} icon={refPointIcon} interactive={false} zIndexOffset={2800} />
      )}
    </>
  );
}
