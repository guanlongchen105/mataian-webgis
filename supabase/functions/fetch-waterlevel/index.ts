// 水利署即時水位（不需金鑰）→ monitoring_observations
//
// 水利署公開服務只提供各站「最新一筆」水位，要畫過去 24 小時趨勢，
// 必須由這支排程定期把最新值存下來（同站同時間 upsert，不重複）。
// 要抓哪些站由 monitoring_stations（source = 'WRA'、station_type = 'water_level'）決定，
// migration 已預先寫入研究區 6 站；同一站有備援站號（source_aliases）時取觀測時間最新的一筆。

import { cronAuthorized, fetchJson, json, makeClient, parseTaipeiTime, safeError, toReading } from "../_shared/monitoring.ts";

const API = "https://opendata.wra.gov.tw/api/v2/73c4c3de-4045-4765-abeb-89f9f9cd5ff0?format=JSON";

type WraRow = { stationid: string; datetime: string; waterlevel: string | number | null; checkresult?: string | boolean };

type StationRow = { station_id: string; source_station_id: string; source_aliases: string[] | null };

Deno.serve(async (req) => {
  if (!cronAuthorized(req)) return json({ error: "unauthorized" }, 401);

  try {
    const db = makeClient();
    const { data: stations, error } = await db
      .from("monitoring_stations")
      .select("station_id, source_station_id, source_aliases")
      .eq("source", "WRA")
      .eq("station_type", "water_level")
      .eq("active", true);
    if (error) throw error;
    if (!stations?.length) return json({ ok: true, stored: 0, note: "monitoring_stations 沒有水利署水位站" });

    const rows = await fetchJson<WraRow[]>(API);

    const observations = [];
    const missing: string[] = [];
    for (const st of stations as StationRow[]) {
      const ids = [st.source_station_id, ...(st.source_aliases ?? [])];
      let best: { observedAt: Date; row: WraRow } | null = null;
      for (const row of rows) {
        if (!ids.includes(row.stationid)) continue;
        const observedAt = parseTaipeiTime(row.datetime);
        if (!observedAt) continue;
        const newer = !best || observedAt > best.observedAt;
        const samePreferMain = best && observedAt.getTime() === best.observedAt.getTime() && row.stationid === st.source_station_id;
        if (newer || samePreferMain) best = { observedAt, row };
      }
      if (!best) {
        missing.push(st.station_id);
        continue;
      }
      // 水位可能為負值（基準面以下），但 -50 以下多為儀器異常代碼，視為缺值
      const level = toReading(best.row.waterlevel, { allowNegative: true });
      observations.push({
        station_id: st.station_id,
        observed_at: best.observedAt.toISOString(),
        water_level: level !== null && level > -50 ? level : null,
        quality_flag: [
          best.row.stationid !== st.source_station_id ? `via:${best.row.stationid}` : null,
          String(best.row.checkresult ?? "").toLowerCase() === "false" ? "check:false" : null,
        ]
          .filter(Boolean)
          .join(";") || null,
        fetched_at: new Date().toISOString(),
      });
    }

    if (observations.length) {
      const { error: upsertError } = await db
        .from("monitoring_observations")
        .upsert(observations, { onConflict: "station_id,observed_at" });
      if (upsertError) throw upsertError;
    }

    return json({ ok: true, stored: observations.length, missing });
  } catch (err) {
    console.error("fetch-waterlevel failed:", safeError(err));
    return json({ ok: false, error: safeError(err) }, 502);
  }
});
