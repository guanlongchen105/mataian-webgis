// 避難收容處所開設狀態同步 Edge Function（支援官方 EMIC XML 或 JSON 格式）
// 設定來源網址：supabase secrets set NFA_SHELTER_STATUS_URL=YOUR_OFFICIAL_XML_OR_JSON_URL
// 部署指令：supabase functions deploy fetch-shelter-status

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

type ShelterOpenStatus = "open" | "full" | "unconfirmed" | "closed";

/**
 * 若官方動態開設資料代碼與靜態 shelters.geojson shelter_id 不一致，可在此維護人工對照表
 */
const MANUAL_CODE_MAP: Record<string, string> = {
  // 範例： "EMIC-HL-GF-01": "nfa-2117"
};

interface ParsedShelterFeedItem {
  officialCode: string;
  name: string;
  township: string;
  status: ShelterOpenStatus;
  currentOccupancy: number | null;
  capacity: number | null;
  updatedAt: string | null;
  note: string | null;
}

function mapRawStatus(rawStatus: string, occupancy: number | null, capacity: number | null): ShelterOpenStatus {
  const s = rawStatus.trim();
  if (capacity !== null && capacity > 0 && occupancy !== null && occupancy >= capacity) {
    return "full";
  }
  if (/額滿|已滿|滿額/.test(s)) return "full";
  if (/已撤除|撤除|關閉|結束/.test(s)) return "closed";
  if (/開設中|已開設|收容中|啟用/.test(s)) return "open";
  return "unconfirmed";
}

function extractXmlTag(block: string, tags: string[]): string {
  for (const t of tags) {
    const re = new RegExp(`<${t}[^>]*>([\\s\\S]*?)<\\/${t}>`, "i");
    const m = block.match(re);
    if (m && m[1] !== undefined) {
      return m[1].replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1").trim();
    }
  }
  return "";
}

function parseOfficialFeed(rawText: string, contentType: string): ParsedShelterFeedItem[] {
  const trimmed = rawText.trim();
  if (!trimmed) return [];

  // JSON 格式
  if (contentType.includes("json") || trimmed.startsWith("{") || trimmed.startsWith("[")) {
    const parsed = JSON.parse(trimmed);
    const list = Array.isArray(parsed) ? parsed : parsed?.records ?? parsed?.data ?? parsed?.result ?? [];
    return list
      .map((item: Record<string, unknown>) => {
        const countyTown = String(item["縣市及鄉鎮市區"] ?? item["township"] ?? item["area"] ?? "");
        const name = String(item["避難收容處所名稱"] ?? item["shelter_name"] ?? item["name"] ?? "").trim();
        const occRaw = Number(item["目前收容人數"] ?? item["current_occupancy"] ?? NaN);
        const capRaw = Number(item["預計收容人數"] ?? item["capacity"] ?? NaN);
        const occ = Number.isFinite(occRaw) ? occRaw : null;
        const cap = Number.isFinite(capRaw) ? capRaw : null;
        const rawStatus = String(item["開設狀態"] ?? item["status"] ?? "");
        return {
          officialCode: String(item["序號"] ?? item["shelter_code"] ?? item["id"] ?? "").trim(),
          name,
          township: countyTown,
          status: mapRawStatus(rawStatus, occ, cap),
          currentOccupancy: occ,
          capacity: cap,
          updatedAt: item["更新時間"] ? String(item["更新時間"]) : null,
          note: rawStatus || null,
        };
      })
      .filter((x: ParsedShelterFeedItem) => Boolean(x.name));
  }

  // XML 格式（EMIC / 消防署通報表常見結構）
  const rowMatches = trimmed.match(/<(row|record|Shelter|item)\b[\s\S]*?<\/\1>/gi) ?? [];
  const items: ParsedShelterFeedItem[] = [];
  for (const block of rowMatches) {
    const township = extractXmlTag(block, ["縣市及鄉鎮市區", "鄉鎮市區", "Township", "CityTown"]);
    const name = extractXmlTag(block, ["避難收容處所名稱", "收容所名稱", "ShelterName", "Name"]);
    if (!name) continue;

    const code = extractXmlTag(block, ["序號", "收容所代碼", "ShelterCode", "ShelterId", "ID"]);
    const rawStatus = extractXmlTag(block, ["開設狀態", "開設情形", "Status", "OpenStatus"]);
    const occNum = Number(extractXmlTag(block, ["目前收容人數", "現有人數", "CurrentOccupancy"]) || NaN);
    const capNum = Number(extractXmlTag(block, ["預計收容人數", "最大收容人數", "Capacity"]) || NaN);
    const occ = Number.isFinite(occNum) ? occNum : null;
    const cap = Number.isFinite(capNum) ? capNum : null;
    const updatedAt = extractXmlTag(block, ["更新時間", "通報時間", "UpdateTime"]) || null;

    items.push({
      officialCode: code,
      name,
      township,
      status: mapRawStatus(rawStatus, occ, cap),
      currentOccupancy: occ,
      capacity: cap,
      updatedAt,
      note: rawStatus || null,
    });
  }
  return items;
}

Deno.serve(async (req) => {
  if (req.method !== "POST" && req.method !== "GET") {
    return new Response("Method Not Allowed", { status: 405 });
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const feedUrl = Deno.env.get("NFA_SHELTER_STATUS_URL");

  if (!supabaseUrl || !serviceRoleKey) {
    return Response.json({ ok: false, error: "Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY" }, { status: 500 });
  }
  if (!feedUrl) {
    return Response.json(
      {
        ok: false,
        error: "尚未設定 NFA_SHELTER_STATUS_URL（未取得即時開設來源前，前端將依規範顯示「未確認」而非關閉）",
      },
      { status: 501 }
    );
  }

  const db = createClient(supabaseUrl, serviceRoleKey);

  try {
    const resp = await fetch(feedUrl);
    if (!resp.ok) throw new Error(`Shelter feed HTTP ${resp.status}`);
    const contentType = resp.headers.get("content-type") ?? "";
    const text = await resp.text();
    const parsed = parseOfficialFeed(text, contentType);

    // 只篩選花蓮縣光復鄉、鳳林鎮、萬榮鄉相關處所
    const targetTowns = ["光復", "鳳林", "萬榮"];
    const relevant = parsed.filter(
      (x) =>
        (!x.township || (x.township.includes("花蓮") && targetTowns.some((t) => x.township.includes(t)))) ||
        Boolean(MANUAL_CODE_MAP[x.officialCode])
    );

    const fetchedAt = new Date().toISOString();
    const upserts = relevant.map((item) => {
      const shelterId =
        MANUAL_CODE_MAP[item.officialCode] ??
        (item.officialCode ? `nfa-${item.officialCode}` : `name-${item.township}-${item.name}`);

      return {
        shelter_id: shelterId,
        official_code: item.officialCode || null,
        shelter_name: item.name,
        township: item.township || null,
        status: item.status,
        current_occupancy: item.currentOccupancy,
        capacity: item.capacity,
        source_updated_at: item.updatedAt ? new Date(item.updatedAt).toISOString() : null,
        fetched_at: fetchedAt,
        note: item.note,
      };
    });

    if (upserts.length > 0) {
      const { error } = await db.from("shelter_status").upsert(upserts, { onConflict: "shelter_id" });
      if (error) throw error;
    }

    return Response.json({
      ok: true,
      fetchedAt,
      parsedTotal: parsed.length,
      upserted: upserts.length,
    });
  } catch (err) {
    console.error("[fetch-shelter-status] failed:", err);
    return Response.json(
      { ok: false, error: err instanceof Error ? err.message : String(err) },
      { status: 500 }
    );
  }
});
