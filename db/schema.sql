-- ===========================================================================
-- AquaGuard AI — Supabase / PostgreSQL schema
-- ===========================================================================
-- The prototype runs entirely on the in-browser simulator, so this schema is
-- not required to demo the app. It is the persistence layer you would create
-- when swapping simulated readings for real IoT telemetry: the column names
-- match the `zone` object produced by `src/services/simulation.js` one-for-one.
--
--   Run in the Supabase SQL editor, or:  psql -f db/schema.sql
-- ===========================================================================

create extension if not exists "pgcrypto";

-- ---------------------------------------------------------------------------
-- Static network definition (mirrors src/data/mockData.js)
-- ---------------------------------------------------------------------------

create table if not exists zones (
  id                text primary key,              -- 'A', 'B', …
  name              text        not null,
  households        integer     not null default 0,
  latitude          double precision not null,
  longitude         double precision not null,
  junction_id       text,
  pump_name         text,
  valves            text[]      not null default '{}',
  normal_flow_lpm   numeric(8,2) not null,         -- expected flow
  normal_pressure_bar numeric(5,2) not null,       -- expected pressure
  avg_consumption_lpm numeric(8,2) not null,       -- historical average
  base_tank_percent numeric(5,2) not null default 80,
  created_at        timestamptz not null default now()
);

create table if not exists pumps (
  id                text primary key,
  name              text not null,
  station           text,
  rated_flow_lpm    numeric(8,2),
  installed_on      date,
  last_service_on   date
);

-- ---------------------------------------------------------------------------
-- Time-series telemetry — one row per sensor sweep per zone
-- ---------------------------------------------------------------------------

create table if not exists sensor_readings (
  id              bigserial primary key,
  zone_id         text not null references zones(id) on delete cascade,
  recorded_at     timestamptz not null default now(),
  flow_lpm        numeric(8,2) not null,
  pressure_bar    numeric(5,2) not null,
  tank_level_pct  numeric(5,2) not null,
  consumption_lpm numeric(8,2) not null,
  pump_status     text not null check (pump_status in ('RUNNING','STOPPED','FAULT')),
  valve_status    text not null check (valve_status in ('OPEN','CLOSED')),
  temperature_c   numeric(5,2),
  ph              numeric(4,2),
  turbidity_ntu   numeric(6,2),
  tds_ppm         numeric(7,2),
  chlorine_mgl    numeric(5,2)
);

-- Telemetry is always queried "latest first, per zone, over a window".
create index if not exists idx_readings_zone_time
  on sensor_readings (zone_id, recorded_at desc);

-- Optional: convert to a TimescaleDB hypertable for high-frequency ingest.
-- select create_hypertable('sensor_readings', 'recorded_at', if_not_exists => true);

create table if not exists pump_readings (
  id              bigserial primary key,
  pump_id         text not null references pumps(id) on delete cascade,
  recorded_at     timestamptz not null default now(),
  status          text not null,
  efficiency_pct  numeric(5,2),
  vibration_mms   numeric(5,2),
  motor_temp_c    numeric(5,2),
  runtime_hours   numeric(10,2)
);

-- ---------------------------------------------------------------------------
-- AI output: alerts & predictions
-- ---------------------------------------------------------------------------

create table if not exists alerts (
  id                uuid primary key default gen_random_uuid(),
  zone_id           text references zones(id) on delete cascade,
  code              text not null,                 -- LEAK, LOW_PRESSURE, …
  title             text not null,
  severity          text not null check (severity in ('CRITICAL','WARNING')),
  confidence        integer not null check (confidence between 0 and 100),
  observation       text,                          -- what the agent saw
  analysis          text,                          -- why it concluded this
  recommendation    text,                          -- what to do about it
  estimated_loss_lpm numeric(8,2) default 0,
  status            text not null default 'ACTIVE'
                      check (status in ('ACTIVE','ACKNOWLEDGED','RESOLVED')),
  raised_at         timestamptz not null default now(),
  resolved_at       timestamptz,
  resolved_by       text
);

create index if not exists idx_alerts_status_time on alerts (status, raised_at desc);

create table if not exists predictions (
  id             uuid primary key default gen_random_uuid(),
  zone_id        text references zones(id) on delete set null,
  type           text not null,
  prediction     text not null,
  probability    integer not null check (probability between 0 and 100),
  severity       text not null,
  reason         text,
  action         text,
  expected_at    timestamptz,
  generated_at   timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Operator audit trail (Control Center actions)
-- ---------------------------------------------------------------------------

create table if not exists control_actions (
  id            uuid primary key default gen_random_uuid(),
  actor         text not null default 'operator',
  action_type   text not null,                     -- CLOSE_VALVE, RESTART_PUMP, …
  zone_id       text references zones(id) on delete set null,
  pump_id       text references pumps(id) on delete set null,
  detail        text,
  simulated     boolean not null default true,     -- prototype writes true
  performed_at  timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Convenience view: newest reading per zone (what the dashboard renders)
-- ---------------------------------------------------------------------------

create or replace view latest_readings as
select distinct on (zone_id) *
from sensor_readings
order by zone_id, recorded_at desc;

-- ---------------------------------------------------------------------------
-- Row Level Security — enable before exposing Supabase to a browser client
-- ---------------------------------------------------------------------------
-- alter table sensor_readings enable row level security;
-- create policy "read telemetry" on sensor_readings for select using (true);
