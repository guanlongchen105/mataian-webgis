# 馬太鞍溪 WebGIS 防災功能擴充模組說明

本文件對應分支 `feat/disaster-prevention`，依據《馬太鞍溪 WebGIS 防災功能擴充實作計畫》新增三大功能模組，且不更動原始 `main` 分支內容。

## 一、三大模組架構總覽

### 01 淹水潛勢（Flood Scenarios）
- **資料來源**：經濟部水利署第三代花蓮縣淹水潛勢圖資（民國 105 年 12 月製作，`207-16.7z`），經 `scripts/process_disaster_data.py` 裁切至**光復鄉、鳳林鎮、萬榮鄉**並轉換為 `EPSG:4326`（`public/disaster/flood/*.geojson`）。
  - *註*：已實測國土測繪中心公開 WMTS `GetCapabilities`（共 225 圖層），確認其未對外提供定量降雨淹水潛勢圖磚，故採官方數值圖資轉換靜態 GeoJSON 方案。
- **10 組定量降雨情境**：
  - 6 小時：`150mm`、`250mm`、`350mm`
  - 12 小時：`200mm`、`300mm`、`400mm`
  - 24 小時：`200mm`、`350mm`、`500mm`、`650mm`
- **視覺與操作規範**：採用水利署官方五級水深色階（`0.3–0.5m`、`0.5–1.0m`、`1.0–2.0m`、`2.0–3.0m`、`>3.0m`）、透明度滑桿、單一情境乾淨切換（無殘留圖徵）、既有地籍圖與治理工程圖層快速套疊，並固定顯示非堰塞湖潰決模擬與非即時積淹水之免責聲明。

### 02 即時水情（Hydro Monitoring）
- **資料庫 Schema**：`supabase/migrations/20261216000000_disaster_module.sql`
  - `monitoring_stations`：預載 15 座中央氣象署正式雨量站（`C1T950` 太安、`C0TC20` 光復林道16K、`01T660` 馬太安、`01T9N0` 馬太安(6K)、`C0TC60` 王武塔山、`81T1C0` 明利國小、`C0T960` 光復、`88T920` 大興、`01T9L0` 東富、`C0Z080` 富源、`C0Z200` 萬榮、`C2TB90` 長橋、`C0T9G0` 鳳林山、`C0Z160` 鳳林、`01T560` 西林）與 5 座水利署河川水位站（`2420H036` 馬鞍溪橋、`2420H037` 萬里溪橋、`2420H043` 箭瑛大橋、`2420H018` 平林、`2420H046` 米棧大橋）。
  - `monitoring_observations`：具備 `UNIQUE(station_id, observed_at)`、外鍵約束與 RLS（前端僅唯讀 `SELECT`，僅後端 `service_role` 可寫入），缺測值以 `NULL` 儲存（絕不以 `0` 取代）。
- **後端排程 Edge Functions**：
  - `supabase/functions/fetch-rainfall/index.ts`：串接中央氣象署 `O-A0002-001` 自動雨量站觀測 API。
  - `supabase/functions/fetch-waterlevel/index.ts`：串接水利署即時水位開放 API（`73c4c3de-4045-4765-abeb-89f9f9cd5ff0`）。
- **前端判讀與圖表**：5 分鐘自動輪詢、臺灣時區顯示、Recharts 近 24 小時趨勢圖，以及四態嚴謹判讀（`正常更新`、`資料延遲`、`達官方警戒`、`資料中斷／缺失`；未公告警戒水位之測站如馬鞍溪橋明確標示「官方未設定固定警戒水位」）。

### 03 防災避難與道路通阻（Evacuation & Road Blockage）
- **官方避難收容處所**：整合內政部消防署／政府資料開放平臺（`dataset/73242`）之光復鄉、鳳林鎮、萬榮鄉共 40 處官方避難收容處所（`public/disaster/shelters.geojson`），並提供 NLSC `SHELTERS` WMTS 套疊對照開關。
- **開設狀態三態／四態管理**：`shelter_status` 資料表與 `fetch-shelter-status` Edge Function，區分 `已開設`、`已滿`、`未確認`（預設，明確標示不代表關閉）、`已撤除`。
- **疏散路線與警戒區治理**：鑑於 2025 年 9 月馬太鞍溪堰塞湖溢流災後疏散動線待鄉鎮公所修訂，系統預設不發布未經災後核實之舊版路線為正式指引，並提供符合標準 Schema 之 GeoJSON 本機匯入預覽功能，以及 `@turf/turf` 空間分析（光復鄉界與警戒區包含判定、直線距離標示計算、既有災情與積水回報 120m 緩衝區交集警示）。

---

## 二、本地開發與驗證

```bash
npm install
npm run dev
```

開啟網址後，點擊頂部導覽列 **「災害防救」** 或右側工具列盾牌圖示即可開啟防災面板。

若需重新執行官方開放資料裁切與轉換腳本：

```bash
python scripts/process_disaster_data.py
```

---

## 三、Supabase 後端部署步驟（選用，啟用即時雨量與歷史趨勢入庫）

> 即使尚未執行 Supabase Migration，前端亦內建安全降級機制：會載入正式測站清冊、即時對接水利署免金鑰公開水位 API，並對缺測雨量誠實顯示 `資料中斷／缺失（NULL）`。

1. **套用資料庫 Migration**：
   於 Supabase SQL Editor 執行 `supabase/migrations/20261216000000_disaster_module.sql`。
2. **設定機密環境變數（切勿放入前端 `.env`）**：
   ```bash
   supabase secrets set CWA_API_KEY=您的中央氣象署授權碼
   supabase secrets set CRON_SECRET=自訂排程驗證密鑰
   ```
3. **部署 Edge Functions**：
   ```bash
   supabase functions deploy fetch-rainfall
   supabase functions deploy fetch-waterlevel
   supabase functions deploy fetch-shelter-status
   ```
4. **啟用每 10 分鐘自動排程**：
   依 `supabase/migrations/20261216000000_disaster_module.sql` 底部註解範例啟用 `pg_cron` + `pg_net`，或於 Supabase Dashboard → Cron Jobs 設定每 10 分鐘呼叫 `fetch-rainfall` 與 `fetch-waterlevel`。
