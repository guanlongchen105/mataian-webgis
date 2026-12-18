// 即時水情排程共用：Supabase 連線、排程密鑰檢查、時間與數值處理
// 只在 Edge Function 內執行，使用 service role 寫入；前端只用 anon key 讀取。

import { createClient, type SupabaseClient } from "@supabase/supabase-js";

export function makeClient(): SupabaseClient {
  return createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
    auth: { persistSession: false },
  });
}

/**
 * 有設定 CRON_SECRET 時，請求必須帶相同的 x-cron-secret 標頭，
 * 避免任何拿到 anon key 的人反覆觸發排程、耗用官方 API 額度。
 */
export function cronAuthorized(req: Request): boolean {
  const secret = Deno.env.get("CRON_SECRET");
  if (!secret) return true;
  return req.headers.get("x-cron-secret") === secret;
}

/** 官方時間沒有時區時視為臺灣時間（+08:00） */
export function parseTaipeiTime(text: string | null | undefined): Date | null {
  if (!text) return null;
  const t = text.trim().replace(" ", "T");
  const withZone = /([+-]\d{2}:?\d{2}|Z)$/.test(t) ? t : `${t}+08:00`;
  const d = new Date(withZone);
  return Number.isNaN(d.getTime()) ? null : d;
}

/** 轉成數字；空值、非數字與官方缺值代碼（負值，如 -99、-998、-999）一律回傳 null，不當成 0 */
export function toReading(value: unknown, { allowNegative = false } = {}): number | null {
  if (value === null || value === undefined) return null;
  const s = String(value).trim();
  if (s === "") return null;
  const n = Number(s);
  if (!Number.isFinite(n)) return null;
  if (!allowNegative && n < 0) return null;
  return n;
}

export async function fetchJson<T>(url: string, timeoutMs = 25_000): Promise<T> {
  const res = await fetch(url, { signal: AbortSignal.timeout(timeoutMs), headers: { Accept: "application/json" } });
  if (!res.ok) throw new Error(`HTTP ${res.status} ${res.statusText}`);
  return (await res.json()) as T;
}

export function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8" },
  });
}

/** 錯誤訊息不得帶出金鑰：把網址中的 Authorization 參數遮掉 */
export function safeError(err: unknown): string {
  // Supabase 的錯誤物件不是 Error，但有 message
  const msg =
    err instanceof Error
      ? err.message
      : err && typeof err === "object" && "message" in err
        ? String((err as { message: unknown }).message)
        : String(err);
  return msg.replace(/Authorization=[^&\s]+/gi, "Authorization=***");
}
