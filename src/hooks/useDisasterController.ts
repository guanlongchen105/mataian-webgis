import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { DEFAULT_FLOOD_SCENARIO_ID, FLOOD_SCENARIO_LIST } from "../config/floodScenarios";
import { queryAllScenarios } from "../services/floodService";
import {
  extractHazardReports,
  filterShelters,
  loadEvacuationLayers,
  loadShelters,
  rankByDistance,
  type DisasterGeoFile,
  type EvacuationLayers,
} from "../services/shelterService";
import type { DisasterLayerKey, DisasterTab, FloodPointResult, Shelter } from "../types/disaster";
import type { Report } from "../types/report";
import { useMonitoringData } from "./useMonitoringData";

export type RefPoint = { lat: number; lng: number; source: "click" | "locate" | "search" };

export type ShelterFilters = {
  town: "all" | "光復鄉" | "鳳林鎮" | "萬榮鄉";
  hazard: "all" | "水災" | "土石流" | "震災" | "海嘯";
  vulnerableOnly: boolean;
  village: string;
};

const DEFAULT_LAYERS: Record<DisasterLayerKey, boolean> = {
  flood: true,
  stations: true,
  shelters: true,
  hazards: true,
};

/** 災害防救模組的狀態：面板分頁、圖層開關、淹水情境、水情、收容處所與查詢點 */
export function useDisasterController({ active, reports }: { active: boolean; reports: Report[] }) {
  const [tab, setTabState] = useState<DisasterTab>("flood");
  const [layers, setLayers] = useState(DEFAULT_LAYERS);
  const [floodScenarioId, setFloodScenarioId] = useState(DEFAULT_FLOOD_SCENARIO_ID);
  const [floodTransparency, setFloodTransparency] = useState(25);
  const [floodPoint, setFloodPoint] = useState<FloodPointResult | null>(null);
  const floodAbort = useRef<AbortController | null>(null);

  const [selectedStationId, setSelectedStationId] = useState<string | null>(null);
  const [rainRequested, setRainRequested] = useState(false);

  const [shelters, setShelters] = useState<Shelter[]>([]);
  const [sheltersMeta, setSheltersMeta] = useState<DisasterGeoFile["metadata"]>();
  const [evacLayers, setEvacLayers] = useState<EvacuationLayers>({ routes: null, assemblyPoints: null, warningZones: null });
  const [sheltersLoaded, setSheltersLoaded] = useState(false);
  const [shelterFilters, setShelterFilters] = useState<ShelterFilters>({
    town: "all",
    hazard: "水災",
    vulnerableOnly: false,
    village: "",
  });
  const [refPoint, setRefPoint] = useState<RefPoint | null>(null);
  const [selectedShelterId, setSelectedShelterId] = useState<string | null>(null);
  /** 每次要求地圖飛到某處時遞增，讓同一個目標也能再飛一次 */
  const [focus, setFocus] = useState<{ lat: number; lng: number; zoom: number; seq: number } | null>(null);

  const monitoring = useMonitoringData({ enabled: active, includeRain: rainRequested });

  const setTab = useCallback((next: DisasterTab) => {
    setTabState(next);
    if (next === "monitoring") setRainRequested(true);
  }, []);

  useEffect(() => {
    if (!active || sheltersLoaded) return;
    setSheltersLoaded(true);
    loadShelters().then(({ shelters: list, metadata }) => {
      setShelters(list);
      setSheltersMeta(metadata);
    });
    loadEvacuationLayers().then(setEvacLayers);
  }, [active, sheltersLoaded]);

  // 離開災害防救模式時取消進行中的查詢
  useEffect(() => {
    if (!active) floodAbort.current?.abort();
  }, [active]);

  const toggleLayer = useCallback((key: DisasterLayerKey, on?: boolean) => {
    setLayers((prev) => ({ ...prev, [key]: on ?? !prev[key] }));
  }, []);

  const flyTo = useCallback((lat: number, lng: number, zoom = 15) => {
    setFocus((prev) => ({ lat, lng, zoom, seq: (prev?.seq ?? 0) + 1 }));
  }, []);

  const queryFloodAt = useCallback((lat: number, lng: number) => {
    floodAbort.current?.abort();
    const ctrl = new AbortController();
    floodAbort.current = ctrl;
    setFloodPoint({ lat, lng, status: "loading", results: {} });
    let errors = 0;
    queryAllScenarios(
      lat,
      lng,
      (id, hit) => {
        if (hit === "error") errors++;
        setFloodPoint((prev) =>
          prev && prev.lat === lat && prev.lng === lng ? { ...prev, results: { ...prev.results, [id]: hit } } : prev
        );
      },
      ctrl.signal
    ).then(() => {
      if (ctrl.signal.aborted) return;
      setFloodPoint((prev) =>
        prev && prev.lat === lat && prev.lng === lng
          ? { ...prev, status: errors === FLOOD_SCENARIO_LIST.length ? "error" : "done" }
          : prev
      );
    });
  }, []);

  const clearFloodPoint = useCallback(() => {
    floodAbort.current?.abort();
    setFloodPoint(null);
  }, []);

  const selectStation = useCallback(
    (id: string | null, fly = true) => {
      setSelectedStationId(id);
      if (id) {
        setTab("monitoring");
        setLayers((prev) => ({ ...prev, stations: true }));
        const s = monitoring.snapshots.find((x) => x.station.id === id)?.station;
        if (s && fly) flyTo(s.lat, s.lng, 14);
      }
    },
    [flyTo, monitoring.snapshots, setTab]
  );

  const selectShelter = useCallback(
    (id: string | null, fly = true) => {
      setSelectedShelterId(id);
      if (id) {
        setTab("evacuation");
        setLayers((prev) => ({ ...prev, shelters: true }));
        const s = shelters.find((x) => x.id === id);
        if (s && fly) flyTo(s.lat, s.lng, 16);
      }
    },
    [flyTo, setTab, shelters]
  );

  const hazards = useMemo(() => extractHazardReports(reports), [reports]);

  const visibleShelters = useMemo(() => filterShelters(shelters, shelterFilters), [shelters, shelterFilters]);
  const rankedShelters = useMemo(
    () => (refPoint ? rankByDistance(visibleShelters, refPoint) : null),
    [visibleShelters, refPoint]
  );
  /** 最近的前 3 處在地圖上標名次 */
  const shelterRanks = useMemo(
    () => Object.fromEntries((rankedShelters ?? []).slice(0, 3).map((s, i) => [s.id, i + 1])) as Record<string, number>,
    [rankedShelters]
  );
  const villages = useMemo(
    () =>
      Array.from(new Set(shelters.flatMap((s) => s.served_villages.map((v) => `${s.town}|${v}`))))
        .map((key) => {
          const [town, village] = key.split("|");
          return { town, village };
        })
        .sort((a, b) => (a.town === b.town ? a.village.localeCompare(b.village, "zh-Hant") : a.town.localeCompare(b.town, "zh-Hant"))),
    [shelters]
  );

  const floodScenario = FLOOD_SCENARIO_LIST.find((s) => s.id === floodScenarioId) ?? FLOOD_SCENARIO_LIST[0];

  return {
    tab,
    setTab,
    layers,
    toggleLayer,
    floodScenario,
    setFloodScenarioId,
    floodTransparency,
    setFloodTransparency,
    floodPoint,
    queryFloodAt,
    clearFloodPoint,
    monitoring,
    selectedStationId,
    selectStation,
    shelters,
    sheltersMeta,
    evacLayers,
    shelterFilters,
    setShelterFilters,
    refPoint,
    setRefPoint,
    selectedShelterId,
    selectShelter,
    visibleShelters,
    rankedShelters,
    shelterRanks,
    villages,
    hazards,
    focus,
    flyTo,
  };
}

export type DisasterController = ReturnType<typeof useDisasterController>;
