import { encodeCanonical } from "@dtr/timeline-runtime/runtime/canonical";
import { sha256 } from "@dtr/timeline-runtime/runtime/seal";
/** Decision-sized views of one compact state. No networking, keys or alternative physics. */
import { rowRuns } from "../../kernels/b2z/territory-topology-v6.mjs";
import {
  ownerAt,
  playerAt,
  neighbors,
  position,
  Q,
} from "../../kernels/b2z/world.mjs";
import { tariffs20,priceAtTariff } from "../../kernels/b2z/economy20.mjs";
import { reservoirOccupancy, reservoirSites, reservoirStandings } from "../../protocol/reservoir.mjs";
import { contextSites } from "../../../apps/b2z-observer/context-sites.mjs";
import { ballPrice, cannonPrice } from "../../kernels/b2z/pricing-v6.mjs";
import {
  legalAdjacentSites,
  legalMove,
} from "../../../apps/b2z-observer/action-quote-v6.mjs";
import { bounded, check, envelope, integer, fractionSub } from "./common.mjs";
const meaningful = new Set([
  "cannon_spawned",
  "cannon_moved",
  "ball_spawned",
  "ball_destroyed",
  "capture",
  "capture_annihilation",
  "annihilation_cleanup",
  "cannon_dormant",
  "cannon_expired",
  "rules_activated",
  "lifecycle_context",
]);
const brief = (e) =>
  Object.fromEntries(
    Object.entries(e)
      .filter(([k]) =>
        [
          "kind",
          "time",
          "sequence",
          "ball",
          "cannon",
          "owner",
          "target",
          "cell",
          "before",
          "after",
          "reason",
          "pairs",
          "dormant",
          "expired",
          "revived",
          "cancelled_capture",
        ].includes(k),
      )
      .map(([k, v]) => [
        k,
        Array.isArray(v) && v.length > 8
          ? { items: v.slice(0, 8), total: v.length, truncated: true }
          : v,
      ]),
  );
const wrap = (v, n) => ((v % n) + n) % n;
const rationalWrap = (r, n) => [
  ((r[0] % (BigInt(n) * r[1])) + BigInt(n) * r[1]) % (BigInt(n) * r[1]),
  r[1],
];
export class BoardAnalysis {
  constructor(snapshot, { history = [], receipts = [], local = null } = {}) {
    this.snapshot = snapshot;
    this.world = snapshot.world;
    this.history = history;
    this.receipts = receipts;
    this.local = local;
    check([6,12,13].includes(this.world.version), "UNSUPPORTED_ANALYSIS_SCHEMA");
    if (this.world.version >= 12) {
      const w=this.world;
      this.rates=tariffs20(w.economy,w.economy_formula_start_ns,w.playability.elapsed_ns);
      this.standings=reservoirStandings(w,ownerAt);
      this.ballCounts=new Map();
      for (const b of w.balls) this.ballCounts.set(b.owner,(this.ballCounts.get(b.owner)??0)+1);
    }
    this.rows = Array.from({ length: this.world.height }, (_, y) =>
      rowRuns(this.world, y),
    );
    check(
      this.rows.reduce((n, r) => n + r.length, 0) <= 131072,
      "ANALYSIS_SPAN_CAPACITY",
    );
    this.islands = new Map(
      this.world.playability.territories.map((r) => [
        r.id,
        {
          id: r.id,
          player: r.player,
          cells: 0,
          frontier_edges: 0,
          neighbours: new Map(),
          cannons: [],
          balls: [],
          narrow: [],
        },
      ]),
    );
    for (const c of this.world.cannons)
      this.islands.get(ownerAt(this.world, c.cell))?.cannons.push(c);
    for (const b of this.world.balls)
      this.islands.get(ownerAt(this.world, b.cell))?.balls.push(b);
    const boundary = (a, b, n) => {
      if (a === b) return;
      for (const [id, other] of [
        [a, b],
        [b, a],
      ]) {
        const r = this.islands.get(id);
        if (r) {
          r.frontier_edges += n;
          const player = this.islands.get(other)?.player ?? 0;
          r.neighbours.set(player, (r.neighbours.get(player) ?? 0) + n);
        }
      }
    };
    for (let y = 0; y < this.rows.length; y++) {
      const row = this.rows[y],
        next = this.rows[(y + 1) % this.rows.length];
      for (let i = 0; i < row.length; i++) {
        const [a, b, id] = row[i],
          r = this.islands.get(id);
        if (r) {
          r.cells += b - a;
          if (r.narrow.length < 32)
            for (const cell of [a, b - 1, Math.floor((a + b) / 2)])
              if (
                neighbors(cell, 1000, 1000, true).filter(
                  (c) => ownerAt(this.world, c) === id,
                ).length <= 2 &&
                !r.narrow.includes(cell)
              )
                r.narrow.push(cell);
        }
        boundary(id, row[(i + 1) % row.length][2], 1);
      }
      let i = 0,
        j = 0;
      while (i < row.length && j < next.length) {
        const a = row[i],
          b = next[j],
          start = Math.max(a[0] - y * 1000, b[0] - ((y + 1) % 1000) * 1000),
          end = Math.min(a[1] - y * 1000, b[1] - ((y + 1) % 1000) * 1000);
        if (end > start) boundary(a[2], b[2], end - start);
        const aa = a[1] - y * 1000,
          bb = b[1] - ((y + 1) % 1000) * 1000;
        if (aa <= bb) i++;
        if (bb <= aa) j++;
      }
    }
  }
  provenance() {
    return {
      ...this.snapshot.reference,
      trust: this.snapshot.trust,
      observation_age_ms: this.snapshot.observed_ns
        ? Math.max(
            0,
            Number(BigInt(Date.now()) * 1000000n - this.snapshot.observed_ns) /
              1e6,
          )
        : null,
      history_gaps: this.snapshot.gaps ?? [],
      operational_observed_at_ms:
        this.snapshot.operational_observed_at_ms ?? null,
      operational_age_ms:
        this.snapshot.operational_observed_at_ms === undefined
          ? null
          : Math.max(0, Date.now() - this.snapshot.operational_observed_at_ms),
      units: {
        cell: "row-major y*1000+x, 1 cell; toroidal 1000x1000",
        position: "exact rational fixed-point units, 1024 units/cell",
        velocity: "fixed-point units/logical tick",
        heading: "unsigned nat16 full turn for actions; no degree rounding",
        elapsed: "consensus-observed nanoseconds",
        money: "integer e8s; wallet fee separate",
        score: "canonical rational accrued area-time",
      },
    };
  }
  cannon(c) {
    const l = this.world.playability.lifecycle.find((l) => l.cannon === c.id),
      r = this.islands.get(ownerAt(this.world, c.cell));
    return {
      ...c,
      player: l.player,
      island: r.id,
      status: r.balls.length ? "active" : "dormant",
      supporting_balls: r.balls.length,
      deadline_ns: l.deadline_ns ?? null,
      until_expiry_ns:
        l.deadline_ns === undefined
          ? null
          : l.deadline_ns - this.world.playability.elapsed_ns,
    };
  }
  ball(b) {
    const p = position(b, this.world.time);
    return {
      ...b,
      position_fixed: p.map((r) => rationalWrap(r, 1000 * Q)),
      launch_heading:
        this.history
          .flatMap((s) => s.events.events ?? [])
          .findLast((e) => e.kind === "ball_spawned" && e.ball?.id === b.id)
          ?.heading ?? null,
      heading_note:
        "Launch heading is available only where retained; exact current velocity is authoritative.",
    };
  }
  marginal(base, held) {
    const prices=[this.rates.current,this.rates.previous].filter(Boolean)
      .map(rate=>priceAtTariff(rate,base,held)).filter(price=>price!==null);
    return prices.reduce((best,p)=>best===null||p<best?p:best,null);
  }
  nextBall(r) {
    if (!this.rates) return ballPrice(r.balls.length);
    return this.marginal(this.snapshot.configuration.ball_base_e8s,this.ballCounts.get(r.player)??0);
  }
  island(r) {
    return {
      id: r.id,
      owner_player: r.player,
      account: this.world.playability.players.find((p) => p.id === r.player)
        ?.account,
      cells: r.cells,
      status: r.balls.length ? "active" : "dormant",
      cannon_ids: r.cannons.map((c) => c.id),
      ball_ids: r.balls.map((b) => b.id),
      supporting_balls: r.balls.length,
      next_ball_e8s: this.nextBall(r),
      frontier_edges: r.frontier_edges,
      adjacent_players: [...r.neighbours].map(([player, edges]) => ({
        player,
        edges,
      })),
      risk: {
        kind: "derived heuristic, not a proven cut set",
        last_supporting_ball: r.balls.length === 1,
        narrow_connection_candidates: r.narrow.slice(0, 32),
        candidate_search:
          "bounded samples of run endpoints/midpoints; incomplete",
      },
      label_scope: "Snapshot-local; merges and splits may relabel islands",
    };
  }
  sectors(side = 4) {
    integer(side, 1, 8);
    const cells = Array.from({ length: side * side }, (_, id) => ({
      id,
      x: Math.floor(((id % side) * 1000) / side),
      y: Math.floor((Math.floor(id / side) * 1000) / side),
      ownership: new Map(),
      cannons: 0,
      balls: 0,
    }));
    for (let y = 0; y < 1000; y++)
      for (const [a, b, id] of this.rows[y]) {
        let x = a - y * 1000,
          end = b - y * 1000;
        while (x < end) {
          const sx = Math.min(side - 1, Math.floor((x * side) / 1000)),
            stop = Math.min(end, Math.ceil(((sx + 1) * 1000) / side)),
            s = cells[Math.floor((y * side) / 1000) * side + sx],
            player = this.islands.get(id)?.player ?? 0;
          s.ownership.set(player, (s.ownership.get(player) ?? 0) + stop - x);
          x = stop;
        }
      }
    for (const [key, items] of [
      ["cannons", this.world.cannons],
      ["balls", this.world.balls],
    ])
      for (const v of items)
        cells[
          Math.floor((Math.floor(v.cell / 1000) * side) / 1000) * side +
            Math.floor(((v.cell % 1000) * side) / 1000)
        ][key]++;
    return cells.map((s) => ({
      ...s,
      ownership: [...s.ownership]
        .sort((a, b) => a[0] - b[0])
        .map(([player, cells]) => ({ player, cells })),
      meaning:
        "Aggregated sector, not a gameplay cell; all minority owners included",
    }));
  }
  observe_game({ account = null, limit = 16, sectors = 4 } = {}) {
    integer(limit, 1, 128);
    const w = this.world,
      players = w.playability.players.map((p) => this.playerSummary(p.account));
    return envelope("observe_game", this, {
      world: {
        version: 6,
        rules_version: this.snapshot.configuration.rules_version ?? 6,
        width: 1000,
        height: 1000,
        logical_time: w.time,
        elapsed_ns: w.playability.elapsed_ns,
      },
      entry: {
        neutral_cells:
          1000000 - [...this.islands.values()].reduce((n, r) => n + r.cells, 0),
        first_join_impossible:
          this.snapshot.configuration.rules_version !== 7 &&
          1000000 -
            [...this.islands.values()].reduce((n, r) => n + r.cells, 0) <
            9,
        policy:
          this.snapshot.configuration.rules_version === 7
            ? "First cannon uses the legal 3x3 patch maximising squared distance to the nearest cannon on the torus; colours do not exclude it; lowest cell breaks ties. Not a reservation."
            : "First cannon requires a neutral 3x3 patch. At least nine neutral cells are necessary, not sufficient; sealed candidate ranking is not a reservation.",
      },
      counts: {
        players: w.playability.players.length,
        cannons: w.cannons.length,
        balls: w.balls.length,
        active_islands: [...this.islands.values()].filter((r) => r.balls.length)
          .length,
        dormant_islands: [...this.islands.values()].filter(
          (r) => !r.balls.length,
        ).length,
      },
      configuration: this.snapshot.configuration,
      operational: this.snapshot.operational ?? null,
      players: bounded(players, limit),
      islands: bounded(
        [...this.islands.values()].map((r) => this.island(r)),
        limit,
      ),
      overview: this.sectors(sectors),
      recent_events: bounded(
        this.history
          .flatMap((s) =>
            (s.events.events ?? [])
              .filter((e) => meaningful.has(e.kind))
              .map((e) => ({ head: s.reference.head, ...brief(e) })),
          )
          .filter((e) => !["lifecycle_time", "crossing"].includes(e.kind))
          .slice(-32),
        32,
      ),
      ownership_hotspots: this.hotspots(),
      requesting_player: account ? this.playerSummary(account) : null,
      local_budget_and_pending: this.local ?? {
        status: "not configured; no spending authority",
      },
    });
  }
  // Retain terminal measurements for exact logical-horizon comparisons.
  // This is public board state. No other player's decisions or budget enter it.
  competitionObservation(players) {
    const w=this.world;
    check(w.version===13, "COMPETITIVE_RULES_REQUIRED");
    const built=(this.snapshot.events.receipts??[]).filter(r=>
      r.kind==="reservoir_built" && r.status==="applied");
    const occupied=reservoirOccupancy(w);
    let tiles=0;
    if(Array.isArray(occupied)){
      for(const [lo,hi] of occupied)tiles+=hi-lo;
    } else {
      for(const _ of reservoirSites(occupied))tiles++;
    }
    return {
      elapsed_ns:w.playability.elapsed_ns,
      reservoir_tiles:tiles, built:built.length,
      players:players.map(({alias,account_identifier:account})=>{
        const own=this.playerSummary(account);
        return {alias,holdings:own.reservoirs.holdings,rank:own.reservoirs.rank,
          built:built.filter(r=>r.account===account).length,
          territory:own.cells,cannons:own.cannon_ids,balls:own.balls,
          dormant_cannons:w.playability.lifecycle.filter(l=>
            l.player===own.player_id && l.deadline_ns!==undefined).length,
          diverters:own.diverters.length};
      }),
    };
  }
  playerSummary(account) {
    const w = this.world,
      p = w.playability.players.find((p) => p.account === account),
      mine = w.cannons.filter((c) => c.account === account),
      islands = [...this.islands.values()].filter((r) => r.player === p?.id);
    return {
      account,
      player_id: p?.id ?? null,
      cannon_ids: mine.map((c) => c.id),
      balls: w.balls.filter((b) => b.owner === p?.id).length,
      cells: islands.reduce((n, r) => n + r.cells, 0),
      accrued_score: w.credits.find((c) => c.account === account)?.units ?? [
        0n,
        1n,
      ],
      next_cannon_e8s: this.rates ? this.marginal(this.snapshot.configuration.join_e8s,mine.length) : cannonPrice(mine.length),
      ...(this.rates && {
        reservoirs:this.standings.find(r=>r.account===account)??{holdings:0,rank:null},
        diverters:w.deflectors.filter(d=>d.owner===p?.id),
      }),
      islands: islands.map((r) => ({
        id: r.id,
        balls: r.balls.length,
        cells: r.cells,
        next_ball_e8s: this.nextBall(r),
      })),
    };
  }
  inspect_player({ account, limit = 32, since = null } = {}) {
    check(
      typeof account === "string" && /^[0-9a-f]{64}$/.test(account),
      "ACCOUNT_REQUIRED",
    );
    integer(limit, 1, 128);
    const p = this.playerSummary(account),
      old =
        since === null
          ? null
          : this.history.find(
              (s) => String(s.reference.head) === String(since),
            ),
      before = old?.world.credits.find((c) => c.account === account)?.units ?? [
        0n,
        1n,
      ];
    return envelope("inspect_player", this, {
      player: p,
      cannons: this.world.cannons
        .filter((c) => c.account === account)
        .map((c) => this.cannon(c)),
      islands: bounded(
        [...this.islands.values()]
          .filter((r) => r.player === p.player_id)
          .map((r) => this.island(r)),
        limit,
      ),
      recent_payments: bounded(
        this.receipts
          .filter((r) => r.receipt.account === account)
          .slice(-limit),
        limit,
      ),
      score_change: old ? fractionSub(p.accrued_score, before) : null,
      score_interval_complete: !!old,
      neighbouring_players: [
        ...new Set(
          [...this.islands.values()]
            .filter((r) => r.player === p.player_id)
            .flatMap((r) => [...r.neighbours.keys()]),
        ),
      ].filter((id) => id !== p.player_id && id !== 0),
    });
  }
  inspect_region({
    cell = null,
    x = cell === null ? 0 : cell % 1000,
    y = cell === null ? 0 : Math.floor(cell / 1000),
    width = 32,
    height = 32,
    limit = 256,
  } = {}) {
    integer(x, -1000000, 1000000);
    integer(y, -1000000, 1000000);
    integer(width, 1, 128);
    integer(height, 1, 128);
    integer(limit, 1, 1024);
    check(width * height <= 16384, "REGION_AREA_BOUND");
    const inside = (c) =>
        wrap((c % 1000) - x, 1000) < width &&
        wrap(Math.floor(c / 1000) - y, 1000) < height,
      runs = [];
    let boundaries = 0;
    for (let dy = 0; dy < height; dy++) {
      let dx = 0;
      while (dx < width) {
        const c = wrap(y + dy, 1000) * 1000 + wrap(x + dx, 1000),
          id = ownerAt(this.world, c),
          start = dx;
        while (
          dx < width &&
          ownerAt(
            this.world,
            wrap(y + dy, 1000) * 1000 + wrap(x + dx, 1000),
          ) === id
        )
          dx++;
        runs.push({
          y: wrap(y + dy, 1000),
          x: wrap(x + start, 1000),
          length: dx - start,
          island: id,
          player: this.islands.get(id)?.player ?? 0,
        });
        for (let xx = start; xx < dx; xx++) {
          const cell = wrap(y + dy, 1000) * 1000 + wrap(x + xx, 1000);
          if (
            neighbors(cell, 1000, 1000, true).some(
              (n) => ownerAt(this.world, n) !== id,
            )
          )
            boundaries++;
        }
      }
    }
    return envelope("inspect_region", this, {
      rectangle: {
        x: wrap(x, 1000),
        y: wrap(y, 1000),
        width,
        height,
        toroidal: true,
      },
      ownership_runs: bounded(runs, limit),
      cannons: this.world.cannons
        .filter((c) => inside(c.cell))
        .map((c) => this.cannon(c)),
      balls: this.world.balls
        .filter((b) => inside(b.cell))
        .map((b) => this.ball(b)),
      pending_strikes: bounded(
        this.world.pending.filter((p) => inside(p.from) || inside(p.to)),
        limit,
      ),
      boundary_cells: boundaries,
      nearby_island_ids: [...new Set(runs.map((r) => r.island))].filter(
        Boolean,
      ),
      incoming_threats: {
        kind: "derived candidate list, not an exact collision forecast",
        balls: this.world.balls
          .filter(
            (b) =>
              !inside(b.cell) &&
              Math.min(
                wrap((b.cell % 1000) - x, 1000),
                wrap(x - (b.cell % 1000), 1000),
              ) <=
                width + 64 &&
              Math.min(
                wrap(Math.floor(b.cell / 1000) - y, 1000),
                wrap(y - Math.floor(b.cell / 1000), 1000),
              ) <=
                height + 64,
          )
          .map((b) => ({ id: b.id, player: b.owner, cell: b.cell })),
        uncertainty:
          "Intervening reflections/captures require evaluate_actions",
      },
    });
  }
  inspect_island({ id, limit = 128 } = {}) {
    integer(id, 1, 4294967294);
    integer(limit, 1, 1024);
    const r = this.islands.get(id);
    check(r, "UNKNOWN_ISLAND");
    const cells = this.rows.flatMap((row) =>
        row.filter((v) => v[2] === id).map(([start, end]) => ({ start, end })),
      ),
      account = this.world.playability.players.find(
        (p) => p.id === r.player,
      )?.account;
    return envelope("inspect_island", this, {
      island: this.island(r),
      territory_runs: bounded(cells, limit),
      cannons: r.cannons.map((c) => this.cannon(c)),
      balls: r.balls.map((b) => this.ball(b)),
      new_cannon_sites: bounded(
        legalAdjacentSites(this.world, account,this.snapshot.configuration).filter((c) =>
          (!this.rates || !contextSites(this.world,this.snapshot.configuration).reason(account,c)) &&
          neighbors(c, 1000, 1000, true).some(
            (n) => ownerAt(this.world, n) === id,
          ),
        ),
        limit,
      ),
      legal_move_examples: r.cannons.map((c) => ({
        cannon: c.id,
        cells: [
          ...new Set(cells.slice(0, 8).flatMap((r) => [r.start, r.end - 1])),
        ].filter((cell) => legalMove(this.world, account, c.id, cell,this.snapshot.configuration)),
      })),
      potential_splits_and_merges: {
        split_candidates: r.narrow,
        merge_players: [...r.neighbours.keys()].filter((p) => p === r.player),
        verified: false,
        note: "Candidate geometry only; evaluate exact future inputs with the existing kernel",
      },
    });
  }
  hotspots() {
    const counts = new Map();
    for (const s of this.history)
      for (const e of s.events.events ?? [])
        if (["capture", "capture_annihilation"].includes(e.kind)) {
          const cell = e.cell ?? e.target ?? e.to;
          if (Number.isInteger(cell))
            counts.set(
              Math.floor(cell / 1000 / 125) * 8 +
                Math.floor((cell % 1000) / 125),
              (counts.get(
                Math.floor(cell / 1000 / 125) * 8 +
                  Math.floor((cell % 1000) / 125),
              ) ?? 0) + 1,
            );
        }
    return [...counts]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 16)
      .map(([sector, captures]) => ({
        sector,
        captures,
        sector_width: 125,
        complete: false,
        scope: "Only locally retained verified events",
      }));
  }
  changes_since({ head } = {}) {
    const at = this.history.findIndex(
        (s) => String(s.reference.head) === String(head),
      ),
      tail = at < 0 ? [] : this.history.slice(at + 1),
      start = at < 0 ? null : this.history[at],
      end = this.snapshot;
    return envelope("changes_since", this, {
      from: head,
      to: end.reference.head,
      complete: at >= 0 && !tail.some((s) => s.gaps?.length),
      missing:
        at < 0
          ? "Requested head is not in the bounded local history; no events invented"
          : null,
      events: bounded(
        tail.flatMap((s) =>
          (s.events.events ?? [])
            .filter((e) => meaningful.has(e.kind))
            .map((e) => ({ head: s.reference.head, ...brief(e) })),
        ),
        128,
      ),
      receipts: bounded(
        tail.flatMap((s) => s.events.receipts ?? []),
        64,
      ),
      entity_changes: start
        ? {
            balls_added: end.world.balls
              .filter((b) => !start.world.balls.some((a) => a.id === b.id))
              .map((b) => b.id),
            balls_lost: start.world.balls
              .filter((b) => !end.world.balls.some((a) => a.id === b.id))
              .map((b) => b.id),
            cannons_added: end.world.cannons
              .filter((c) => !start.world.cannons.some((a) => a.id === c.id))
              .map((c) => c.id),
            cannons_removed: start.world.cannons
              .filter((c) => !end.world.cannons.some((a) => a.id === c.id))
              .map((c) => c.id),
            island_labels_before: start.world.playability.territories,
            island_labels_after: end.world.playability.territories,
          }
        : null,
      funding_mode_changes: {
        certified: false,
        before: start?.operational?.run?.pace ?? null,
        after: end.operational?.run?.pace ?? null,
      },
    });
  }
}

/** Canonical lifecycle audit. Global IDs are meaningful only inside one forecast. */
export function ballOutcomes(before, after, audits, account) {
  const accounts = new Map(
    [...before.playability.players, ...after.playability.players].map((p) => [
      p.id,
      p.account,
    ]),
  );
  const known = new Map(),
    births = [],
    deaths = [],
    alive = new Set();
  let attributed = true;
  const digest = (value) => sha256(encodeCanonical(value));
  for (const b of before.balls) {
    known.set(b.id, {
      id: b.id,
      player: b.owner,
      account: accounts.get(b.owner),
      origin: "existing",
      counterfactual_key: "existing:" + b.id,
    });
    alive.add(b.id);
  }
  // A bare event array can count lifecycle events but cannot prove their payment origins.
  const segments =
    audits.length && audits[0].kind
      ? [{ events: audits, receipts: [], inputs: [], slot: 0 }]
      : audits;
  for (const segment of segments) {
    const accepted = (segment.receipts ?? []).filter(
      (r) => r.reason === "ACCEPTED",
    );
    let receiptIndex = 0,
      pending = [];
    for (const e of segment.events) {
      if (["ball_spawned", "cannon_spawned"].includes(e.kind)) {
        const b = e.ball;
        check(b && !known.has(b.id), "FORECAST_REUSED_BALL_ID");
        const row = {
          id: b.id,
          player: b.owner,
          account: accounts.get(b.owner),
          origin: "spawned",
          birth: { slot: segment.slot, sequence: e.sequence, time: e.time },
          cannon: typeof e.cannon === "object" ? e.cannon.id : e.cannon,
        };
        known.set(b.id, row);
        alive.add(b.id);
        births.push(row);
        pending.push({ row, ball: b });
      }
      if (["reservoir_built","deflector_built","deflector_reoriented","deflector_moved"].includes(e.kind)) {
        const receipt = accepted[receiptIndex++];
        check(receipt?.kind === e.kind && receipt.cell === e.cell &&
          receipt.structure?.id === e.structure?.id &&
          receipt.structure?.cell === e.structure?.cell &&
          receipt.structure?.orientation === e.structure?.orientation &&
          segment.inputs.some(i => i.position === receipt.position), "FORECAST_STRUCTURE_RECEIPT");
      }
      if (e.kind === "purchase_completed" || e.kind === "cannon_moved") {
        const receipt = accepted[receiptIndex++];
        const input = (segment.inputs ?? []).find(
          (i) => i.position === receipt?.position,
        );
        const matched =
          receipt &&
          receipt.kind === e.kind &&
          receipt.cannon === e.cannon &&
          input;
        if (!matched) attributed = false;
        if (e.kind === "purchase_completed") {
          check(
            pending.length === e.actual_quantity,
            "FORECAST_BIRTH_RECEIPT_COUNT",
          );
          for (const [ordinal, { row, ball }] of pending.entries()) {
            check(
              row.cannon === e.cannon && row.account === receipt?.account,
              "FORECAST_BIRTH_PAYMENT_OWNER",
            );
            if (matched) {
              const { id, ...birthState } = ball;
              row.payment = {
                position: receipt.position,
                account: receipt.account,
                amount_e8s: receipt.amount,
                item_price_e8s: receipt.per_item_prices?.[ordinal] ?? null,
                payload_hex: input.payload_hex,
                ordinal,
              };
              // Exact input, slot and birth facts; synthetic allocation positions/IDs are excluded.
              row.counterfactual_key =
                "spawn:" +
                digest({
                  slot: segment.slot,
                  payload_hex: input.payload_hex,
                  ordinal,
                  birthState,
                });
            } else attributed = false;
          }
          pending = [];
        }
      }
      if (
        [
          "capture_annihilation",
          "annihilation_cleanup",
          "annihilation",
        ].includes(e.kind)
      ) {
        for (const pair of e.pairs ?? []) {
          const ids = pair.balls ?? pair;
          check(ids.length === 2 && ids[0] !== ids[1], "FORECAST_DEATH_PAIR");
          const members = ids.map((id) => {
            check(alive.has(id), "FORECAST_UNKNOWN_OR_DUPLICATE_DEATH");
            return known.get(id);
          });
          const keys = members.map((b) => b.counterfactual_key ?? null);
          const comparable =
            keys.every(Boolean) &&
            pair.positions !== undefined &&
            e.time !== undefined;
          const deathKey = comparable
            ? digest({
                kind: e.kind,
                time: e.time,
                target: e.target ?? null,
                members: keys
                  .map((key, i) => ({ key, position: pair.positions[i] }))
                  .sort((a, b) => a.key.localeCompare(b.key)),
              })
            : null;
          for (const row of members) {
            row.death = {
              slot: segment.slot,
              sequence: e.sequence,
              time: e.time,
              pair_ids: ids,
              positions: pair.positions ?? null,
            };
            row.counterfactual_death_key = deathKey;
            alive.delete(row.id);
            deaths.push(row);
          }
          if (!comparable) attributed = false;
        }
      }
    }
    check(
      !pending.length && receiptIndex === accepted.length,
      "FORECAST_AUDIT_RECEIPTS",
    );
  }
  check(
    [...known.values()].every((b) => typeof b.account === "string"),
    "FORECAST_PLAYER_BINDING",
  );
  check(
    after.balls.length === alive.size &&
      after.balls.every(
        (b) => alive.has(b.id) && known.get(b.id)?.player === b.owner,
      ),
    "FORECAST_LIFECYCLE_RECONCILIATION",
  );
  const own = deaths.filter((b) => b.account === account),
    opposing = deaths.filter((b) => b.account !== account);
  return {
    lifecycle_complete: true,
    casualty_attribution_complete: attributed,
    own_balls_spawned: births.filter((b) => b.account === account).length,
    opponent_balls_spawned: births.filter((b) => b.account !== account).length,
    own_balls_lost: own.length,
    own_existing_balls_lost: own.filter((b) => b.origin === "existing").length,
    own_spawned_balls_lost: own.filter((b) => b.origin === "spawned").length,
    opponent_balls_lost: opposing.length,
    ball_births: births,
    own_ball_losses: own,
    opposing_ball_losses: opposing,
  };
}

/** Resolve a defended location in THIS snapshot; island labels are not persistent. */
export function defendedIslandSupport(world, account, cell) {
  const player = world.playability.players.find(
    (p) => p.account === account,
  )?.id;
  const label = ownerAt(world, cell);
  const owned =
    player !== undefined &&
    world.playability.territories.some(
      (t) => t.id === label && t.player === player,
    );
  const balls = owned
    ? world.balls.filter(
        (b) => b.owner === player && ownerAt(world, b.cell) === label,
      )
    : [];
  return {
    cell,
    snapshot_island: owned ? label : null,
    supporting_ball_ids: balls.map((b) => b.id),
    active: balls.length > 0,
    player_ball_count: world.balls.filter((b) => b.owner === player).length,
  };
}
