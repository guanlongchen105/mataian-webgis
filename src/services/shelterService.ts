import {
  booleanIntersects,
  booleanPointInPolygon,
  buffer,
  distance,
  length,
  lineString,
  point,
  polygon,
} from "@turf/turf";
import type { Feature, FeatureCollection, MultiPolygon, Polygon as GeoPolygon } from "geojson";
import { supabase } from "../lib/supabase";
import type {
  AssemblyPointCollection,
  DisasterMetadata,
  EvacuationRouteCollection,
  RouteBlockageAlert,
  ShelterCollection,
  ShelterOpenStatus,
  ShelterProperties,
  ShelterStatusRecord,
  WarningZoneCollection,
} from "../types/disaster";
import type { Report } from "../types/report";

export interface EvacuationStaticBundle {
  shelters: ShelterCollection;
  assemblyPoints: AssemblyPointCollection;
  routes: EvacuationRouteCollection;
  warningZones: WarningZoneCollection;
  guangfuBoundary: FeatureCollection | null;
  metadata: DisasterMetadata | null;
}

const EMPTY_FC = { type: "FeatureCollection" as const, features: [] };

async function fetchJsonOrDefault<T>(url: string, fallback: T): Promise<T> {
  try {
    const res = await fetch(url);
    if (!res.ok) return fallback;
    return (await res.json()) as T;
  } catch {
    return fallback;
  }
}

export async function fetchEvacuationStaticBundle(): Promise<EvacuationStaticBundle> {
  const base = import.meta.env.BASE_URL;
  const [shelters, assemblyPoints, routes, warningZones, guangfuBoundary, metadata] =
    await Promise.all([
      fetchJsonOrDefault<ShelterCollection>(`${base}disaster/shelters.geojson`, EMPTY_FC),
      fetchJsonOrDefault<AssemblyPointCollection>(`${base}disaster/assembly_points.geojson`, EMPTY_FC),
      fetchJsonOrDefault<EvacuationRouteCollection>(`${base}disaster/evacuation_routes.geojson`, EMPTY_FC),
      fetchJsonOrDefault<WarningZoneCollection>(`${base}disaster/warning_zones.geojson`, EMPTY_FC),
      fetchJsonOrDefault<FeatureCollection | null>(`${base}guangfu_boundary.geojson`, null),
      fetchJsonOrDefault<DisasterMetadata | null>(`${base}disaster/metadata.json`, null),
    ]);

  return {
    shelters,
    assemblyPoints,
    routes,
    warningZones,
    guangfuBoundary,
    metadata,
  };
}

interface DbShelterStatusRow {
  shelter_id: string;
  status: ShelterOpenStatus;
  current_occupancy: number | null;
  capacity: number | null;
  source_updated_at: string | null;
  fetched_at: string | null;
  note: string | null;
}

export async function fetchShelterStatusMap(): Promise<Map<string, ShelterStatusRecord>> {
  const map = new Map<string, ShelterStatusRecord>();
  try {
    const { data, error } = await supabase.from("shelter_status").select("*");
    if (error || !data) return map;
    for (const row of data as DbShelterStatusRow[]) {
      map.set(row.shelter_id, {
        shelterId: row.shelter_id,
        status: row.status,
        currentOccupancy: row.current_occupancy,
        capacity: row.capacity,
        sourceUpdatedAt: row.source_updated_at,
        fetchedAt: row.fetched_at,
        note: row.note,
      });
    }
  } catch {
    // 若尚未部署 shelter_status 表，預設各處所為 unconfirmed（未確認，不代表關閉）
  }
  return map;
}

export interface HazardReportItem {
  lat: number;
  lng: number;
  reportDate: string;
  summary: string;
  polygonCoords: [number, number][] | null;
  isRoadHazard: boolean;
}

const ROAD_HAZARD_KEYWORDS = [
  "道路中斷",
  "路斷",
  "中斷",
  "封閉",
  "封路",
  "積水",
  "淹水",
  "橋",
  "坍方",
  "土石",
  "泥砂",
  "泥沙",
  "無法通行",
  "受阻",
  "[🚨即時災情]",
];

function parseReportPolygon(address: string): [number, number][] | null {
  if (!address) return null;
  const match = address.match(/災害範圍 \(多邊形點位\): (\[\[.*?\]\])/);
  if (!match?.[1]) return null;
  try {
    return JSON.parse(match[1]) as [number, number][];
  } catch {
    return null;
  }
}

export function extractRoadHazardReports(reports: Report[]): HazardReportItem[] {
  const items: HazardReportItem[] = [];
  for (const r of reports) {
    if (r.lat === null || r.lng === null) continue;
    const rawAddr = r.address || "";
    const cleanText = rawAddr.split(/ ?\| ?災害範圍 \(多邊形點位\):|^災害範圍 \(多邊形點位\):/)[0] || "災情回報點位";
    const poly = parseReportPolygon(rawAddr);
    const isRoadHazard =
      ROAD_HAZARD_KEYWORDS.some((kw) => rawAddr.includes(kw)) ||
      r.hasLandDamage === "是" ||
      poly !== null;

    if (!isRoadHazard) continue;

    items.push({
      lat: r.lat,
      lng: r.lng,
      reportDate: r.reportDate || "未標日期",
      summary: cleanText.slice(0, 70),
      polygonCoords: poly,
      isRoadHazard,
    });
  }
  return items;
}

/**
 * 使用 @turf/turf 計算各疏散路線長度並檢查是否與道路中斷／積水災情回報範圍交集
 */
export function analyzeRoutesAndBlockages(
  routes: EvacuationRouteCollection,
  hazards: HazardReportItem[]
): {
  routeLengthsKm: Map<string, number>;
  alertsByRoute: Map<string, RouteBlockageAlert[]>;
} {
  const routeLengthsKm = new Map<string, number>();
  const alertsByRoute = new Map<string, RouteBlockageAlert[]>();

  if (!routes.features.length) {
    return { routeLengthsKm, alertsByRoute };
  }

  // 先把每筆災情轉成 65 公尺緩衝多邊形（若原本為多邊形則閉合轉 GeoJSON Polygon）
  const hazardShapes = hazards
    .map((h) => {
      try {
        if (h.polygonCoords && h.polygonCoords.length >= 3) {
          const ring = h.polygonCoords.map(([lat, lng]) => [lng, lat]);
          const first = ring[0];
          const last = ring[ring.length - 1];
          if (first[0] !== last[0] || first[1] !== last[1]) ring.push(first);
          return { hazard: h, geom: polygon([ring]) };
        }
        const buffered = buffer(point([h.lng, h.lat]), 0.065, { units: "kilometers" });
        return buffered ? { hazard: h, geom: buffered } : null;
      } catch {
        return null;
      }
    })
    .filter((x): x is NonNullable<typeof x> => x !== null);

  for (const feat of routes.features) {
    const rid = feat.properties.route_id;
    try {
      const line = lineString(feat.geometry.coordinates);
      const km = length(line, { units: "kilometers" });
      routeLengthsKm.set(rid, km);

      const hits: RouteBlockageAlert[] = [];
      for (const hs of hazardShapes) {
        if (booleanIntersects(line, hs.geom)) {
          const dKm = distance(point([hs.hazard.lng, hs.hazard.lat]), point(feat.geometry.coordinates[0]), {
            units: "kilometers",
          });
          hits.push({
            routeId: rid,
            routeName: feat.properties.route_name,
            reason: "路線鄰近或穿過災情／通阻回報範圍",
            reportDate: hs.hazard.reportDate,
            reportSummary: hs.hazard.summary,
            distanceMeters: Math.round(dKm * 1000),
          });
        }
      }
      if (hits.length > 0) {
        alertsByRoute.set(rid, hits);
      }
    } catch {
      // ignore invalid route geometry
    }
  }

  return { routeLengthsKm, alertsByRoute };
}

export interface LocationEvacuationCheck {
  inGuangfuBoundary: boolean;
  matchedWarningZones: string[];
  nearestShelters: {
    properties: ShelterProperties;
    lat: number;
    lng: number;
    straightDistanceKm: number;
    openStatus: ShelterOpenStatus;
  }[];
  nearbyHazardsWithin1Km: {
    summary: string;
    reportDate: string;
    distanceMeters: number;
  }[];
}

/**
 * 使用 @turf/turf 對使用者定位或選點進行空間判讀：
 * - booleanPointInPolygon 檢查光復鄉界與警戒範圍
 * - distance 計算鄰近官方收容處所直線距離（明確標示非道路行程距離）
 * - 檢查 1 公里內既有道路通阻／積水回報
 */
export function checkLocationEvacuation(
  lat: number,
  lng: number,
  bundle: EvacuationStaticBundle,
  statusMap: Map<string, ShelterStatusRecord>,
  hazards: HazardReportItem[],
  townshipFilter: string = "all"
): LocationEvacuationCheck {
  const userPt = point([lng, lat]);

  let inGuangfuBoundary = false;
  if (bundle.guangfuBoundary?.features) {
    for (const f of bundle.guangfuBoundary.features) {
      if (f.geometry?.type === "Polygon" || f.geometry?.type === "MultiPolygon") {
        try {
          if (booleanPointInPolygon(userPt, f as Feature<GeoPolygon | MultiPolygon>)) {
            inGuangfuBoundary = true;
            break;
          }
        } catch {
          // ignore
        }
      }
    }
  }

  const matchedWarningZones: string[] = [];
  for (const zf of bundle.warningZones.features) {
    try {
      if (booleanPointInPolygon(userPt, zf)) {
        matchedWarningZones.push(zf.properties.zone_name);
      }
    } catch {
      // ignore
    }
  }

  const nearestShelters = bundle.shelters.features
    .filter((sf) =>
      townshipFilter === "all" ? true : sf.properties.township === townshipFilter
    )
    .map((sf) => {
      const [sLng, sLat] = sf.geometry.coordinates;
      const dKm = distance(userPt, point([sLng, sLat]), { units: "kilometers" });
      const st = statusMap.get(sf.properties.shelter_id)?.status ?? "unconfirmed";
      return {
        properties: sf.properties,
        lat: sLat,
        lng: sLng,
        straightDistanceKm: dKm,
        openStatus: st,
      };
    })
    .sort((a, b) => a.straightDistanceKm - b.straightDistanceKm)
    .slice(0, 6);

  const nearbyHazardsWithin1Km = hazards
    .map((h) => {
      const dKm = distance(userPt, point([h.lng, h.lat]), { units: "kilometers" });
      return {
        summary: h.summary,
        reportDate: h.reportDate,
        distanceMeters: Math.round(dKm * 1000),
      };
    })
    .filter((x) => x.distanceMeters <= 1000)
    .sort((a, b) => a.distanceMeters - b.distanceMeters)
    .slice(0, 5);

  return {
    inGuangfuBoundary,
    matchedWarningZones,
    nearestShelters,
    nearbyHazardsWithin1Km,
  };
}

export const SHELTER_STATUS_META: Record<
  ShelterOpenStatus,
  { label: string; desc: string; color: string }
> = {
  open: {
    label: "已開設",
    desc: "官方通報確認開設中",
    color: "#16a34a",
  },
  full: {
    label: "已滿",
    desc: "官方通報顯示收容額滿",
    color: "#dc2626",
  },
  unconfirmed: {
    label: "未確認",
    desc: "未取得即時開設通報（不代表關閉，請向鄉鎮公所確認）",
    color: "#0f766e",
  },
  closed: {
    label: "已撤除",
    desc: "該次應變開設已結束",
    color: "#64748b",
  },
};
