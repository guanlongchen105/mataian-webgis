-- 災害防救模組：即時水情與收容處所開設狀態
--
-- monitoring_stations      測站基本資料（氣象署雨量站、水利署水位站）
-- monitoring_observations  觀測值；同一測站同一觀測時間只存一筆（UNIQUE + upsert），缺值存 NULL，不存 0
-- monitoring_latest        各測站最新一筆（前端讀這個 view）
-- shelter_status           收容處所開設狀態，由管理者依官方公告更新
--
-- 權限：三張表都開 RLS，只建「所有人可讀」的 policy，不建寫入 policy。
-- 前端的 anon key 只能讀；寫入只有 Edge Function（service role）與後台管理者。
-- 氣象署 API 金鑰放在 Edge Function 的 secrets（CWA_API_KEY），不進前端與儲存庫。

create table if not exists public.monitoring_stations (
  station_id text primary key,                 -- 'cwa-C0Z100'、'wra-2420H036'
  station_type text not null check (station_type in ('rain', 'water_level')),
  source text not null check (source in ('CWA', 'WRA')),
  source_station_id text not null,             -- 官方站號
  source_aliases text[] not null default '{}', -- 同一站的其他傳輸站號（水利署部分測站有 A、C 結尾的備援站號）
  station_name text not null,
  county text,
  town text,
  river text,
  latitude double precision,
  longitude double precision,
  alert_level_1 numeric,                       -- 一級警戒水位（公尺），官方未提供時為 NULL
  alert_level_2 numeric,
  alert_level_3 numeric,
  active boolean not null default true,
  updated_at timestamptz not null default now()
);

create table if not exists public.monitoring_observations (
  id bigint generated always as identity primary key,
  station_id text not null references public.monitoring_stations (station_id) on delete cascade,
  observed_at timestamptz not null,            -- 官方觀測時間（臺灣時間轉成 timestamptz）
  rain_10m numeric,
  rain_1h numeric,
  rain_3h numeric,
  rain_6h numeric,
  rain_12h numeric,
  rain_24h numeric,
  water_level numeric,                         -- 公尺
  quality_flag text,                           -- 官方檢核結果等註記
  fetched_at timestamptz not null default now(),
  constraint monitoring_observations_station_time_key unique (station_id, observed_at)
);

create index if not exists monitoring_observations_station_time_idx
  on public.monitoring_observations (station_id, observed_at desc);

alter table public.monitoring_stations enable row level security;
alter table public.monitoring_observations enable row level security;

drop policy if exists "monitoring_stations public read" on public.monitoring_stations;
create policy "monitoring_stations public read"
  on public.monitoring_stations for select
  to anon, authenticated
  using (true);

drop policy if exists "monitoring_observations public read" on public.monitoring_observations;
create policy "monitoring_observations public read"
  on public.monitoring_observations for select
  to anon, authenticated
  using (true);

-- 各測站最新一筆觀測。security_invoker：以查詢者權限執行，沿用上面的 RLS
create or replace view public.monitoring_latest
with (security_invoker = true) as
select distinct on (o.station_id)
  o.station_id,
  s.station_type,
  s.source,
  s.station_name,
  s.town,
  s.river,
  s.latitude,
  s.longitude,
  s.alert_level_1,
  s.alert_level_2,
  o.observed_at,
  o.rain_10m,
  o.rain_1h,
  o.rain_24h,
  o.water_level,
  o.quality_flag,
  o.fetched_at
from public.monitoring_observations o
join public.monitoring_stations s using (station_id)
where s.active
order by o.station_id, o.observed_at desc;

grant select on public.monitoring_latest to anon, authenticated;

-- 收容處所開設狀態。shelter_id 對應 public/disaster/shelters.geojson 的 id（例如 'nfa-123'）
-- 沒有資料的收容處所，前端一律顯示「未確認」（不代表關閉）
create table if not exists public.shelter_status (
  shelter_id text primary key,
  open_status text not null default '未確認'
    check (open_status in ('已開設', '已滿', '未確認', '已撤除')),
  source text,                                 -- 例如「光復鄉公所臉書公告」
  source_url text,
  note text,
  verified_at date,                            -- 與地方政府收容計畫核對的日期
  updated_at timestamptz not null default now()
);

alter table public.shelter_status enable row level security;

drop policy if exists "shelter_status public read" on public.shelter_status;
create policy "shelter_status public read"
  on public.shelter_status for select
  to anon, authenticated
  using (true);

-- 研究區水位站（與 src/config/waterStations.json 相同，警戒值取自水利署河川水位測站站況）
insert into public.monitoring_stations
  (station_id, station_type, source, source_station_id, source_aliases, station_name, county, town, river,
   latitude, longitude, alert_level_1, alert_level_2, alert_level_3)
values
  ('wra-2420H036', 'water_level', 'WRA', '2420H036', '{2420H36C,2420H36A}', '馬鞍溪橋', '花蓮縣', '光復鄉', '馬太鞍溪',
   23.687139, 121.409043, null, null, null),
  ('wra-2420H037', 'water_level', 'WRA', '2420H037', '{2420H37A}', '萬里溪橋', '花蓮縣', '鳳林鎮', '萬里溪',
   23.72012, 121.426885, 138.4, 137.4, null),
  ('wra-2420H043', 'water_level', 'WRA', '2420H043', '{}', '箭瑛大橋', '花蓮縣', '鳳林鎮', '花蓮溪',
   23.732113, 121.489283, 86, 84.8, null),
  ('wra-2420H046', 'water_level', 'WRA', '2420H046', '{}', '米棧大橋', '花蓮縣', '壽豐鄉', '花蓮溪',
   23.840055, 121.527809, 44.3, 42.7, null),
  ('wra-2420H018', 'water_level', 'WRA', '2420H018', '{}', '平林', '花蓮縣', '壽豐鄉', '壽豐溪',
   23.811752, 121.451739, 161.4, 160.6, null),
  ('wra-2370H019', 'water_level', 'WRA', '2370H019', '{}', '馬遠橋', '花蓮縣', '萬榮鄉', '富源溪',
   23.571816, 121.366429, 164.7, 163.7, null)
on conflict (station_id) do update set
  source_aliases = excluded.source_aliases,
  station_name = excluded.station_name,
  alert_level_1 = excluded.alert_level_1,
  alert_level_2 = excluded.alert_level_2,
  alert_level_3 = excluded.alert_level_3,
  updated_at = now();

-- 排程（pg_cron + pg_net）需要專案網址與金鑰，請依 docs/disaster-module.md 的步驟在 SQL Editor 執行，
-- 不寫在 migration 裡，避免把專案設定寫進儲存庫。
