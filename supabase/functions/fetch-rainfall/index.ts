// 氣象署自動雨量站（O-A0002-001）→ monitoring_stations / monitoring_observations
//
// 由 pg_cron 每 10 分鐘呼叫一次。氣象署 API 需要授權碼，存在 Edge Function secrets：
//   supabase secrets set CWA_API_KEY=你的授權碼
// 只保留研究區三鄉鎮的測站；缺值（負值代碼）存 NULL，不存 0。
// 同一測站同一觀測時間重複抓到時以 upsert 覆蓋，不會產生重複資料。

import { cronAuthorized, fetchJson, json, makeClient, parseTaipeiTime, safeError, toReading } from "../_shared/monitoring.ts";

const API = "https://opendata.cwa.gov.tw/api/v1/rest/datastore/O-A0002-001";
const COUNTY = "花蓮縣";
const TOWNS = (Deno.env.get("RAIN_TOWNS") ?? "光復鄉,鳳林鎮,萬榮鄉").split(",").map((t) => t.trim());

type Coordinate = { CoordinateName?: string; StationLatitude?: number | string; StationLongitude?: number | string };

type CwaStation = {
  StationId: string;
  StationName: string;
  ObsTime?: { DateTime?: string };
  GeoInfo?: { CountyName?: string; TownName?: string; Coordinates?: Coordinate[] };
  RainfallElement?: Record<string, { Precipitation?: number | string } | undefined>;
};

type CwaResponse = { success?: string | boolean; records?: { Station?: CwaStation[] } };

/** 氣象署欄位名稱大小寫不一致（Past1hr、Past6Hr…），以不分大小寫的方式取值 */
function rain(el: CwaStation["RainfallElement"], key: string): number | null {
  if (!el) return null;
  const hit = Object.keys(el).find((k) => k.toLowerCase() === key.toLowerCase());
  return hit ? toReading(el[hit]?.Precipitation) : null;
}

function wgs84(geo: CwaStation["GeoInfo"]): { lat: number | null; lng: number | null } {
  const list = geo?.Coordinates ?? [];
  const c = list.find((x) => (x.CoordinateName ?? "").toUpperCase().includes("WGS84")) ?? list[0];
  return {
    lat: toReading(c?.StationLatitude),
    lng: toReading(c?.StationLongitude),
  };
}

Deno.serve(async (req) => {
  if (!cronAuthorized(req)) return json({ error: "unauthorized" }, 401);

  const key = Deno.env.get("CWA_API_KEY");
  if (!key) return json({ error: "CWA_API_KEY 尚未設定" }, 500);

  try {
    const url = `${API}?Authorization=${encodeURIComponent(key)}&format=JSON&CountyName=${encodeURIComponent(COUNTY)}`;
    const data = await fetchJson<CwaResponse>(url);
    const all = data.records?.Station ?? [];
    const picked = all.filter((s) => TOWNS.includes(s.GeoInfo?.TownName ?? ""));

    const stations = [];
    const observations = [];
    let skipped = 0;

    for (const s of picked) {
      const observedAt = parseTaipeiTime(s.ObsTime?.DateTime);
      if (!s.StationId || !observedAt) {
        skipped++;
        continue;
      }
      const id = `cwa-${s.StationId}`;
      const { lat, lng } = wgs84(s.GeoInfo);
      stations.push({
        station_id: id,
        station_type: "rain",
        source: "CWA",
        source_station_id: s.StationId,
        station_name: s.StationName,
        county: s.GeoInfo?.CountyName ?? COUNTY,
        town: s.GeoInfo?.TownName ?? null,
        latitude: lat,
        longitude: lng,
        active: true,
        updated_at: new Date().toISOString(),
      });
      const el = s.RainfallElement;
      observations.push({
        station_id: id,
        observed_at: observedAt.toISOString(),
        rain_10m: rain(el, "Past10Min"),
        rain_1h: rain(el, "Past1hr"),
        rain_3h: rain(el, "Past3hr"),
        rain_6h: rain(el, "Past6hr"),
        rain_12h: rain(el, "Past12hr"),
        rain_24h: rain(el, "Past24hr"),
        fetched_at: new Date().toISOString(),
      });
    }

    const db = makeClient();
    if (stations.length) {
      const { error } = await db.from("monitoring_stations").upsert(stations, { onConflict: "station_id" });
      if (error) throw error;
      const { error: obsError } = await db
        .from("monitoring_observations")
        .upsert(observations, { onConflict: "station_id,observed_at" });
      if (obsError) throw obsError;
    }

    return json({
      ok: true,
      county_stations: all.length,
      stored: observations.length,
      skipped,
      towns: TOWNS,
    });
  } catch (err) {
    console.error("fetch-rainfall failed:", safeError(err));
    return json({ ok: false, error: safeError(err) }, 502);
  }
});
