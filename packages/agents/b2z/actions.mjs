/** Typed planning only. Same legality/price helper and memo codec as the browser. */
import {
  quoteV6,
  legalMove,
  legalAdjacentSites,
} from "../../../apps/b2z-observer/action-quote-v6.mjs";
import { encodeV6Memo } from "../../protocol/memo-v6.mjs";
import { parseTextMemo } from "../../protocol/memo.mjs";
import { canonicalAccount } from "../../../apps/b2z-observer/identity.mjs";
import { territoryBallCount } from "../../kernels/b2z/world.mjs";
import { check, integer, freeze, money } from "./common.mjs";
import { contextSites } from "../../../apps/b2z-observer/context-sites.mjs";
import { wrapSite } from "../../protocol/structure-sites.mjs";
import { reservoirOccupancy } from "../../protocol/reservoir.mjs";
import { SCREEN_ORIENTATIONS, screenDirection } from "../../protocol/context-structures.mjs";
import { deflectorDegrees } from "../../../apps/b2z-observer/deflector-policy.mjs";

const structures = Object.freeze({
  BuildReservoir: "reservoir",
  BuildDiverter: "deflect",
  MoveDiverter: "deflector_move",
  ReorientDiverter: "deflector_reorient",
});
export const structureAction = type => Object.hasOwn(structures, type);
export function typedAction(action) {
  check(
    action && typeof action === "object" && Object.keys(action).length === 1,
    "TYPED_ACTION_REQUIRED",
  );
  const type = Object.keys(action)[0],
    v = action[type];
  check(v && typeof v === "object" && !Array.isArray(v), "ACTION_FIELDS");
  const fields = {
    Wait: [],
    Fire: ["cannon", "angle", "quantity"],
    New: ["angle", "quantity", "cell"],
    Move: ["cannon", "cell"],
    BuildReservoir: ["cell"],
    BuildDiverter: ["cell", "direction"],
    MoveDiverter: ["id", "cell"],
    ReorientDiverter: ["id", "direction"],
  }[type];
  check(
    Array.isArray(fields) && Object.keys(v).every((k) => fields.includes(k)),
    "ACTION_FIELDS",
  );
  if (type === "Wait") return { Wait: {} };
  if (fields.includes("id")) integer(v.id, 1, 4294967294);
  if (fields.includes("direction"))
    check(typeof v.direction === "string" && Object.hasOwn(SCREEN_ORIENTATIONS, v.direction), "DIRECTION");
  if (fields.includes("cannon")) integer(v.cannon, 1, 4294967294);
  if (fields.includes("angle")) {
    integer(v.angle, 0, 65535, "HEADING_BOUNDS");
    integer(v.quantity, 1, 64, "QUANTITY_BOUNDS");
  }
  if (fields.includes("cell") && (type !== "New" || v.cell != null))
    integer(v.cell, 0, 999999, "CELL_BOUNDS");
  return freeze({
    [type]: { ...v, ...(type === "New" ? { cell: v.cell ?? null } : {}) },
  });
}
export function memoCommand(action) {
  const a = typedAction(action),
    type = Object.keys(a)[0],
    v = a[type];
  check(type !== "Wait", "WAIT_IS_NOT_A_PAYMENT");
  if (structureAction(type)) {
    const {direction, ...fields} = v;
    return {kind: structures[type], ...fields,
      ...(direction ? {orientation: SCREEN_ORIENTATIONS[direction]} : {})};
  }
  return {
    kind: { Fire: "fire", New: "new", Move: "move_cannon" }[type],
    ...v,
  };
}
export function exactDegrees(angle) {
  for (const n of [
    Math.floor((angle * 36000) / 65536) - 1,
    Math.floor((angle * 36000) / 65536),
    Math.floor((angle * 36000) / 65536) + 1,
  ])
    if (n >= 0 && n < 36000) {
      const t = `${Math.floor(n / 100)}.${String(n % 100).padStart(2, "0")}`;
      if (parseTextMemo(new TextEncoder().encode("ANGLE " + t)).value === angle)
        return t;
    }
  return null;
}
export function quoteAction(snapshot, account, action) {
  canonicalAccount(account);
  action = typedAction(action);
  const type = Object.keys(action)[0],
    v = action[type];
  if (type === "Wait")
    return {
      action,
      amount_e8s: 0n,
      memo_hex: null,
      maximum_fill: 0,
      non_reservation: true,
    };
  const structure = structureAction(type);
  const kind = structure ? structures[type] : { Fire: "fire", New: "new", Move: "move" }[type],
    q = quoteV6(snapshot.world, snapshot.configuration, account, {
      kind,
      ...v,
      deflector: v.id,
      angle: v.direction ? deflectorDegrees(SCREEN_ORIENTATIONS[v.direction]) : "0",
    }),
    memo = structure ? q.memo_bytes : encodeV6Memo(memoCommand(action)),
    degrees = structure || type === "Move" ? null : exactDegrees(v.angle),
    text = structure ? q.memo :
      type === "Move"
        ? `MOVE ${v.cannon} ${v.cell}`
        : degrees === null
          ? null
          : type === "Fire"
            ? `FIRE ${v.cannon} ${degrees} ${v.quantity}`
            : `NEW ${degrees} ${v.quantity}${v.cell === null ? "" : " " + v.cell}`;
  return {
    action,
    amount_e8s: q.amount,
    per_item_e8s: q.per_item,
    maximum_fill: q.maximum_fill,
    requested_quantity: v.quantity ?? 1,
    island_pool: q.pool,
    ...(structure ? {memo_format:"icrc1-text"} : {}),
    memo_hex: Buffer.from(memo).toString("hex"),
    text_memo: text,
    non_reservation: true,
    notice:
      "Wallet fee is extra. Legality/prices are rechecked at processing. Partial fills, rejected payments and surplus remain retained.",
  };
}
// When the nearby sites are full, rotate over a bounded slice of owned
// territory. Skip whole row runs before the slice, even on a million-cell map.
function reservoirSite(board, sites, account, local, offset) {
  const legal = cell => !sites.reason(account, cell, {reservoir: true});
  const nearby = local.find(legal);
  if (nearby !== undefined) return nearby;

  const owner = sites.owner(account);
  const active = new Set();
  let cells = 0;
  for (const island of board.islands.values()) {
    if (island.player !== owner || !island.balls.some(ball => ball.owner === owner)) continue;
    active.add(island.id);
    cells += island.cells;
  }
  if (!cells) return;
  // At most as many further checks as the eight rings around the Cannon.
  const limit = local.length;
  let skip = (offset % Math.ceil(cells / limit)) * limit;
  let remaining = limit;
  for (const row of board.rows) {
    for (const [start, end, id] of row) {
      if (!active.has(id)) continue;
      if (skip >= end - start) {
        skip -= end - start;
        continue;
      }
      for (let cell = start + skip; cell < end; cell++) {
        if (legal(cell)) return cell;
        if (--remaining === 0) return;
      }
      skip = 0;
    }
  }
}

// A straight approach is a reason to compare a guard with Wait, not a
// prediction of an attack. Keep the existing neighbourhood and one slot.
function guardSite(world, sites, account, local) {
  if (!reservoirOccupancy(world).length) return;
  const rivals = new Set(world.cannons.filter(c => c.account !== account).map(c => c.cell));
  if (!rivals.size) return;
  const {width, height} = world;
  for (const cell of local) {
    if (sites.occupant(cell) !== "Reservoir" || !sites.owns(account, cell)) continue;
    const x = cell % width, y = Math.floor(cell / width);
    for (const [dx, dy] of [[1,0], [-1,0], [0,1], [0,-1]]) {
      const guard = wrapSite(x + dx, y + dy, width, height);
      if (sites.hasStructure(guard)) continue;
      for (let distance = 2; distance <= 16; distance++) {
        const at = wrapSite(x + dx * distance, y + dy * distance, width, height);
        if (rivals.has(at) && !sites.reason(account, guard, {deflector: true})) return guard;
        if (sites.occupant(at) === "Diverter") break;
      }
    }
  }
}

export function candidates(
  board,
  account,
  {
    max = 8,
    budgetE8s = 0n,
    feeE8s = 10000n,
    quantityMax = 2,
    cannonId = null,
    headingOffset = 0,
  } = {},
) {
  integer(headingOffset, 0, 65535);
  if (cannonId !== null) integer(cannonId, 1, 4294967294);
  integer(max, 1, 16);
  integer(quantityMax, 1, 64);
  const s = board.snapshot,
    w = s.world,
    out = [
      {
        id: "wait",
        action: { Wait: {} },
        quote: { amount_e8s: 0n },
        rationale: "No new expenditure; existing trajectories continue.",
      },
    ],
    mine = w.cannons.filter((c) => c.account === account);
  check(cannonId === null || mine.some((c) => c.id === cannonId), "NOT_OWNER");
  const add = (id, action, rationale) => {
    if (out.length >= max) return;
    try {
      const quote = quoteAction(s, account, action);
      if (quote.amount_e8s + feeE8s <= budgetE8s)
        out.push({ id, action, quote, rationale });
    } catch (e) {
      if (
        !/CAPACITY|ILLEGAL|SITE|SPAWN|NOT_OWNER|PLACEMENT|QUANTITY/.test(
          e.message,
        )
      )
        throw e;
    }
  };
  if (!mine.length) {
    for (const angle of [0, 16384, 32768, 49152])
      for (const quantity of [...new Set([1, Math.min(2, quantityMax)])])
        add(
          "new-" + angle + "-" + quantity,
          { New: { angle, quantity, cell: null } },
          "First spawn follows the authenticated entry policy at processing time; location is not reserved.",
        );
  } else {
    const c = cannonId === null ? mine[0] : mine.find((c) => c.id === cannonId);
    check(c, "NOT_OWNER");
    const r = board.islands.get(
      w.ownership
        ? board.rows[Math.floor(c.cell / 1000)].find(
            ([a, b]) => a <= c.cell && c.cell < b,
          )[2]
        : c.id,
    );
    // Sample a bounded rotating neighbourhood. Rules20 spacing makes the
    // historical adjacent-only shortlist unusable for additional Cannons.
    const sites = w.version>=12 ? contextSites(w,s.configuration) : null;
    const local = [];
    if (sites) {
      const x=c.cell%w.width,y=Math.floor(c.cell/w.width);
      for(let radius=1;radius<=8;radius++){
        const ring=[];
        for(let dy=-radius;dy<=radius;dy++) for(let dx=-radius;dx<=radius;dx++)
          if(Math.max(Math.abs(dx),Math.abs(dy))===radius)
            ring.push(wrapSite(x+dx,y+dy,w.width,w.height));
        const at=headingOffset%ring.length;
        local.push(...ring.slice(at),...ring.slice(0,at));
      }
    }
    const site = sites ? local.find(cell=>!sites.reason(account,cell)) : legalAdjacentSites(w,account)[0];
    if (sites && w.version===13) {
      const reservoir=reservoirSite(board,sites,account,local,headingOffset);
      if(reservoir!==undefined)
        add("reservoir-"+reservoir,{BuildReservoir:{cell:reservoir}},"Increase current Reservoir holding on an active owned site.");
      const directions=["N","E","S","W"];
      const guard = guardSite(w, sites, account, local);
      const placement = guard ?? site;
      if (placement !== undefined)
        add("diverter-" + placement, {BuildDiverter:{cell:placement,direction:directions[headingOffset%4]}},
          guard === undefined ? "Place a Diverter clear of existing structures." :
            "Guard an owned Reservoir along a nearby rival Cannon’s row or column.");
      const owned=w.deflectors.filter(d=>d.owner===sites.owner(account)&&sites.active(d.cell));
      if(owned.length){
        const d=owned[headingOffset%owned.length];
        const direction=directions[(directions.indexOf(screenDirection(d.orientation))+1+headingOffset%3)%4];
        add("reorient-"+d.id+"-"+direction,{ReorientDiverter:{id:d.id,direction}},"Change the canonical reflection direction.");
        const destination=local.find(cell=>cell!==d.cell&&!sites.reason(account,cell,{moving:{kind:"deflector",id:d.id},deflector:true}));
        if(destination!==undefined)
          add("move-diverter-"+d.id+"-"+destination,{MoveDiverter:{id:d.id,cell:destination}},"Reposition an active Diverter.");
      }
    }
    const moveCells = [
      ...new Set(
        r.narrow.concat(local,
          board.rows
            .flatMap((row) =>
              row
                .filter((x) => x[2] === r.id)
                .slice(0, 1)
                .map((x) => x[0]),
            )
            .slice(0, 4),
        ),
      ),
    ];
    for (const cell of (r.frontier_edges ? moveCells : [])
      .filter((cell) => cell !== c.cell && legalMove(w, account, c.id, cell,s.configuration))
      .slice(0, 2))
      add(
        `move-${c.id}-${cell}`,
        { Move: { cannon: c.id, cell } },
        "Legal owned cell near sampled frontier/connection; final admission may reject a stale destination.",
      );
    if (site !== undefined)
      add(
        "new-adjacent-" + site,
        { New: { angle: 0, quantity: 1, cell: site } },
        "Additional active anchor; account-wide scaling and capacity apply.",
      );
    const headings = [
        ...new Set([
          c.heading ?? 0,
          0,
          8192,
          16384,
          24576,
          32768,
          40960,
          49152,
          57344,
        ]),
      ],
      offset = headingOffset % headings.length;
    for (const angle of headings
      .slice(offset)
      .concat(headings.slice(0, offset)))
      for (const quantity of [1, Math.min(2, quantityMax)].filter(
        (n, i, a) => a.indexOf(n) === i,
      ))
        add(
          `fire-${c.id}-${angle}-${quantity}`,
          { Fire: { cannon: c.id, angle, quantity } },
          "Bounded coarse headings; shared-island sequential pricing.",
        );
  }
  return out;
}

/** Public geometry plus local consent list; not on-chain authority or future safety. */
export function interactionIssue(w, accounts, action) {
  if (action.Wait || (action.New && action.New.cell == null)) return null;
  const v = Object.values(action)[0], points = [];
  if (v.cell != null) points.push(v.cell);
  if (v.cannon || v.id) {
    const source = v.cannon ? w.cannons.find(c=>c.id === v.cannon) :
      w.deflectors.find(d=>d.id === v.id);
    if (!source) return v.cannon ? "CANNON_DISAPPEARED" : "DIVERTER_DISAPPEARED";
    points.push(source.cell);
  }
  const approved = new Set(accounts),
    near = (cell) =>
      points.some((p) => {
        const dx = Math.abs((p % 1000) - (cell % 1000)),
          dy = Math.abs(Math.floor(p / 1000) - Math.floor(cell / 1000));
        return Math.min(dx, 1000 - dx) <= 128 && Math.min(dy, 1000 - dy) <= 128;
      });
  return w.cannons.some((c) => !approved.has(c.account) && near(c.cell)) ||
    [...w.balls, ...(w.deflectors ?? [])].some(
      (b) =>
        !approved.has(
          w.playability.players.find((p) => p.id === b.owner)?.account,
        ) && near(b.cell),
    )
    ? "UNKNOWN_PLAYER_INTERACTION_STOP"
    : null;
}
/** Quotes, population caps and affordability share the same authenticated revision. */
export function actionOptions(
  board,
  account,
  {
    budgetE8s = 0n,
    feeE8s = 10000n,
    max = 12,
    cannonId = null,
    headingOffset = 0,
    limits = {},
  } = {},
) {
  canonicalAccount(account);
  integer(max, 1, 16);
  if (cannonId !== null) integer(cannonId, 1, 4294967294);
  check(
    typeof budgetE8s === "bigint" &&
      budgetE8s >= 0n &&
      typeof feeE8s === "bigint" &&
      feeE8s >= 0n,
    "MONEY_BOUNDS",
  );
  const w = board.world,
    pid = w.playability.players.find((p) => p.account === account)?.id,
    mine = w.cannons.filter((c) => c.account === account),
    balls = w.balls.filter((b) => b.owner === pid).length,
    quantityMax = limits.max_quantity ?? 2;
  integer(quantityMax, 1, 64);
  const offered = candidates(board, account, {
      max: 16,
      budgetE8s: 18446744073709551615n,
      feeE8s,
      quantityMax,
      cannonId,
      headingOffset,
    }),
    available = [],
    unavailable = [];
  for (const c of offered) {
    const kind = Object.keys(c.action)[0],
      quantity = c.action[kind].quantity ?? 0,
      full = c.quote.amount_e8s + (kind === "Wait" ? 0n : feeE8s);
    let reason = null;
    if (kind !== "Wait") {
      if (limits.allowed_actions && !limits.allowed_actions.includes(kind))
        reason = "ACTION_NOT_ALLOWED";
      else if (
        kind === "New" &&
        mine.length + 1 > (limits.max_cannons_per_player ?? 128)
      )
        reason = "PLAYER_CANNON_LIMIT";
      else if (balls + quantity > (limits.max_balls_per_player ?? 64))
        reason = "PLAYER_BALL_LIMIT";
      else if (
        limits.per_action_max_e8s !== undefined &&
        full > money(limits.per_action_max_e8s)
      )
        reason = "ACTION_BUDGET";
      else if (full > budgetE8s) reason = "AVAILABLE_BUDGET";
      else if (limits.approved_accounts)
        reason = interactionIssue(w, limits.approved_accounts, c.action);
    }
    const row = { ...c, full_cost_e8s: full };
    if (reason) unavailable.push({ ...row, reason });
    else available.push(row);
  }
  const diverse = [];
  for (const kind of ["Wait", "BuildReservoir", "Fire", "Move", "New", "BuildDiverter", "ReorientDiverter", "MoveDiverter"]) {
    const c = available.find((c) => c.action[kind]);
    if (c && diverse.length < max) diverse.push(c);
  }
  for (const c of available)
    if (diverse.length < max && !diverse.includes(c)) diverse.push(c);
  return {
    candidates: diverse,
    unavailable,
    local_constraints: { budget_e8s: budgetE8s, fee_e8s: feeE8s, ...limits },
    selection: {
      owned_cannon_ids: mine.map((c) => c.id),
      selected_cannon: cannonId ?? mine[0]?.id ?? null,
      heading_offset: headingOffset,
      note: "Bounded shortlist, not an exhaustive action set. Supply cannon_id to inspect another owned cannon.",
    },
    affordability:
      "Full transfer plus fee; local limits are not certified game configuration. Quotes are not reservations.",
  };
}

/** Campaign-only prediction guard. Natural wait losses are not attributed to a purchase. */
export function consentEvaluation(
  evaluation,
  accounts,
  { snapshot = null, campaignApproved = false } = {},
) {
  // Trusted orchestrator only: observation is not spending authority. Default remains strict.
  const sameHead =
    snapshot &&
    evaluation.provenance?.root === snapshot.reference.root &&
    evaluation.provenance?.head === snapshot.reference.head &&
    typeof snapshot.reference.root === "string";
  const controlled = Boolean(
    campaignApproved === true &&
      sameHead &&
      snapshot.trust === "certificate-verifier" &&
      snapshot.world.playability.players.every((p) =>
        accounts.includes(p.account),
      ) &&
      snapshot.world.cannons.every((c) => accounts.includes(c.account)) &&
      snapshot.world.balls.every((b) =>
        accounts.includes(
          snapshot.world.playability.players.find((p) => p.id === b.owner)
            ?.account,
        ),
      ),
  );
  const approved = new Set(accounts),
    wait = evaluation.candidates.find((c) => c.action.Wait),
    blocked = [];
  const allowed = evaluation.candidates.filter((c) => {
    if (c === wait) return true;
    const rows = evaluation.forecasts.filter((r) => r.candidate === c.id),
      baseline = evaluation.forecasts.filter((r) => r.candidate === wait.id);
    if (
      rows.length !== 3 ||
      !rows.some((r) => r.action_admitted_within_horizon) ||
      baseline.length !== 3 ||
      [...rows, ...baseline].some(
        (r) =>
          r.status !== "complete" ||
          r.lifecycle_complete !== true ||
          r.casualty_attribution_complete !== true ||
          !Array.isArray(r.opposing_ball_losses),
      )
    ) {
      blocked.push({ candidate: c.id, reason: "INCOMPLETE_CONSENT_FORECAST" });
      return false;
    }
    for (const row of rows) {
      const same = baseline.find((r) => r.scenario === row.scenario);
      if (
        !same ||
        (!row.action_admitted_within_horizon && !controlled) ||
        row.elapsed_window_ns !== same.elapsed_window_ns ||
        row.logical_ticks_completed !== same.logical_ticks_completed
      ) {
        blocked.push({
          candidate: c.id,
          reason: "INCOMPLETE_CONSENT_FORECAST",
        });
        return false;
      }
      if (same.reservoirs_after || row.reservoirs_after) {
        const remaining = new Map((row.rival_reservoirs_after??[]).map(r=>[r.account,r.holdings]));
        if (!Array.isArray(same.rival_reservoirs_after) || !Array.isArray(row.rival_reservoirs_after) ||
          same.rival_reservoirs_after.some(r=>!approved.has(r.account) &&
            (remaining.get(r.account)??0)<r.holdings)) {
          blocked.push({candidate:c.id,reason:"PREDICTED_OUTSIDE_RESERVOIR_LOSS"});
          return false;
        }
      }
      const identity = (b) =>
          b.counterfactual_key && b.counterfactual_death_key
            ? b.counterfactual_key + ":" + b.counterfactual_death_key
            : null,
        natural = new Set(same.opposing_ball_losses.map(identity)),
        outside = row.opposing_ball_losses.filter(
          (b) =>
            !approved.has(b.account) &&
            (!identity(b) || !natural.has(identity(b))),
        );
      if (outside.length) {
        blocked.push({
          candidate: c.id,
          reason: "PREDICTED_OUTSIDE_PLAYER_LOSS",
          balls: outside,
        });
        return false;
      }
    }
    return true;
  });
  return {
    ...evaluation,
    candidates: allowed,
    consent_screen: {
      blocked,
      controlled_population_conditional: controlled,
      unassessed_delays: controlled
        ? "Late admissions are not ranked or proven safe. Only the fully controlled current population permits this conditional shortlist; recheck before dispatch and stop on outside-player entry."
        : null,
      note: "Derived bounded forecast compared with Wait, not a proof of future trajectory safety. Public entity proximity is checked separately.",
    },
  };
}

/** A bounded public-response assumption, never a claim about opponent intent/funds. */
export function opponentResponse(w, account) {
  const mine = w.cannons.filter((c) => c.account === account),
    axis = (a, b, size) => {
      const d = Math.abs(a - b);
      return Math.min(d, size - d);
    },
    distance = (c) =>
      mine.length
        ? Math.min(
            ...mine.map(
              (a) =>
                axis(a.cell % w.width, c.cell % w.width, w.width) ** 2 +
                axis(
                  Math.floor(a.cell / w.width),
                  Math.floor(c.cell / w.width),
                  w.height,
                ) **
                  2,
            ),
          )
        : 0;
  return (
    w.cannons
      .filter((c) => c.account !== account && territoryBallCount(w, c.id) > 0)
      .map((c) => ({ ...c, distance_squared: distance(c) }))
      .sort(
        (a, b) => a.distance_squared - b.distance_squared || a.id - b.id,
      )[0] ?? null
  );
}
