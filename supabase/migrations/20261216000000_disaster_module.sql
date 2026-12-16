-- 馬太鞍溪 WebGIS 防災功能擴充模組（即時水情監測與收容處所開設狀態）
-- 對應《馬太鞍溪 WebGIS 防災功能擴充實作計畫》02 / BACKEND 與 03 / EVACUATION IMPLEMENTATION
--
-- 安全與資料原則：
-- 1. 公開前端（anon / authenticated）僅具 SELECT 權限；寫入僅限 Edge Functions（service_role）。
-- 2. monitoring_observations 設 UNIQUE(station_id, observed_at)，以 upsert 避免重複寫入。
-- 3. 未提供或異常之觀測時段一律存為 NULL，禁止填入 0。
-- 4. warning_levels 僅記錄水利署／官方正式公告之警戒水位門檻；官方未公告者留空物件 {}，前端不得自行設定統一水位門檻。

create table if not exists public.monitoring_stations (
  id text primary key,                        -- 格式：cwa:<StationId> 或 wra:<StationId>
  station_code text not null unique,
  station_name text not null,
  station_type text not null
    check (station_type in ('rainfall', 'water_level')),
  basin text not null,
  township text,
  river_or_area text,
  source text not null,
  latitude double precision not null,
  longitude double precision not null,
  altitude_meters double precision,
  warning_levels jsonb not null default '{}'::jsonb,
  expected_update_minutes integer not null default 10,
  is_active boolean not null default true,
  updated_at timestamptz not null default now()
);

create table if not exists public.monitoring_observations (
  id bigint generated always as identity primary key,
  station_id text not null
    references public.monitoring_stations(id) on delete cascade,
  observed_at timestamptz not null,
  fetched_at timestamptz not null default now(),
  rain_10min numeric,
  rain_1h numeric,
  rain_3h numeric,
  rain_6h numeric,
  rain_12h numeric,
  rain_24h numeric,
  water_level numeric,
  quality_status text not null default 'ok'
    check (quality_status in ('ok', 'suspect', 'missing', 'delayed')),
  constraint monitoring_observations_station_observed_unique
    unique (station_id, observed_at)
);

create index if not exists monitoring_observations_station_time_idx
  on public.monitoring_observations (station_id, observed_at desc);

create table if not exists public.shelter_status (
  shelter_id text primary key,                -- 對應 public/disaster/shelters.geojson properties.shelter_id
  official_code text,                         -- 官方 EMIC / 消防署識別碼（供對照用）
  shelter_name text not null,
  township text,
  status text not null default 'unconfirmed'
    check (status in ('open', 'full', 'unconfirmed', 'closed')),
  current_occupancy integer,
  capacity integer,
  source_updated_at timestamptz,
  fetched_at timestamptz not null default now(),
  note text
);

-- 啟用 RLS：公開使用者僅能讀取公開觀測與收容狀態，僅 service_role（Edge Functions）可寫入
alter table public.monitoring_stations enable row level security;
alter table public.monitoring_observations enable row level security;
alter table public.shelter_status enable row level security;

drop policy if exists "monitoring_stations_public_read" on public.monitoring_stations;
create policy "monitoring_stations_public_read"
  on public.monitoring_stations
  for select
  to anon, authenticated
  using (true);

drop policy if exists "monitoring_observations_public_read" on public.monitoring_observations;
create policy "monitoring_observations_public_read"
  on public.monitoring_observations
  for select
  to anon, authenticated
  using (true);

drop policy if exists "shelter_status_public_read" on public.shelter_status;
create policy "shelter_status_public_read"
  on public.shelter_status
  for select
  to anon, authenticated
  using (true);

-- 寫入馬太鞍溪流域及光復、鳳林、萬榮周邊官方正式測站清冊
-- 資料來源：
--   雨量站：中央氣象署 O-A0002-001 / C-B0074-002 正式站號與 WGS84 座標
--   水位站：經濟部水利署 河川水位測站站況 (c4acc691-7416-40ca-9464-292c0c00da92) TWD97 轉 WGS84 座標與官方警戒水位
insert into public.monitoring_stations (
  id, station_code, station_name, station_type, basin, township, river_or_area,
  source, latitude, longitude, altitude_meters, warning_levels, expected_update_minutes, is_active
) values
  -- 上游山區雨量站（馬太鞍溪／萬里溪集水區）
  ('cwa:C1T950', 'C1T950', '太安', 'rainfall', '花蓮溪流域（馬太鞍溪上游）', '萬榮鄉', '馬太鞍苗圃', '中央氣象署 (O-A0002-001)', 23.666719, 121.370128, 1050.0, '{}'::jsonb, 10, true),
  ('cwa:C0TC20', 'C0TC20', '光復林道16K', 'rainfall', '花蓮溪流域（馬太鞍溪上游）', '萬榮鄉', '光復林道', '中央氣象署 (O-A0002-001)', 23.667010, 121.369490, null, '{}'::jsonb, 10, true),
  ('cwa:01T660', '01T660', '馬太安', 'rainfall', '花蓮溪流域（馬太鞍溪中上游）', '萬榮鄉', '馬太鞍溪', '中央氣象署／農業部農村水保署合作站 (O-A0002-001)', 23.672706, 121.371893, null, '{}'::jsonb, 10, true),
  ('cwa:01T9N0', '01T9N0', '馬太安(6K)', 'rainfall', '花蓮溪流域（馬太鞍溪中游）', '萬榮鄉', '馬太鞍溪 6K', '中央氣象署／合作站 (O-A0002-001)', 23.670800, 121.389050, null, '{}'::jsonb, 10, true),
  ('cwa:C0TC60', 'C0TC60', '王武塔山', 'rainfall', '花蓮溪流域（萬里溪上游山區）', '萬榮鄉', '王武塔山', '中央氣象署 (O-A0002-001)', 23.721627, 121.343577, null, '{}'::jsonb, 10, true),

  -- 中下游光復鄉、萬榮鄉、鳳林鎮雨量站
  ('cwa:81T1C0', '81T1C0', '明利國小', 'rainfall', '花蓮溪流域（馬太鞍溪出谷北側）', '萬榮鄉', '明利村', '中央氣象署／合作站 (O-A0002-001)', 23.706388, 121.412500, null, '{}'::jsonb, 10, true),
  ('cwa:C0T960', 'C0T960', '光復', 'rainfall', '花蓮溪流域（馬太鞍溪下游平原）', '光復鄉', '光復糖廠', '中央氣象署 (O-A0002-001)', 23.660694, 121.424964, 120.0, '{}'::jsonb, 10, true),
  ('cwa:88T920', '88T920', '大興', 'rainfall', '花蓮溪流域（光復溪支流）', '光復鄉', '大興村', '中央氣象署／水利署合作站 (O-A0002-001)', 23.631944, 121.397778, null, '{}'::jsonb, 10, true),
  ('cwa:01T9L0', '01T9L0', '東富', 'rainfall', '花蓮溪流域（光復東側）', '光復鄉', '東富村', '中央氣象署／合作站 (O-A0002-001)', 23.685099, 121.481693, null, '{}'::jsonb, 10, true),
  ('cwa:C0Z080', 'C0Z080', '富源', 'rainfall', '花蓮溪流域（富源溪）', '光復鄉', '大豐村', '中央氣象署 (O-A0002-001)', 23.587642, 121.378225, 298.0, '{}'::jsonb, 10, true),
  ('cwa:C0Z200', 'C0Z200', '萬榮', 'rainfall', '花蓮溪流域（萬里溪下游）', '鳳林鎮', '長橋里（長橋國小）', '中央氣象署 (O-A0002-001)', 23.709219, 121.420106, 153.0, '{}'::jsonb, 10, true),
  ('cwa:C2TB90', 'C2TB90', '長橋', 'rainfall', '花蓮溪流域（萬里溪匯流段）', '鳳林鎮', '長橋里', '中央氣象署 (O-A0002-001)', 23.687400, 121.461860, null, '{}'::jsonb, 10, true),
  ('cwa:C0T9G0', 'C0T9G0', '鳳林山', 'rainfall', '花蓮溪流域（鳳林西側山區）', '鳳林鎮', '鳳林山區', '中央氣象署 (O-A0002-001)', 23.735269, 121.420131, 605.0, '{}'::jsonb, 10, true),
  ('cwa:C0Z160', 'C0Z160', '鳳林', 'rainfall', '花蓮溪流域（鳳林平原）', '鳳林鎮', '鳳林市區', '中央氣象署 (O-A0002-001)', 23.746114, 121.453411, 124.0, '{}'::jsonb, 10, true),
  ('cwa:01T560', '01T560', '西林', 'rainfall', '花蓮溪流域（壽豐溪南側）', '萬榮鄉', '西林村', '中央氣象署／合作站 (O-A0002-001)', 23.819211, 121.432111, null, '{}'::jsonb, 10, true),

  -- 水利署河川水位站（花蓮溪水系 2420）
  ('wra:2420H036', '2420H036', '馬鞍溪橋', 'water_level', '花蓮溪流域', '光復鄉', '馬太鞍溪（大同村）', '經濟部水利署即時水位資料', 23.687139, 121.409043, null, '{}'::jsonb, 60, true),
  ('wra:2420H037', '2420H037', '萬里溪橋', 'water_level', '花蓮溪流域', '鳳林鎮', '萬里溪（長橋里）', '經濟部水利署即時水位資料', 23.720120, 121.426885, null, '{"level1": 138.4, "level2": 137.4}'::jsonb, 60, true),
  ('wra:2420H043', '2420H043', '箭瑛大橋', 'water_level', '花蓮溪流域', '鳳林鎮', '花蓮溪主流', '經濟部水利署即時水位資料', 23.732113, 121.489283, null, '{"level1": 86.0, "level2": 84.8}'::jsonb, 60, true),
  ('wra:2420H018', '2420H018', '平林', 'water_level', '花蓮溪流域', '壽豐鄉', '壽豐溪（近萬榮西林）', '經濟部水利署即時水位資料', 23.811752, 121.451739, null, '{"level1": 161.4, "level2": 160.6}'::jsonb, 60, true),
  ('wra:2420H046', '2420H046', '米棧大橋', 'water_level', '花蓮溪流域', '壽豐鄉', '花蓮溪主流下游', '經濟部水利署即時水位資料', 23.840055, 121.527809, null, '{"level1": 44.3, "level2": 42.7}'::jsonb, 60, true)
on conflict (id) do update set
  station_name = excluded.station_name,
  basin = excluded.basin,
  township = excluded.township,
  river_or_area = excluded.river_or_area,
  source = excluded.source,
  latitude = excluded.latitude,
  longitude = excluded.longitude,
  altitude_meters = excluded.altitude_meters,
  warning_levels = excluded.warning_levels,
  expected_update_minutes = excluded.expected_update_minutes,
  is_active = excluded.is_active,
  updated_at = now();

-- ============================================================================
-- Supabase Cron 排程設定參考（於 Supabase SQL Editor 啟用 pg_cron 與 pg_net 後執行；
-- 請使用 Supabase Vault 儲存 project_url 與 service_role_key，切勿將金鑰寫入版控）
-- ============================================================================
-- select cron.schedule(
--   'fetch-cwa-rainfall-every-10m',
--   '*/10 * * * *',
--   $$
--   select net.http_post(
--     url := (select decrypted_secret from vault.decrypted_secrets where name = 'project_url') || '/functions/v1/fetch-rainfall',
--     headers := jsonb_build_object(
--       'Content-Type', 'application/json',
--       'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'service_role_key')
--     ),
--     body := '{}'::jsonb
--   );
--   $$
-- );
--
-- select cron.schedule(
--   'fetch-wra-waterlevel-hourly',
--   '5 * * * *',
--   $$
--   select net.http_post(
--     url := (select decrypted_secret from vault.decrypted_secrets where name = 'project_url') || '/functions/v1/fetch-waterlevel',
--     headers := jsonb_build_object(
--       'Content-Type', 'application/json',
--       'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'service_role_key')
--     ),
--     body := '{}'::jsonb
--   );
--   $$
-- );
