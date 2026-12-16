// 經濟部水利署即時河川水位擷取 Edge Function
// 資料來源：https://opendata.wra.gov.tw/api/v2/73c4c3de-4045-4765-abeb-89f9f9cd5ff0?format=JSON
// 部署指令：supabase functions deploy fetch-waterlevel

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const DEFAULT_WRA_WATERLEVEL_URL =
  "https://opendata.wra.gov.tw/api/v2/73c4c3de-4045-4765-abeb-89f9f9cd5ff0?format=JSON";

interface WraWaterLevelRow {
  stationid?: string;
  datetime?: string;
  waterlevel?: string | number | null;
  checkresult?: string | boolean | null;
  checkdesc?: string | null;
}

function normalizeTaiwanTime(raw?: string): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  const hasTz = /([+-]\d{2}:?\d{2}|Z)$/i.test(trimmed);
  const isoCandidate = hasTz ? trimmed : `${trimmed.replace(" ", "T")}+08:00`;
  const parsed = new Date(isoCandidate);
  return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString();
}

function parseWaterLevel(raw: string | number | null | undefined): {
  value: number | null;
  suspect: boolean;
} {
  if (raw === null || raw === undefined) return { value: null, suspect: false };
  const s = String(raw).trim();
  if (!s || s === "-" || s === "NA") return { value: null, suspect: false };
  const num = Number(s);
  if (!Number.isFinite(num) || num <= -900 || num > 4000) {
    return { value: null, suspect: true };
  }
  return { value: num, suspect: false };
}

Deno.serve(async (req) => {
  if (req.method !== "POST" && req.method !== "GET") {
    return new Response("Method Not Allowed", { status: 405 });
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const apiUrl = Deno.env.get("WRA_WATERLEVEL_URL") ?? DEFAULT_WRA_WATERLEVEL_URL;

  if (!supabaseUrl || !serviceRoleKey) {
    return Response.json({ ok: false, error: "Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY" }, { status: 500 });
  }

  const db = createClient(supabaseUrl, serviceRoleKey);

  try {
    const { data: stationRows, error: stErr } = await db
      .from("monitoring_stations")
      .select("id, station_code")
      .eq("station_type", "water_level")
      .eq("is_active", true);

    if (stErr) throw stErr;

    const codeToId = new Map<string, string>(
      (stationRows ?? []).map((r: { id: string; station_code: string }) => [r.station_code.toUpperCase(), r.id])
    );

    if (codeToId.size === 0) {
      return Response.json({ ok: true, message: "No active water_level stations registered", upserted: 0 });
    }

    const resp = await fetch(apiUrl, { headers: { Accept: "application/json" } });
    if (!resp.ok) {
      throw new Error(`WRA WaterLevel API HTTP ${resp.status}`);
    }

    const payload = await resp.json();
    const rows: WraWaterLevelRow[] = Array.isArray(payload)
      ? payload
      : payload?.data ?? payload?.records ?? [];

    const fetchedAt = new Date().toISOString();
    const dedup = new Map<string, Record<string, unknown>>();
    let skipped = 0;

    for (const row of rows) {
      const code = row.stationid?.trim().toUpperCase();
      if (!code || !codeToId.has(code)) continue;

      const observedAt = normalizeTaiwanTime(row.datetime);
      if (!observedAt) {
        skipped++;
        continue;
      }

      const parsed = parseWaterLevel(row.waterlevel);
      const checkFailed = String(row.checkresult ?? "true").toLowerCase() === "false";
      const stationId = codeToId.get(code)!;

      dedup.set(`${stationId}__${observedAt}`, {
        station_id: stationId,
        observed_at: observedAt,
        fetched_at: fetchedAt,
        rain_10min: null,
        rain_1h: null,
        rain_3h: null,
        rain_6h: null,
        rain_12h: null,
        rain_24h: null,
        water_level: parsed.value,
        quality_status: parsed.value === null ? "missing" : parsed.suspect || checkFailed ? "suspect" : "ok",
      });
    }

    const upserts = Array.from(dedup.values());
    if (upserts.length > 0) {
      const { error: upErr } = await db
        .from("monitoring_observations")
        .upsert(upserts, { onConflict: "station_id,observed_at" });
      if (upErr) throw upErr;
    }

    console.log(`[fetch-waterlevel] upserted=${upserts.length} skipped=${skipped}`);
    return Response.json({
      ok: true,
      fetchedAt,
      totalApiRows: rows.length,
      upserted: upserts.length,
      skipped,
    });
  } catch (err) {
    console.error("[fetch-waterlevel] failed:", err);
    return Response.json(
      { ok: false, error: err instanceof Error ? err.message : String(err) },
      { status: 500 }
    );
  }
});
