# 災害防救模組

依《馬太鞍溪 WebGIS 防災功能擴充實作計畫》（2026.12.16）實作。網站上方的「災害防救」模式有三個分頁：

| 分頁 | 內容 | 資料更新 |
|---|---|---|
| 淹水潛勢 | 水利署 10 種降雨情境淹水潛勢圖、透明度、官方圖例、可同時套疊治理計畫線與地籍圖；點地圖查詢該點 10 種情境的可能淹水深度 | 官方圖層，前端直接讀取 |
| 即時水情 | 研究區 6 個水利署水位站的最新水位、與官方警戒水位比較、資料新鮮度、上游集水區雨量（1/3/6/12/24 小時累積與逐時圖） | 前端每 5 分鐘讀取；歷史趨勢與氣象署雨量站需要後端排程 |
| 防災避難 | 消防署避難收容處所（光復、鳳林、萬榮 40 處），依鄉鎮、村里、適用災害、避難弱者篩選；以目前位置、地圖點選或地址搜尋找最近的收容處所（直線距離）；民眾回報的即時災情 | 收容處所為靜態檔，開設狀態由後端 `shelter_status` 提供 |

設計原則（照實作計畫）：

- 淹水潛勢是**降雨情境模擬**，不是堰塞湖潰決或溢流模擬，也不是即時淹水範圍，畫面上一律註明。
- 圖層代碼不自行猜測：10 個情境都向水利署服務查證過（見下表）。
- 即時資料標示觀測時間（臺灣時間）與新鮮度：正常更新、資料延遲、資料中斷、無資料。延遲或中斷時顯示的是最後有效值，並明確說明。
- 警戒只用各站官方警戒水位；官方沒有警戒值的測站（馬鞍溪橋）不自行設定門檻。「未達警戒」不使用綠色，避免被讀成安全。
- 缺值存 `NULL`、畫成灰色短線，不當成 0。
- 收容處所開設狀態預設「未確認」，不代表關閉。距離是直線距離，不是道路距離；本站不提供導航，也不把舊版疏散圖當成官方指引。
- 金鑰不進前端與儲存庫：氣象署授權碼只放在 Supabase Edge Function 的 secrets。

## 資料來源

| 資料 | 來源 | 取用方式 | 查證日期 |
|---|---|---|---|
| 淹水潛勢圖（6h 150/250/350、12h 200/300/400、24h 200/350/500/650 mm） | 經濟部水利署 水利空間資訊服務平台 `GIC_WMS` MapServer，圖層 id 107–116（WMS 名稱 `flood_{雨量}mm_{延時}hr`） | REST `export`（關閉標註）出圖磚；`query` 查點位深度（`Class` 1–5） | 2026-12-16 |
| 即時水位 | 水利署開放資料 `73c4c3de-4045-4765-abeb-89f9f9cd5ff0`（[data.gov.tw/dataset/25768](https://data.gov.tw/dataset/25768)） | 不需金鑰、允許跨網域，前端直接讀取 | 2026-12-16 |
| 警戒水位與測站座標 | 水利署 河川水位測站站況 `c4acc691-7416-40ca-9464-292c0c00da92`（[data.gov.tw/dataset/22227](https://data.gov.tw/dataset/22227)） | 由 `scripts/process_disaster_data.mjs` 轉成 `src/config/waterStations.json` | 2026-12-16 |
| 上游集水區雨量 | 水利署 水位站上游集水區即時降雨量 `01a17b56-ba21-72cd-ae77-3d058fe5680f` | 不需金鑰，前端直接讀取（約 2 MB，每 15 分鐘） | 2026-12-16 |
| 雨量站（自動雨量站） | 中央氣象署 O-A0002-001 | 需授權碼，由 Edge Function `fetch-rainfall` 介接 | 未部署 |
| 避難收容處所 | 內政部消防署 避難收容處所點位檔（[data.gov.tw/dataset/73242](https://data.gov.tw/dataset/73242)） | `scripts/process_disaster_data.mjs` 轉成 `public/disaster/shelters.geojson`，**不含管理人姓名與電話** | 2026-12-16 |
| 官方疏散路線、集合點、堰塞湖警戒範圍 | 花蓮縣政府、光復鄉公所 | 尚未取得最新版向量資料，`public/disaster/` 內為空檔 | — |

研究區水位站：

| 站號 | 站名 | 河川 | 一級／二級警戒（m） |
|---|---|---|---|
| 2420H036（備援 2420H36C、2420H36A） | 馬鞍溪橋 | 馬太鞍溪 | 官方未提供 |
| 2420H037（備援 2420H37A） | 萬里溪橋 | 萬里溪 | 138.4／137.4 |
| 2420H043 | 箭瑛大橋 | 花蓮溪 | 86／84.8 |
| 2420H046 | 米棧大橋 | 花蓮溪 | 44.3／42.7 |
| 2420H018 | 平林 | 壽豐溪 | 161.4／160.6 |
| 2370H019 | 馬遠橋 | 富源溪 | 164.7／163.7 |

## 程式位置

```
src/
  config/floodScenarios.ts       10 種情境、圖層 id、深度分級與顏色
  config/monitoring.ts           即時水情資料來源、更新頻率、新鮮度門檻
  config/waterStations.json      研究區水位站（腳本產生）
  services/floodService.ts       淹水潛勢出圖網址與點位查詢
  services/monitoringService.ts  水位、集水區雨量、後端歷史資料與氣象署雨量站
  services/shelterService.ts     收容處所、開設狀態、疏散圖層、民眾回報災情
  hooks/useDisasterController.ts 災害防救模式的狀態
  hooks/useMonitoringData.ts     即時水情定時更新
  components/disaster/           面板、地圖圖層、測站詳細、小圖表
  styles/disaster.css            災害防救模組樣式
  styles/refresh.css             全站視覺調整
public/disaster/                 收容處所、疏散路線、集合點、警戒範圍、metadata.json
scripts/process_disaster_data.mjs
supabase/migrations/20261216000000_disaster_monitoring.sql
supabase/functions/fetch-rainfall、fetch-waterlevel、_shared/
```

## 更新收容處所與水位站資料

```bash
node scripts/process_disaster_data.mjs
```

部分政府網站沒有提供完整憑證鏈，Node 可能下載失敗（`UNABLE_TO_GET_ISSUER_CERT`）。這時先用瀏覽器下載兩個檔案，再指定本機路徑，**不要關閉 TLS 驗證**：

```bash
node scripts/process_disaster_data.mjs --shelter-csv 下載的收容處所.csv --wra-stations 下載的測站站況.json
```

收容處所的新版資料要再與地方政府最新收容計畫核對；核對後在 `shelter_status.verified_at` 填日期。

## 後端（Supabase）

前端在沒有後端時仍可運作：水位與集水區雨量直接讀水利署。後端負責三件事：

1. 定期保存水位，畫出過去 24 小時趨勢（水利署公開服務只給最新一筆）。
2. 介接需要授權碼的氣象署雨量站。
3. 提供收容處所開設狀態。

### 1. 建立資料表

在 Supabase SQL Editor 執行 `supabase/migrations/20261216000000_disaster_monitoring.sql`，或用 CLI：

```bash
supabase db push
```

建立 `monitoring_stations`、`monitoring_observations`（`UNIQUE(station_id, observed_at)`）、view `monitoring_latest`、`shelter_status`，並寫入 6 個水位站。三張表都開 RLS，只允許讀取；寫入只有 service role。

### 2. 設定金鑰與部署 Edge Functions

到[氣象資料開放平臺](https://opendata.cwa.gov.tw/)申請授權碼，然後：

```bash
supabase secrets set CWA_API_KEY=你的授權碼
supabase secrets set CRON_SECRET=自己產生的一段隨機字串
supabase functions deploy fetch-rainfall
supabase functions deploy fetch-waterlevel
```

`CRON_SECRET` 可省略；設定後，呼叫時必須帶 `x-cron-secret` 標頭，避免他人反覆觸發。`RAIN_TOWNS` 可改要保留的鄉鎮（預設 `光復鄉,鳳林鎮,萬榮鄉`）。

先手動呼叫一次確認（回應會列出存了幾筆、哪些站缺資料）：

```bash
curl -X POST "https://<專案代號>.supabase.co/functions/v1/fetch-waterlevel" \
  -H "Authorization: Bearer <anon key>" -H "x-cron-secret: <CRON_SECRET>"
```

氣象署 API 的欄位大小寫不一致（例如 `Past1hr`、`Past6Hr`），程式以不分大小寫方式取值；第一次部署後請對照回應與氣象署網頁的數值確認一次。若 Edge Function 出現憑證錯誤，與上面腳本同樣是政府網站憑證鏈不完整，請回報給該機關或改用其他介接方式，不要關閉驗證。

### 3. 排程

在 Dashboard 啟用 `pg_cron` 與 `pg_net` 擴充，並把專案網址與金鑰存進 Vault（不要寫進 migration 或儲存庫）：

```sql
select vault.create_secret('https://<專案代號>.supabase.co', 'project_url');
select vault.create_secret('<anon key>', 'anon_key');
select vault.create_secret('<CRON_SECRET>', 'cron_secret');
```

建立排程（依實作計畫：雨量 10 分鐘、水位 60 分鐘；水利署水位每 10 分鐘觀測一筆，若要更細的趨勢可把水位也改成 10 分鐘）：

```sql
select cron.schedule('fetch-rainfall', '*/10 * * * *', $$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'project_url') || '/functions/v1/fetch-rainfall',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'anon_key'),
      'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'cron_secret')
    ),
    body := '{}'::jsonb
  );
$$);

select cron.schedule('fetch-waterlevel', '5 * * * *', $$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'project_url') || '/functions/v1/fetch-waterlevel',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'anon_key'),
      'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'cron_secret')
    ),
    body := '{}'::jsonb
  );
$$);

-- 只保留 90 天觀測資料
select cron.schedule('monitoring-cleanup', '30 3 * * *', $$
  delete from public.monitoring_observations where observed_at < now() - interval '90 days';
$$);
```

部署後，前端會自動：在測站詳細顯示過去 24 小時水位圖、在地圖上顯示氣象署雨量站（3 小時內有資料的站）。

### 4. 更新收容處所開設狀態

`shelter_id` 對應 `shelters.geojson` 的 `id`（例如 `nfa-123`）。依鄉鎮公所或縣府公告更新：

```sql
insert into public.shelter_status (shelter_id, open_status, source, source_url, updated_at)
values ('nfa-123', '已開設', '光復鄉公所公告', 'https://www.guangfu.gov.tw/', now())
on conflict (shelter_id) do update set
  open_status = excluded.open_status, source = excluded.source,
  source_url = excluded.source_url, updated_at = now();
```

狀態只能是「已開設、已滿、未確認、已撤除」。撤除開設時請改回「未確認」或「已撤除」，不要刪除紀錄。

## 官方疏散路線（Level 2）

`public/disaster/evacuation_routes.geojson`、`assembly_points.geojson`、`warning_zones.geojson` 目前是空的。取得花蓮縣政府、光復鄉公所最新版堰塞湖避難疏散收容計畫後：

1. 以 QGIS 數化，匯出 EPSG:4326 GeoJSON 取代原檔。
2. 路線欄位：`route_id`、`village`、`route_name`、`route_type`（主要／替代）、`destination_id`（對應收容處所 id）、`disaster_type`、`source`、`plan_version`、`verified_at`、`status`。
3. 經地方防災人員查核後再填 `verified_at`；未查核的路線在地圖上以虛線顯示並提示。

檔案有資料後，地圖與「防災避難」分頁會自動顯示，不需改程式。路網分析（Level 3）等官方路線與道路通阻資料穩定後再評估。

## 尚未完成

- 後端排程尚未部署（需要專案管理者的 Supabase 權限與氣象署授權碼）。
- 官方疏散路線、集合點、堰塞湖警戒範圍尚未取得。
- 收容處所開設狀態需要有人依官方公告維護。
- Edge Functions 尚未在 Supabase 上實際執行測試。
