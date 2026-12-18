import type { Feature, FeatureCollection, Geometry, Point } from "geojson";
import type { HazardReport, Shelter, ShelterOpenStatus } from "../types/disaster";
import type { Report } from "../types/report";
import { straightDistance } from "../lib/geo";
import { isSupabaseConfigured, supabase } from "../lib/supabase";

const base = import.meta.env.BASE_URL;

export type DisasterGeoFile = FeatureCollection & {
  metadata?: { title?: string; source?: string; status?: string; note?: string; fetched_at?: string };
};

async function loadGeoJson(name: string): Promise<DisasterGeoFile | null> {
  try {
    const res = await fetch(`${base}disaster/${name}`);
    if (!res.ok) return null;
    return (await res.json()) as DisasterGeoFile;
  } catch {
    return null;
  }
}

export async function loadShelters(): Promise<{ shelters: Shelter[]; metadata: DisasterGeoFile["metadata"] }> {
  const [fc, statuses] = await Promise.all([loadGeoJson("shelters.geojson"), fetchShelterStatus()]);
  if (!fc) return { shelters: [], metadata: undefined };
  const shelters = (fc.features as Feature<Point, Omit<Shelter, "lat" | "lng">>[])
    .filter((f) => f.geometry?.type === "Point")
    .map((f) => {
      const shelter: Shelter = { ...f.properties, lng: f.geometry.coordinates[0], lat: f.geometry.coordinates[1] };
      const s = statuses.get(shelter.id);
      return s
        ? {
            ...shelter,
            open_status: s.open_status,
            status_source: s.source,
            status_updated_at: s.updated_at,
            verified_at: s.verified_at ?? shelter.verified_at,
          }
        : shelter;
    });
  return { shelters, metadata: fc.metadata };
}

type ShelterStatusRow = {
  shelter_id: string;
  open_status: ShelterOpenStatus;
  source: string | null;
  updated_at: string | null;
  verified_at: string | null;
};

const OPEN_STATUSES: ShelterOpenStatus[] = ["已開設", "已滿", "未確認", "已撤除"];

/**
 * 收容處所開設狀態（Supabase shelter_status，由管理者依官方公告更新）。
 * 未設定 Supabase、表不存在或讀取失敗時回傳空集合，前端一律顯示「未確認」。
 */
async function fetchShelterStatus(): Promise<Map<string, ShelterStatusRow>> {
  const map = new Map<string, ShelterStatusRow>();
  if (!isSupabaseConfigured) return map;
  try {
    const { data, error } = await supabase
      .from("shelter_status")
      .select("shelter_id, open_status, source, updated_at, verified_at");
    if (error || !data) return map;
    for (const row of data as ShelterStatusRow[]) {
      if (OPEN_STATUSES.includes(row.open_status)) map.set(row.shelter_id, row);
    }
  } catch {
    // 讀不到開設狀態不影響收容處所清單
  }
  return map;
}

/**
 * 官方疏散路線、集合點、堰塞湖警戒範圍。
 * 檔案在 public/disaster/，取得並數化官方最新版圖資後直接替換即可，前端會自動顯示。
 */
export type EvacuationLayers = {
  routes: DisasterGeoFile | null;
  assemblyPoints: DisasterGeoFile | null;
  warningZones: DisasterGeoFile | null;
};

export async function loadEvacuationLayers(): Promise<EvacuationLayers> {
  const [routes, assemblyPoints, warningZones] = await Promise.all([
    loadGeoJson("evacuation_routes.geojson"),
    loadGeoJson("assembly_points.geojson"),
    loadGeoJson("warning_zones.geojson"),
  ]);
  return { routes, assemblyPoints, warningZones };
}

export const hasFeatures = (fc: DisasterGeoFile | null): fc is DisasterGeoFile & { features: Feature<Geometry>[] } =>
  Boolean(fc && fc.features.length > 0);

export type ShelterFilterInput = {
  town: string;
  hazard: string;
  vulnerableOnly: boolean;
  village: string;
};

export function filterShelters(shelters: Shelter[], f: ShelterFilterInput): Shelter[] {
  return shelters.filter(
    (s) =>
      (f.town === "all" || s.town === f.town) &&
      (f.hazard === "all" || s.hazards.includes(f.hazard)) &&
      (!f.vulnerableOnly || s.vulnerable_friendly) &&
      (!f.village || s.served_villages.includes(f.village) || s.village === f.village)
  );
}

export type RankedShelter = Shelter & { distance: number };

/** 依直線距離排序（不是道路距離，僅供參考） */
export function rankByDistance(shelters: Shelter[], from: { lat: number; lng: number }): RankedShelter[] {
  return shelters
    .map((s) => ({ ...s, distance: straightDistance(from, s) }))
    .sort((a, b) => a.distance - b.distance);
}

/** 收容處所附近（預設 300 公尺）是否有民眾回報的即時災情 */
export function nearbyHazards(point: { lat: number; lng: number }, hazards: HazardReport[], radius = 300) {
  return hazards.filter((h) => straightDistance(point, h) <= radius);
}

/** 從既有「即時災情」回報整理出道路中斷、積水等點位或範圍（民眾回報，未經官方查核） */
export function extractHazardReports(reports: Report[]): HazardReport[] {
  return reports.flatMap((r, i) => {
    if (!r.address?.startsWith("[🚨即時災情]") || r.lat === null || r.lng === null) return [];
    const type = r.address.match(/類型:\s*([^|]+)/)?.[1]?.trim() ?? "即時災情";
    const description = r.address.match(/說明:\s*([^|]*)/)?.[1]?.trim() ?? "";
    let polygon: [number, number][] | null = null;
    const poly = r.address.match(/災害範圍 \(多邊形點位\): (\[\[.*?\]\])/);
    if (poly) {
      try {
        polygon = JSON.parse(poly[1]);
      } catch {
        polygon = null;
      }
    }
    return [{ key: `hz-${i}-${r.lat}-${r.lng}`, type, description, reportDate: r.reportDate, lat: r.lat, lng: r.lng, polygon }];
  });
}
