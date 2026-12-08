-- MockDraftable source-of-truth schema (Cloudflare D1 / SQLite).
--
-- Ported from the original Postgres schema with table/column names unchanged.
-- Legacy data contains dangling school ids and duplicate measurement rows, so
-- foreign keys and uniqueness are deliberately not enforced on those tables.
-- The materializer resolves duplicates by taking each player's best result.

create table t_school (
  id integer primary key autoincrement,
  name text not null
);
create index i_school_name on t_school (name);

-- status: 0 = listed, 1 = pending review, 2 = novelty (hidden from rosters/stats)
create table t_player (
  id integer primary key autoincrement,
  oldid integer,
  status integer not null default 0,
  first_name text not null,
  last_name text not null,
  draft_year integer not null,
  canonical_name text not null unique,
  school_id integer
);
create index i_player_oldid on t_player (oldid);

create table t_position_eligibility (
  player_id integer not null,
  position_id integer not null,
  status integer not null default 0
);
create index i_position_eligibility_player_id on t_position_eligibility (player_id);

-- source: 1 = NFL combine, 2 = pro day, 3 = other weigh-in
create table t_measurement (
  id integer primary key autoincrement,
  status integer not null default 0,
  player_id integer not null,
  measurable_id integer not null,
  measurement real not null,
  source integer not null
);
create index i_measurement_player_id on t_measurement (player_id);
