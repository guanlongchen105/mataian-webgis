import { createClient } from "@supabase/supabase-js";

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const supabaseKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

/** 沒有 .env 時（例如剛 clone 下來）網站仍可開啟，只是不讀寫資料庫 */
export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseKey);

if (!isSupabaseConfigured) {
  console.warn("未設定 VITE_SUPABASE_URL／VITE_SUPABASE_ANON_KEY，災情回報與歷史水情不會讀寫資料庫。");
}

export const supabase = createClient(
  supabaseUrl || "https://placeholder.supabase.co",
  supabaseKey || "placeholder-anon-key"
);
