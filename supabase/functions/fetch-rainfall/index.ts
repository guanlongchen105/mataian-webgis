// 中央氣象署自動雨量站資料擷取 Edge Function（O-A0002-001）
// 設定金鑰：supabase secrets set CWA_API_KEY=YOUR_API_KEY
// 部署指令：supabase functions deploy fetch-rainfall

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const CWA_DATASET_URL = "https://opendata.cwa.gov.tw/api/v1/rest/datastore/O-A0002-001";

interface CwaPrecipNode {
  Precipitation?: string | number | null;
}

interface CwaStationRecord {
  StationId?: string;
  StationName?: string;
  ObsTime?: { DateTime?: string };
  RainfallElement?: {
    Past10Min?: CwaPrecipNode;
    Past1hr?: CwaPrecipNode;
    Past3hr?: CwaPrecipNode;
    Past6Hr?: CwaPrecipNode;
    Past12hr?: CwaPrecipNode;
    Past24hr?: CwaPrecipNode;
  };
}

/**
 * 解析氣象署雨量欄位：
 * - 未提供、空字串、"-"、"X"、"-99"、"-999"、"-998"(微量/故障碼) 等特殊值不可填 0，回傳 null 並標記是否異常
 */
function parseRainfallValue(raw: string | number | null | undefined): {
  value: number | null;
  suspect: boolean;
} {
  if (raw === null || raw === undefined) return { value: null, suspect: false };
  const s = String(raw).trim();
  if (!s || s === "-" || s === "T") return { value: null, suspect: false };
  const num = Number(s);
  if (!Number.isFinite(num)) return { value: null, suspect: true };
  if (num < 0 || num > 3000) {
    // 氣象署常見異常/缺測碼如 -99, -998, -999
    return { value: null, suspect: num !== -998 };
  }
  return { value: num, suspect: false };
}

function normalizeTaiwanTime(raw?: string): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  const hasTz = /([+-]\d{2}:?\d{2}|Z)$/i.test(trimmed);
  const isoCandidate = hasTz ? trimmed : `${trimmed.replace(" ", "T")}+08:00`;
  const parsed = new Date(isoCandidate);
  return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString();
}

Deno.serve(async (req) => {
  if (req.method !== "POST" && req.method !== "GET") {
    return new Response("Method Not Allowed", { status: 405 });
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const cwaApiKey = Deno.env.get("CWA_API_KEY");

  if (!supabaseUrl || !serviceRoleKey) {
    return Response.json({ ok: false, error: "Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY" }, { status: 500 });
  }
  if (!cwaApiKey) {
    return Response.json({ ok: false, error: "Missing CWA_API_KEY secret" }, { status: 500 });
  }

  const db = createClient(supabaseUrl, serviceRoleKey);

  try {
    const { data: stationRows, error: stErr } = await db
      .from("monitoring_stations")
      .select("id, station_code")
      .eq("station_type", "rainfall")
      .eq("is_active", true);

    if (stErr) throw stErr;

    const codeToId = new Map<string, string>(
      (stationRows ?? []).map((r: { id: string; station_code: string }) => [r.station_code, r.id])
    );

    if (codeToId.size === 0) {
      return Response.json({ ok: true, message: "No active rainfall stations registered", upserted: 0 });
    }

    const url = new URL(CWA_DATASET_URL);
    url.searchParams.set("Authorization", cwaApiKey);
    url.searchParams.set("format", "JSON");
    url.searchParams.set("StationId", Array.from(codeToId.keys()).join(","));

    const resp = await fetch(url.toString(), { headers: { Accept: "application/json" } });
    if (!resp.ok) {
      throw new Error(`CWA API HTTP ${resp.status}`);
    }

    const payload = await resp.json();
    const stations: CwaStationRecord[] = payload?.records?.Station ?? [];
    const fetchedAt = new Date().toISOString();

    const upserts = [];
    let skipped = 0;

    for (const st of stations) {
      const code = st.StationId?.trim();
      if (!code || !codeToId.has(code)) continue;

      const observedAt = normalizeTaiwanTime(st.ObsTime?.DateTime);
      if (!observedAt) {
        skipped++;
        continue;
      }

      const el = st.RainfallElement ?? {};
      const p10 = parseRainfallValue(el.Past10Min?.Precipitation);
      const p1h = parseRainfallValue(el.Past1hr?.Precipitation);
      const p3h = parseRainfallValue(el.Past3hr?.Precipitation);
      const p6h = parseRainfallValue(el.Past6Hr?.Precipitation);
      const p12h = parseRainfallValue(el.Past12hr?.Precipitation);
      const p24h = parseRainfallValue(el.Past24hr?.Precipitation);

      const allMissing =
        p10.value === null &&
        p1h.value === null &&
        p3h.value === null &&
        p6h.value === null &&
        p12h.value === null &&
        p24h.value === null;

      const anySuspect = p10.suspect || p1h.suspect || p3h.suspect || p6h.suspect || p12h.suspect || p24h.suspect;

      upserts.push({
        station_id: codeToId.get(code)!,
        observed_at: observedAt,
        fetched_at: fetchedAt,
        rain_10min: p10.value,
        rain_1h: p1h.value,
        rain_3h: p3h.value,
        rain_6h: p6h.value,
        rain_12h: p12h.value,
        rain_24h: p24h.value,
        water_level: null,
        quality_status: allMissing ? "missing" : anySuspect ? "suspect" : "ok",
      });
    }

    if (upserts.length > 0) {
      const { error: upErr } = await db
        .from("monitoring_observations")
        .upsert(upserts, { onConflict: "station_id,observed_at" });
      if (upErr) throw upErr;
    }

    console.log(`[fetch-rainfall] upserted=${upserts.length} skipped=${skipped}`);
    return Response.json({
      ok: true,
      fetchedAt,
      matchedStations: stations.length,
      upserted: upserts.length,
      skipped,
    });
  } catch (err) {
    console.error("[fetch-rainfall] failed:", err);
    return Response.json(
      { ok: false, error: err instanceof Error ? err.message : String(err) },
      { status: 500 }
    );
  }
});
