-- Reference data and the SQL-owned domain rules.
--
-- Rules that are naturally relational live here as views, and are the single
-- implementation: the Worker queries them for search, and the materializer
-- reads them to build everything it precomputes. Rules SQL can't express well
-- (primary position, percentiles, comparisons) stay in src/domain.
--
-- t_position / t_measurable mirror src/domain/positions.ts and measurables.ts;
-- test/sql.test.ts fails if they drift apart.

-- abbreviation doubles as the position's id in URLs, so it must be unique.
create table t_position (
  key integer primary key,
  abbreviation text not null unique
);

-- Extra positions implied by a position beyond its key-prefix ancestors:
-- one-gap DEs and 3-4 OLBs also count as EDGE defenders.
create table t_position_implies (
  position_key integer not null references t_position (key),
  implied_key integer not null references t_position (key),
  primary key (position_key, implied_key)
);

-- direction: which way is better. ASC (lower is better) for timed drills.
create table t_measurable (
  key integer primary key,
  id text not null unique,
  direction text not null check (direction in ('ASC', 'DESC'))
);

create index i_measurement_player_measurable on t_measurement (player_id, measurable_id);
create index i_position_eligibility_position on t_position_eligibility (position_id);

insert into t_position (key, abbreviation) values
  (1, 'ATH'),
  (2, 'SKILL'),
  (21, 'QB'),
  (22, 'BALL'),
  (221, 'RB'),
  (2211, 'FB'),
  (2212, 'HB'),
  (22121, 'SYB'),
  (22122, '3DB'),
  (222, 'OW'),
  (223, 'WR'),
  (2231, 'SR'),
  (2232, 'OR'),
  (22321, 'Z'),
  (22322, 'X'),
  (224, 'TE'),
  (2241, 'JKR'),
  (2242, 'HTE'),
  (2243, 'FTE'),
  (2244, 'YTE'),
  (3, 'OL'),
  (31, 'OT'),
  (311, 'LT'),
  (312, 'SWT'),
  (313, 'RT'),
  (32, 'IOL'),
  (321, 'OG'),
  (3211, 'LG'),
  (3212, 'RG'),
  (322, 'OC'),
  (4, 'DL'),
  (41, 'IDL'),
  (411, 'DT'),
  (4111, 'NT'),
  (41111, '0T'),
  (41112, '1T'),
  (4112, '3T'),
  (412, '5T'),
  (42, 'DE'),
  (421, 'LDE'),
  (422, 'RDE'),
  (5, 'EDGE'),
  (6, 'LB'),
  (61, '34B'),
  (611, 'SLB34'),
  (612, 'WLB34'),
  (62, 'OBLB'),
  (621, 'ILB'),
  (6211, 'HIT'),
  (6212, 'MIKE'),
  (6213, 'COVER'),
  (622, 'OLB'),
  (6221, 'SLB'),
  (6222, 'WLB'),
  (623, 'HSL'),
  (7, 'DB'),
  (71, 'S'),
  (711, 'SS'),
  (712, 'FS'),
  (72, 'CB'),
  (721, 'SCB'),
  (722, 'C2CB'),
  (723, 'PCB'),
  (8, 'ST'),
  (801, 'K'),
  (8011, 'KOS'),
  (802, 'P'),
  (803, 'LS'),
  (804, 'GUN'),
  (805, 'PP'),
  (806, 'VICE'),
  (807, 'H'),
  (808, 'U'),
  (809, 'PR'),
  (810, 'KR');

insert into t_measurable (key, id, direction) values
  (1, 'height', 'DESC'),
  (2, 'weight', 'DESC'),
  (3, 'wingspan', 'DESC'),
  (4, 'arms', 'DESC'),
  (5, 'hands', 'DESC'),
  (6, '10yd', 'ASC'),
  (7, '20yd', 'ASC'),
  (8, '40yd', 'ASC'),
  (9, 'bench', 'DESC'),
  (10, 'vertical', 'DESC'),
  (11, 'broad', 'DESC'),
  (12, '3cone', 'ASC'),
  (13, '20ss', 'ASC'),
  (14, '60ss', 'ASC');

insert into t_position_implies (position_key, implied_key) values
  (42, 5),
  (61, 5);

-- Every position a player counts toward: ATH; every position whose key is a
-- prefix of a position they're listed at (HB 2212 → RB 221 → BALL 22 → SKILL 2);
-- and anything those imply. implied_order reproduces the order positions are
-- discovered in (ATH, then each listing in turn from most to least specific,
-- then implied extras), which breaks ties when choosing a primary position.
--
-- Written as per-(player, position) correlated subqueries rather than a
-- GROUP BY so that a filter on position_key or player_id is applied first.
create view v_player_position as
select player_id, position_key, implied_order
from (
  select
    pl.id as player_id,
    pos.key as position_key,
    case
      when pos.key = 1 then -1
      else coalesce(
        (
          select min(e.rowid * 100 + 100 - length(pos.key))
          from t_position_eligibility e
          where e.player_id = pl.id
            and cast(e.position_id as text) like cast(pos.key as text) || '%'
        ),
        (
          select 9000000000000000 + min(e.rowid * 100 + 100 - length(i.position_key))
          from t_position_implies i
          join t_position_eligibility e
            on e.player_id = pl.id
            and cast(e.position_id as text) like cast(i.position_key as text) || '%'
          where i.implied_key = pos.key
        )
      )
    end as implied_order
  from t_player pl
  cross join t_position pos
)
where implied_order is not null;

-- Players who appear in rosters, search and position statistics.
-- (t_player.status: 1 = pending review, 2 = novelty.)
create view v_roster as
select pp.position_key, pp.player_id
from v_player_position pp
join t_player p on p.id = pp.player_id
where p.status not in (1, 2);

-- Each player's best result per measurable: the lowest time for timed drills,
-- the highest value otherwise. Among equal results, the earliest recorded wins
-- (it decides whether the result is marked as non-combine).
create view v_best_measurement as
select m.player_id, m.measurable_id, m.measurement, m.source
from t_measurement m
join t_measurable d on d.key = m.measurable_id
where not exists (
  select 1
  from t_measurement o
  where o.player_id = m.player_id
    and o.measurable_id = m.measurable_id
    and o.id <> m.id
    and (
      (d.direction = 'ASC' and o.measurement < m.measurement)
      or (d.direction = 'DESC' and o.measurement > m.measurement)
      or (o.measurement = m.measurement and o.id < m.id)
    )
);
