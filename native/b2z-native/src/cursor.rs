use crate::economics_generated::{
    BALL_BASE_E8S, JOIN_E8S, LEGACY_BALL_BASE_E8S, LEGACY_JOIN_E8S, LEGACY_MOVE_E8S, MOVE_E8S,
};
use crate::geometry::{classify, next_crossing, reflect, Crossing, Intent};
use crate::spawn::SpawnJob;
use crate::topology::{self, TopologyJob};
use crate::world::{position, Ball, Cannon, Credit, Strike, World, Q};
use b2z_protocol::Command;
use dtr_wire::{decode, encode, hash, hex, unhex, Int, Rat, Result};
use num_bigint::BigInt;
use num_traits::{One, ToPrimitive};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::collections::BTreeSet;

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Input {
    pub position: Int,
    pub payload_hex: String,
}
#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub(crate) struct PaymentSaved {
    pub account: String,
    pub amount: Int,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub tariff: Option<crate::economy17::PaymentTariff>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub tariff20: Option<crate::economy20::PaymentTariff20>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub authorization_transfer: Option<Value>,
}
pub(crate) struct Payment {
    pub saved: PaymentSaved,
    pub memo: Vec<u8>,
    pub cry: Option<String>,
}
pub struct Output {
    pub state: Vec<u8>,
    pub events: Vec<u8>,
    pub scores: Vec<u8>,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(deny_unknown_fields, rename_all = "camelCase")]
pub struct Cursor {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub(crate) v6: Option<crate::cursor_v6::State>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub join_e8s: Option<Int>,
    pub world: World,
    pub inputs: Vec<Input>,
    pub input_index: usize,
    pub moved: Vec<u32>,
    pub start: Rat,
    pub end: Rat,
    pub seed_base: String,
    // Disposable experiment: compact cursor, unchanged Schema10 publication.
    #[cfg(feature = "legacy-reservoir-publication-probe")]
    #[serde(default, skip_serializing_if = "Option::is_none")]
    legacy_reservoir_publication: Option<bool>,
    pub initial_credits: Vec<Credit>,
    pub phase: String,
    pub events: Vec<Value>,
    pub receipts: Vec<Value>,
    pub scan: usize,
    pub candidates: Vec<Crossing>,
    pub intents: Vec<Intent>,
    pub next_time: Rat,
    pub areas: Vec<(u32, usize)>,
    pub area_dirty: bool,
    pub cache_areas: bool,
    pub fast_topology: bool,
    pub resolving: usize,
    pub claimed: Vec<usize>,
    pub job: Option<TopologyJob>,
    pub job_meta: Option<Value>,
    pub after_topology: String,
    pub spawn_job: Option<SpawnJob>,
    spawn_payment: Option<PaymentSaved>,
    pub spawn_angle: u16,
    pub spawn_searches: usize,
}
#[derive(Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
struct Snapshot {
    version: u32,
    cursor: Cursor,
}
fn rejection(s: &str) -> Value {
    json!({"reason":s})
}
fn merge(mut a: Value, b: Value) -> Value {
    if let (Some(a), Some(b)) = (a.as_object_mut(), b.as_object()) {
        for (k, v) in b {
            a.insert(k.clone(), v.clone());
        }
    }
    a
}
pub(crate) fn read_payment(s: &str) -> Result<Payment> {
    read_payment_with_annotations(s, false)
}
pub(crate) fn semantic_payment(s: &str) -> Result<String> {
    let mut b = unhex(s)?;
    if b.starts_with(b"BTZPAY03") {
        read_payment_with_annotations(s, true)?;
        b.truncate(56);
        b[..8].copy_from_slice(b"BTZPAY02");
    }
    Ok(hex(&b))
}
pub(crate) fn read_payment_with_annotations(s: &str, allow: bool) -> Result<Payment> {
    let b = unhex(s)?;
    let annotated = allow && b.starts_with(b"BTZPAY03");
    if !(b.len() == 56 && b.starts_with(b"BTZPAY02")
        || annotated && (57..=88).contains(&b.len()) && usize::from(b[56]) == b.len() - 57)
    {
        return Err("unreadable normalized payment".into());
    }
    let cry = if annotated && b.len() > 57 {
        let t = std::str::from_utf8(&b[57..]).map_err(|_| "annotation UTF8")?;
        b2z_protocol::war_cry::validate(t).map_err(|_| "annotation text")?;
        if !matches!(
            b2z_protocol::v6::decode(&b[48..56]),
            Ok(b2z_protocol::v6::Command::Fire { .. } | b2z_protocol::v6::Command::New { .. })
        ) {
            return Err("annotation launch command".into());
        }
        Some(t.to_owned())
    } else {
        None
    };
    let amount = u64::from_be_bytes(b[40..48].try_into().map_err(|_| "payment amount")?);
    Ok(Payment {
        saved: PaymentSaved {
            account: hex(&b[8..40]),
            amount: Int(BigInt::from(amount)),
            tariff: None,
            tariff20: None,
            authorization_transfer: None,
        },
        memo: b[48..56].to_vec(),
        cry,
    })
}
pub(crate) fn read_payment_deflectors(s: &str) -> Result<Payment> {
    let b = unhex(s)?;
    if !(57..=88).contains(&b.len())
        || !b.starts_with(b"BTZPAY04")
        || usize::from(b[56]) != b.len() - 57
    {
        return Err("adapter7 payment envelope".into());
    }
    let mut legacy = b.clone();
    legacy[7] = b'3';
    if b[48] == 0xb7 {
        if b.len() != 57 || b[56] != 0 {
            return Err("deflector annotation".into());
        }
        legacy[48..56].copy_from_slice(&b2z_protocol::encode(b2z_protocol::Command::Angle(0)));
    }
    let mut p = read_payment_with_annotations(&hex(&legacy), true)?;
    p.memo = b[48..56].to_vec();
    Ok(p)
}
pub(crate) fn read_payment_context(s: &str) -> Result<Payment> {
    let bytes = unhex(s)?;
    if !(57..=88).contains(&bytes.len())
        || !bytes.starts_with(b2z_protocol::context_structures::NORMALIZED_PAYMENT)
    {
        return Err("adapter8 payment envelope".into());
    }
    let mut previous = bytes.clone();
    previous[7] = b'4';
    if matches!(bytes[48], 0xb8 | 0xb9) {
        if bytes.len() != 57 || bytes[56] != 0 {
            return Err("Deflector operation annotation".into());
        }
        previous[48..56].copy_from_slice(&b2z_protocol::encode(b2z_protocol::Command::Angle(0)));
    }
    let mut payment = read_payment_deflectors(&hex(&previous))?;
    payment.memo = bytes[48..56].to_vec();
    Ok(payment)
}
fn semantic_context_payment(s: &str) -> Result<String> {
    read_payment_context(s)?;
    let mut bytes = unhex(s)?;
    bytes.truncate(56);
    bytes[7] = b'2';
    Ok(hex(&bytes))
}
pub(crate) fn read_payment_shout(s: &str) -> Result<Payment> {
    let mut bytes = unhex(s)?;
    let shout = b2z_protocol::shout::annotation(&bytes).map_err(|_| "adapter9 payment envelope")?;
    let cry = (!shout.is_empty()).then(|| shout.to_owned());
    bytes.truncate(57);
    bytes[7] = b'5';
    bytes[56] = 0;
    let mut payment = read_payment_context(&hex(&bytes))?;
    payment.cry = cry;
    Ok(payment)
}
fn semantic_deflector_payment(s: &str) -> Result<String> {
    read_payment_deflectors(s)?;
    let mut b = unhex(s)?;
    b.truncate(56);
    b[7] = b'2';
    Ok(hex(&b))
}
fn semantic_deflector_world(mut w: World, bytes: &[u8]) -> Result<Vec<u8>> {
    if w.version >= 9 {
        // Rules19 joins use the exact Rules18 spawn preimage. Compact state
        // remains authoritative everywhere outside this entropy projection.
        if w.version >= 11 {
            w.reservoirs = Some(crate::reservoirs::legacy_bitmap(&w));
            w.reservoir_ranges = None;
        }
        // The schedule and receipt time are evidence. Neither supplies spawn entropy.
        let mut semantic = serde_json::to_value(&w).map_err(|e| e.to_string())?;
        let fields = semantic.as_object_mut().ok_or("semantic world")?;
        fields.remove("economy");
        if w.version >= 12 {
            fields.remove("economy_formula_start_ns");
            fields.remove("passage_exceptions");
        }
        if w.version >= 10 {
            fields.remove("authorization");
            fields.insert("version".into(), json!(9));
        }
        return encode(&semantic);
    }
    if w.reservoirs.as_ref().is_some_and(|r| !r.is_empty())
        || w.deflectors.as_ref().is_some_and(|d| !d.is_empty())
        || w.balls.iter().any(|b| {
            b.den.as_ref().is_none_or(|d| d.0 != BigInt::from(1)) || b.deflector_rearm.is_some()
        })
    {
        return Ok(bytes.to_vec());
    }
    w.version = 6;
    w.deflectors = None;
    w.next_deflector_id = None;
    w.reservoirs = None;
    for b in &mut w.balls {
        b.den = None;
    }
    w.encode()
}

fn context_int(v: &Value, key: &str) -> Result<i64> {
    let n: Int = serde_json::from_value(v.get(key).ok_or("context key")?.clone())
        .map_err(|e| e.to_string())?;
    n.0.to_i64()
        .filter(|n| *n >= 0)
        .ok_or_else(|| "context integer".into())
}
pub fn identity() -> Result<Value> {
    identity_for_profile(true)
}
fn identity_for_profile(current: bool) -> Result<Value> {
    let (join_e8s, ball_base, move_price) = if current {
        (JOIN_E8S, BALL_BASE_E8S, MOVE_E8S)
    } else {
        (LEGACY_JOIN_E8S, LEGACY_BALL_BASE_E8S, LEGACY_MOVE_E8S)
    };
    let config = json!({"version":3,"max_cells":1024,"max_width":32,"max_balls":64,"max_cannons":32,"max_per_cannon":32,
        "max_segment_ticks":64,"speed":1024,"ball_base_e8s":Int(BigInt::from(ball_base)),"move_e8s":Int(BigInt::from(move_price)),
        "annihilation_distance":64,"annihilation_time_window":Rat::new(1.into(),16.into())?,"join_e8s":Int(BigInt::from(join_e8s)),"max_spawn_searches_per_segment":8});
    Ok(
        json!({"rules_hash":hash(b"BTZ_SMALL_BOARD_RULES_03"),"config_hash":hash(&encode(&config)?),"schema_hash":hash(b"BTZ_STATE_03_TYPED_JSON")}),
    )
}
pub fn torus_identity() -> Result<Value> {
    let config: Value = json!({"version":4,"topology":"torus","max_cells":1024,"max_width":32,"max_balls":64,"max_cannons":32,"max_per_cannon":32,"max_segment_ticks":64,"speed":1024,"ball_base_e8s":Int(BigInt::from(BALL_BASE_E8S)),"move_e8s":Int(BigInt::from(MOVE_E8S)),"annihilation_distance":64,"annihilation_time_window":Rat::new(1.into(),16.into())?,"join_e8s":Int(BigInt::from(JOIN_E8S)),"max_spawn_searches_per_segment":8});
    Ok(
        json!({"rules_hash":hash(b"B2Z_TORUS_RULES_04"),"schema_hash":hash(b"B2Z_STATE_04_TYPED_JSON"),"config_hash":hash(&encode(&config)?)}),
    )
}
pub fn million_identity() -> Result<Value> {
    let config: Value = json!({"version":5,"topology":"torus","width":1000,"height":1000,"ownership":"scaled32-v1","score_area_numerator":1024,"score_area_denominator":1000000,"max_balls":64,"max_cannons":32,"max_per_cannon":32,"max_segment_ticks":64,"speed":32000,"ball_base_e8s":Int(BigInt::from(BALL_BASE_E8S)),"move_e8s":Int(BigInt::from(MOVE_E8S)),"annihilation_distance":64,"annihilation_time_window":Rat::new(1.into(),16.into())?,"join_e8s":Int(BigInt::from(JOIN_E8S)),"max_spawn_searches_per_segment":8});
    Ok(
        json!({"rules_hash":hash(b"B2Z_MILLION_TORUS_RULES_05"),"schema_hash":hash(b"B2Z_STATE_05_SCALED_OWNERSHIP"),"config_hash":hash(&encode(&config)?)}),
    )
}
pub(crate) fn launch(w: &mut World, c: &Cannon, angle: u16) -> Result<Ball> {
    if w.time.0.denom() != &BigInt::one() {
        return Err("integer launch checkpoint".into());
    }
    let speed = if w.version >= 5 { 32_000 } else { 1024 };
    let (vx, vy) = b2z_mechanics::heading(angle, speed).map_err(|e| format!("heading: {e:?}"))?;
    let x = (c.cell % w.width) as i64 * Q + Q / 2;
    let y = (c.cell / w.width) as i64 * Q + Q / 2;
    let b = Ball {
        den: (w.version >= 7).then(|| Int(1.into())),
        deflector_rearm: None,
        id: w.next_ball_id,
        owner: if w.version >= 6 {
            w.player_for_cannon(c.id).ok_or("UNKNOWN_PLAYER")?
        } else {
            c.id
        },
        cell: c.cell,
        x0: Int(BigInt::from(x) - BigInt::from(vx) * w.time.0.numer()),
        y0: Int(BigInt::from(y) - BigInt::from(vy) * w.time.0.numer()),
        vx,
        vy,
    };
    w.next_ball_id = w.next_ball_id.checked_add(1).ok_or("ball ID overflow")?;
    if w.torus() {
        w.cannons
            .iter_mut()
            .find(|cannon| cannon.id == c.id)
            .ok_or("launch cannon")?
            .heading = Some(angle);
    }
    w.balls.push(b.clone());
    Ok(b)
}
fn mutation(
    w: &mut World,
    p: &Payment,
    moved: &mut Vec<u32>,
    join_e8s: &Int,
    current: bool,
) -> Result<Value> {
    let tally = &w.received_e8s.0 + &p.saved.amount.0;
    if tally >= (BigInt::from(1) << 128usize) {
        return Err("treasury overflow".into());
    }
    w.received_e8s.0 = tally;
    let command = match b2z_protocol::decode(&p.memo) {
        Ok(c) => c,
        Err(_) => return Ok(rejection("MALFORMED_MEMO")),
    };
    let c = w
        .cannons
        .iter()
        .find(|c| c.account == p.saved.account)
        .cloned();
    let Some(c) = c else {
        let Command::Angle(angle) = command else {
            return Ok(rejection("NO_CANNON"));
        };
        if p.saved.amount.0 < join_e8s.0 {
            return Ok(rejection("UNDERFUNDED"));
        }
        if w.cannons.len() >= 32 {
            return Ok(rejection("CANNON_CAPACITY"));
        }
        if w.next_cannon_id > 65535 {
            return Ok(rejection("CANNON_ID_EXHAUSTED"));
        }
        if w.balls.len() >= 64 || w.next_ball_id == u32::MAX {
            return Ok(rejection("BALL_CAPACITY"));
        }
        let accounts: BTreeSet<_> = w
            .credits
            .iter()
            .map(|s| s.account.as_str())
            .chain(w.cannons.iter().map(|c| c.account.as_str()))
            .collect();
        if !accounts.contains(p.saved.account.as_str()) && accounts.len() >= 1024 {
            return Ok(rejection("ACCOUNTING_CAPACITY"));
        }
        return Ok(json!({"reason":"PENDING_SPAWN","angle":angle}));
    };
    match command {
        Command::Move(cell) => {
            if p.saved.amount.0 < BigInt::from(if current { MOVE_E8S } else { LEGACY_MOVE_E8S }) {
                return Ok(rejection("UNDERFUNDED"));
            }
            if moved.contains(&c.id) {
                return Ok(rejection("MOVE_LIMIT"));
            }
            if w.owner(cell as usize) != Some(c.id) {
                return Ok(rejection("NOT_OWN_TERRITORY"));
            }
            w.cannons
                .iter_mut()
                .find(|x| x.id == c.id)
                .ok_or("cannon missing")?
                .cell = cell as usize;
            moved.push(c.id);
            Ok(
                json!({"reason":"ACCEPTED","kind":"cannon_moved","cannon":c.id,"before":c.cell,"after":cell}),
            )
        }
        Command::Angle(angle) => {
            let count = w.balls.iter().filter(|b| b.owner == c.id).count();
            if count == 0 || count > 32 {
                return Err("price count".into());
            }
            let price = BigInt::from(if current {
                BALL_BASE_E8S
            } else {
                LEGACY_BALL_BASE_E8S
            }) * BigInt::from(count * count);
            if p.saved.amount.0 < price {
                return Ok(rejection("UNDERFUNDED"));
            }
            if count >= 32 || w.balls.len() >= 64 || w.next_ball_id == u32::MAX {
                return Ok(rejection("BALL_CAPACITY"));
            }
            let ball = launch(w, &c, angle)?;
            let mut out =
                json!({"reason":"ACCEPTED","kind":"ball_spawned","cannon":c.id,"ball":ball});
            if w.torus() {
                out["heading"] = json!(angle);
            }
            Ok(out)
        }
    }
}
fn incoming(w: &World, i: &Intent) -> Result<Option<Strike>> {
    let Some(t) = i.attack.as_ref() else {
        return Ok(None);
    };
    if t.defender == 0 || w.pending.iter().any(|p| p.ball == i.crossing.ball) {
        return Ok(None);
    }
    let b = w
        .balls
        .iter()
        .find(|b| b.id == i.crossing.ball)
        .ok_or("incoming ball")?;
    Ok(Some(Strike {
        id: 0,
        from: t.from.unwrap_or(i.cell),
        to: t.target.ok_or("incoming target")?,
        axis: t.axis.clone(),
        ball: b.id,
        owner: i.owner,
        defender: t.defender,
        born: w.time.clone(),
        deadline: w.time.add(&Rat::new(1.into(), 16.into())?)?,
        position: position(b, &w.time)?[usize::from(t.axis == "x")].clone(),
    }))
}
fn match_strikes(w: &World, incoming: Vec<Strike>) -> Result<Vec<[u32; 2]>> {
    let mut edges: Vec<_> = w
        .pending
        .iter()
        .filter(|p| w.valid_strike(p))
        .cloned()
        .chain(incoming)
        .collect();
    edges.sort_by_key(|p| (p.from.min(p.to), p.from.max(p.to), p.ball));
    let mut used = BTreeSet::new();
    let mut pairs = Vec::new();
    for (i, a) in edges.iter().enumerate() {
        if used.contains(&a.ball) {
            continue;
        }
        for b in edges.iter().skip(i + 1) {
            if w.version >= 9
                && (a.from.min(a.to), a.from.max(a.to)) != (b.from.min(b.to), b.from.max(b.to))
            {
                break; // The sorted list cannot return to this physical edge.
            }
            if used.contains(&b.ball) || a.ball == b.ball {
                continue;
            }
            let mut distance = a.position.sub(&b.position)?.abs();
            if w.torus() {
                let period =
                    BigInt::from((if a.axis == "x" { w.height } else { w.width }) as i64 * Q)
                        * distance.0.denom();
                let n = distance.0.numer() % &period;
                distance = Rat::new(n.clone().min(&period - &n), distance.0.denom().clone())?;
            }
            if a.from == b.to
                && a.to == b.from
                && a.owner == b.defender
                && b.owner == a.defender
                && w.time <= a.deadline
                && w.time <= b.deadline
                && distance <= Rat::integer(64)
            {
                used.insert(a.ball);
                used.insert(b.ball);
                pairs.push([a.ball, b.ball]);
                break;
            }
        }
    }
    Ok(pairs)
}
impl Cursor {
    pub fn begin(state: &[u8], inputs: Vec<Input>, context: &Value) -> Result<Self> {
        let current = identity()?;
        let torus = torus_identity()?;
        let million = million_identity()?;
        let playability = crate::playability::identity()?;
        let entry = crate::entry_v7::identity()?;
        let clearance = crate::clearance_v9::identity()?;
        let war_cry = crate::war_cry::identity()?;
        let combined = crate::combined_v11::identity()?;
        let deflector = crate::deflectors_v12::identity()?;
        let structure_context = crate::context_structures::identity()?;
        let shout = crate::shout::identity()?;
        let spacing = crate::spacing::identity()?;
        let reservoir = crate::reservoirs::identity();
        let economy = crate::economy17::identity();
        let delegated = crate::delegation_v18::identity();
        let compact = crate::reservoirs::compact_identity();
        let recovery = crate::delegation_v20::recovery_identity();
        let successor = crate::delegation_v20::identity();
        let competitive = crate::reservoirs::competitive_identity();
        let is_competitive = context.get("config_hash") == competitive.get("config_hash");
        let is_successor =
            is_competitive || context.get("config_hash") == successor.get("config_hash");
        let is_recovery = context.get("rules_hash") == recovery.get("rules_hash");
        let is_compact = is_successor || context.get("config_hash") == compact.get("config_hash");
        let is_delegated = is_compact || context.get("config_hash") == delegated.get("config_hash");
        let is_economy = is_delegated || context.get("config_hash") == economy.get("config_hash");
        let is_reservoir = is_economy || context.get("config_hash") == reservoir.get("config_hash");
        let is_spacing = is_reservoir || context.get("config_hash") == spacing.get("config_hash");
        let is_shout = is_spacing || context.get("config_hash") == shout.get("config_hash");
        let is_context =
            is_shout || context.get("config_hash") == structure_context.get("config_hash");
        let is_deflector = is_context || context.get("config_hash") == deflector.get("config_hash");
        let is_combined = is_deflector || context.get("config_hash") == combined.get("config_hash");
        let is_war_cry = is_combined || context.get("config_hash") == war_cry.get("config_hash");
        let is_clearance =
            is_combined || context.get("config_hash") == clearance.get("config_hash");
        let is_entry = context.get("config_hash") == entry.get("config_hash");
        let is_playability = context.get("config_hash") == playability.get("config_hash");
        let is_million = context.get("config_hash") == million.get("config_hash");
        let is_torus = context.get("config_hash") == torus.get("config_hash");
        let is_current = is_war_cry
            || is_clearance
            || is_entry
            || is_playability
            || is_million
            || is_torus
            || context.get("config_hash") == current.get("config_hash");
        let expected = if is_recovery {
            recovery
        } else if is_competitive {
            competitive
        } else if is_successor {
            successor
        } else if is_compact {
            compact
        } else if is_delegated {
            delegated
        } else if is_economy {
            economy
        } else if is_reservoir {
            reservoir
        } else if is_spacing {
            spacing
        } else if is_shout {
            shout
        } else if is_context {
            structure_context
        } else if is_deflector {
            deflector
        } else if is_combined {
            combined
        } else if is_war_cry {
            war_cry
        } else if is_clearance {
            clearance
        } else if is_entry {
            entry
        } else if is_playability {
            playability
        } else if is_million {
            million
        } else if is_torus {
            torus
        } else if is_current {
            current
        } else {
            identity_for_profile(false)?
        };
        for key in ["rules_hash", "config_hash", "schema_hash"] {
            if context.get(key) != expected.get(key) {
                return Err("rule/config/schema identity".into());
            }
        }
        let world = World::decode(state)?;
        if world.version == 11
            && matches!(
                world.authorization,
                Some(crate::delegation_v20::AuthorizationState::Rows(_))
            ) != is_recovery
        {
            return Err("authorization recovery identity".into());
        }
        if world.version
            != if is_competitive {
                13
            } else if is_successor {
                12
            } else if is_compact {
                11
            } else if is_delegated {
                10
            } else if is_economy {
                9
            } else if is_reservoir {
                8
            } else if is_deflector {
                7
            } else if is_war_cry || is_entry || is_clearance || is_playability {
                6
            } else if is_million {
                5
            } else if is_torus {
                4
            } else {
                3
            }
        {
            return Err("world/identity mismatch".into());
        }
        let start = Rat::integer(context_int(context, "logical_start")?);
        let end = Rat::integer(context_int(context, "logical_end")?);
        if world.time != start
            || end <= start
            || end.sub(&start)? > Rat::integer(if is_deflector { 1 } else { 64 })
            || end > Rat::integer(1000000000)
            || inputs.len() > 4096
        {
            return Err("segment context".into());
        }
        let mut prior = None;
        for input in &inputs {
            let p = input.position.0.to_u64().ok_or("input position")?;
            if prior.is_some_and(|q| p <= q) || unhex(&input.payload_hex)?.len() > 1024 {
                return Err("unordered/oversize input".into());
            }
            prior = Some(p);
        }
        let authorized_inputs;
        let semantic_source = if is_delegated {
            use crate::delegation_v18::{transfer, Decision};
            let mut registry = world.authorization.clone().ok_or("AUTH_REGISTRY")?;
            let mut allowed = Vec::new();
            for input in &inputs {
                let (payment, position) = transfer(input)?;
                if registry.apply(&payment, position)? == Decision::Gameplay {
                    allowed.push(Input {
                        position: input.position.clone(),
                        payload_hex: hex(&payment.pricing_envelope()?),
                    });
                }
            }
            authorized_inputs = allowed;
            &authorized_inputs
        } else {
            &inputs
        };
        let semantic_inputs = if is_war_cry {
            Some(
                semantic_source
                    .iter()
                    .map(|i| {
                        Ok(Input {
                            position: i.position.clone(),
                            payload_hex: if is_reservoir {
                                let payload = unhex(&i.payload_hex)?;
                                let payload = if is_economy {
                                    b2z_protocol::economy17::untimed(&payload)
                                        .map_err(|_| "adapter11 payment envelope")?
                                        .0
                                } else {
                                    payload
                                };
                                let previous =
                                    b2z_protocol::reservoir::predecessor_envelope(&payload)
                                        .map_err(|_| "adapter10 payment envelope")?;
                                hex(&b2z_protocol::shout::semantic_payment(&previous)
                                    .map_err(|_| "adapter10 payment envelope")?)
                            } else if is_shout {
                                let normalized = unhex(&i.payload_hex)?;
                                hex(&b2z_protocol::shout::semantic_payment(&normalized)
                                    .map_err(|_| "adapter9 payment envelope")?)
                            } else if is_context {
                                semantic_context_payment(&i.payload_hex)?
                            } else if is_deflector {
                                semantic_deflector_payment(&i.payload_hex)?
                            } else {
                                semantic_payment(&i.payload_hex)?
                            },
                        })
                    })
                    .collect::<Result<Vec<_>>>()?,
            )
        } else {
            None
        };
        let seed_inputs = semantic_inputs.as_ref().unwrap_or(&inputs);
        let compact_cursor = is_compact
            || cfg!(feature = "legacy-reservoir-publication-probe") && world.version == 10;
        let needs_seed = !compact_cursor
            || seed_inputs.iter().any(|input| {
                // Semantic adapter12 payloads have the legacy memo at bytes 48..56.
                // Both explicit NEW and a legacy angle (which can be a first join)
                // may use the segment's spawn preimage.
                let command = unhex(&input.payload_hex)
                    .ok()
                    .and_then(|bytes| b2z_protocol::v6::decode(bytes.get(48..56)?).ok());
                matches!(
                    command,
                    Some(
                        b2z_protocol::v6::Command::New { .. }
                            | b2z_protocol::v6::Command::Legacy(Command::Angle(_))
                    )
                )
            });
        let seed_base = if needs_seed {
            let semantic_state = if is_deflector {
                Some(semantic_deflector_world(
                    if is_compact {
                        world.clone()
                    } else {
                        World::decode(state)?
                    },
                    state,
                )?)
            } else {
                None
            };
            hash(&encode(
                &json!({"domain":"BTZ-SPAWN-INPUT-03","state":hash(semantic_state.as_deref().unwrap_or(state)),"inputs":hash(&encode(seed_inputs)?),"logical_start":start}),
            )?)
        } else {
            String::new()
        };
        #[cfg(feature = "legacy-reservoir-publication-probe")]
        let (world, legacy_reservoir_publication) = if world.version == 10 {
            (crate::reservoirs::migrate_compact(world)?, Some(true))
        } else {
            (world, None)
        };
        let initial_credits = world.credits.clone();
        let next_time = start.clone();
        Ok(Self {
            v6: (is_war_cry || is_entry || is_clearance || is_playability).then(|| {
                crate::cursor_v6::State {
                    entry_rules: is_war_cry || is_entry || is_clearance,
                    war_cry_rules: is_war_cry,
                    clearance_rules: is_clearance,
                    deflector_rules: is_deflector,
                    context_rules: is_context,
                    shout_rules: is_shout,
                    spacing_rules: is_spacing,
                    reservoir_rules: is_reservoir,
                    economy_predecessor: is_economy.then(|| crate::cursor_v6::EconomyPredecessor {
                        state_hash: hash(state),
                        population: crate::economy17::population(&world),
                    }),
                    ..Default::default()
                }
            }),
            join_e8s: is_current.then(|| Int(BigInt::from(JOIN_E8S))),
            world,
            inputs,
            input_index: 0,
            moved: vec![],
            start,
            end,
            seed_base,
            #[cfg(feature = "legacy-reservoir-publication-probe")]
            legacy_reservoir_publication,
            initial_credits,
            phase: "commands".into(),
            events: vec![],
            receipts: vec![],
            scan: 0,
            candidates: vec![],
            intents: vec![],
            next_time,
            areas: vec![],
            area_dirty: true,
            cache_areas: true,
            fast_topology: true,
            resolving: 0,
            claimed: vec![],
            job: None,
            job_meta: None,
            after_topology: "resolve".into(),
            spawn_job: None,
            spawn_payment: None,
            spawn_angle: 0,
            spawn_searches: 0,
        })
    }
    pub(crate) fn emit(&mut self, mut event: Value) -> Result<()> {
        if self.events.len() >= 131072 {
            return Err("event capacity".into());
        }
        if self.v6.as_ref().is_some_and(|s| s.war_cry_rules)
            && matches!(
                event["kind"].as_str(),
                Some("ball_spawned" | "cannon_spawned")
            )
            && event.get("ball").is_some()
        {
            if let Some(cry) = self.v6.as_mut().unwrap().pending_cry.take() {
                let id = event["cannon"]
                    .as_u64()
                    .or_else(|| event["cannon"]["id"].as_u64())
                    .ok_or("annotation cannon")?;
                let cannon = self
                    .world
                    .cannons
                    .iter()
                    .find(|c| u64::from(c.id) == id)
                    .ok_or("annotation cannon")?;
                event["launch_annotation"] = json!({"version":1,"position":self.inputs[self.input_index].position,"account":cannon.account,"cry":cry});
            }
        }
        let event = merge(
            json!({"sequence":self.events.len(),"time":self.world.time}),
            event,
        );
        // Motion is final at emission. Use the existing wire form so each
        // continuation avoids re-encoding full Ball objects. Older snapshots
        // can still contain expanded rows, which result() packs on publication.
        self.events
            .push(if self.world.version == 13 && event["kind"] == "motion" {
                crate::deflectors_v12::pack_event(&event)?
            } else {
                event
            });
        Ok(())
    }
    pub(crate) fn receipt(&mut self, p: &PaymentSaved, mut outcome: Value) -> Result<()> {
        let pos = self
            .inputs
            .get(self.input_index)
            .ok_or("receipt input")?
            .position
            .clone();
        self.input_index += 1;
        let mut receipt = merge(
            json!({"position":pos,"account":p.account,"amount":p.amount}),
            outcome.clone(),
        );
        if let Some(tariff) = &p.tariff {
            receipt["ledger_recorded_ns"] = json!(tariff.ledger_recorded_ns);
            receipt["price_multiplier"] = json!(tariff.multiplier);
        }
        if let Some(tariff) = &p.tariff20 {
            receipt["ledger_recorded_ns"] = json!(tariff.ledger_recorded_ns);
            receipt["price_tariff"] = json!(tariff.rate);
        }
        if let Some(transfer) = &p.authorization_transfer {
            receipt["spender"] = transfer["spender"].clone();
            receipt["ledger_recorded_ns"] = transfer["ledger_recorded_ns"].clone();
            receipt["transfer"] = transfer.clone();
        }
        self.receipts.push(receipt);
        if outcome.get("reason").and_then(Value::as_str) == Some("ACCEPTED") {
            if let Some(cry) = self
                .v6
                .as_ref()
                .filter(|s| s.shout_rules)
                .and_then(|s| s.pending_cry.as_ref())
            {
                let target = match outcome["kind"].as_str() {
                    Some("cannon_moved") => Some(("cannon", &outcome["cannon"], &outcome["after"])),
                    Some("deflector_built" | "deflector_moved" | "deflector_reoriented") => Some((
                        "deflector",
                        &outcome["structure"]["id"],
                        &outcome["structure"]["cell"],
                    )),
                    _ => None,
                };
                if let Some((kind, id, cell)) = target {
                    outcome["action_annotation"] = json!({"version":1,"position":pos,"account":p.account,"cry":cry,"kind":kind,"id":id,"cell":cell});
                }
            }
            self.emit(outcome)?;
        }
        if let Some(s) = self.v6.as_mut() {
            if s.war_cry_rules {
                s.pending_cry = None;
            }
        }
        Ok(())
    }
    pub(crate) fn restart_search(&mut self) -> Result<()> {
        self.phase = "search".into();
        self.scan = 0;
        self.candidates.clear();
        self.intents.clear();
        self.claimed.clear();
        self.resolving = 0;
        self.job = None;
        self.job_meta = None;
        let pending = std::mem::take(&mut self.world.pending);
        for p in pending {
            if self.world.valid_strike(&p) {
                self.world.pending.push(p);
            } else {
                self.emit(json!({"kind":"strike_cancelled","strike":p.id,"reason":"INVALIDATED"}))?;
            }
        }
        Ok(())
    }
    pub fn work(&mut self) -> Result<()> {
        self.work_in_step(None)
    }
    fn work_in_step(&mut self, cache: Option<&mut crate::world::CheckedOwners>) -> Result<()> {
        if self.world.version >= 6 && self.v6_work()? {
            return Ok(());
        }
        match self.phase.as_str() {
            "commands" => {
                if self.input_index >= self.inputs.len() {
                    return self.restart_search();
                }
                let payment = read_payment(&self.inputs[self.input_index].payload_hex)?;
                let outcome = mutation(
                    &mut self.world,
                    &payment,
                    &mut self.moved,
                    &self
                        .join_e8s
                        .clone()
                        .unwrap_or_else(|| Int(BigInt::from(LEGACY_JOIN_E8S))),
                    self.join_e8s.is_some(),
                )?;
                if outcome.get("reason").and_then(Value::as_str) == Some("PENDING_SPAWN") {
                    if self.spawn_searches >= 8 {
                        self.receipt(&payment.saved, rejection("SPAWN_SEARCH_CAPACITY"))?;
                    } else {
                        self.spawn_searches += 1;
                        let seed = hash(&encode(
                            &json!({"base":self.seed_base,"position":self.inputs[self.input_index].position,"cannon":self.world.next_cannon_id}),
                        )?);
                        self.spawn_job = Some(SpawnJob::begin(seed));
                        self.spawn_payment = Some(payment.saved);
                        self.spawn_angle = outcome["angle"].as_u64().ok_or("spawn angle")? as u16;
                        self.phase = "spawn".into();
                    }
                } else {
                    self.receipt(&payment.saved, outcome)?;
                }
            }
            "spawn" => {
                let done = self
                    .spawn_job
                    .as_mut()
                    .ok_or("missing spawn job")?
                    .step(&self.world)?;
                if done {
                    let job = self.spawn_job.take().ok_or("missing spawn job")?;
                    let payment = self.spawn_payment.take().ok_or("missing spawn payment")?;
                    let outcome = if let Some(r) = job.result {
                        let cannon = Cannon {
                            id: self.world.next_cannon_id,
                            cell: r.cell,
                            account: payment.account.clone(),
                            heading: if self.world.torus() {
                                Some(self.spawn_angle)
                            } else {
                                None
                            },
                        };
                        self.world.next_cannon_id += 1;
                        let previous: Vec<_> = r
                            .patch
                            .iter()
                            .map(|c| self.world.owner(*c).ok_or_else(|| "spawn patch".into()))
                            .collect::<Result<_>>()?;
                        for c in &r.patch {
                            self.world.set_owner(*c, cannon.id)?;
                        }
                        self.world.cannons.push(cannon.clone());
                        let b = launch(&mut self.world, &cannon, self.spawn_angle)?;
                        self.area_dirty = true;
                        json!({"reason":"ACCEPTED","kind":"cannon_spawned","cannon":cannon,"patch":r.patch,"previous_owners":previous,
                            "placement_class":r.kind,"frontier_other":r.other,"ball":b})
                    } else {
                        json!({"reason":"NO_ELIGIBLE_SPAWN","checked":job.checked})
                    };
                    self.receipt(&payment, outcome)?;
                    self.phase = "commands".into();
                }
            }
            "search" => {
                if self.scan < self.world.balls.len() {
                    let crossing = next_crossing(
                        &self.world.balls[self.scan],
                        self.world.width,
                        &self.world.time,
                    )?;
                    self.scan += 1;
                    if crossing.time < self.end {
                        self.candidates.push(crossing);
                    }
                } else {
                    self.next_time = self.end.clone();
                    for t in self
                        .candidates
                        .iter()
                        .map(|c| &c.time)
                        .chain(self.world.pending.iter().map(|p| &p.deadline))
                    {
                        if t < &self.next_time {
                            self.next_time = t.clone();
                        }
                    }
                    self.candidates.retain(|c| c.time == self.next_time);
                    if !self.cache_areas || self.area_dirty {
                        self.areas = self.world.cannons.iter().map(|c| (c.id, 0)).collect();
                        self.scan = 0;
                    } else {
                        self.scan = self.world.cell_count();
                    }
                    self.phase = "area".into();
                }
            }
            "area" => {
                if self.world.version >= 5 && self.scan == 0 {
                    self.areas = self.world.score_areas()?;
                    self.scan = self.world.cell_count();
                }
                if self.scan < self.world.cell_count() {
                    let owner = self.world.owner(self.scan).ok_or("area cell")?;
                    self.scan += 1;
                    if let Some(a) = self.areas.iter_mut().find(|a| a.0 == owner) {
                        a.1 += 1;
                    }
                } else {
                    let dt = self.next_time.sub(&self.world.time)?;
                    self.world.accrue(&dt, &self.areas)?;
                    self.area_dirty = false;
                    self.world.time = self.next_time.clone();
                    if self.world.time == self.end {
                        self.world.validate()?;
                        self.phase = "done".into();
                    } else {
                        self.phase = "batch".into();
                    }
                }
            }
            "batch" => {
                self.intents = self
                    .candidates
                    .iter()
                    .map(|c| {
                        let b = self
                            .world
                            .balls
                            .iter()
                            .find(|b| b.id == c.ball)
                            .ok_or("batch ball missing")?;
                        Ok(classify(&self.world, b, c.clone()))
                    })
                    .collect::<Result<Vec<_>>>()?;
                self.intents.sort_by_key(|i| (i.owner, i.crossing.ball));
                let mut arrivals = Vec::new();
                for i in &self.intents {
                    if let Some(p) = incoming(&self.world, i)? {
                        arrivals.push(p);
                    }
                }
                let pairs = match_strikes(&self.world, arrivals)?;
                if !pairs.is_empty() {
                    if self.world.version >= 6 {
                        return self.v6_cleanup(&pairs);
                    }
                    self.emit(json!({"kind":"annihilation","pairs":pairs}))?;
                    self.job = Some(topology::cleanup(
                        &mut self.world,
                        pairs.iter().flatten().copied().collect(),
                    ));
                    self.job_meta = Some(json!({"kind":"annihilation_cleanup"}));
                    self.after_topology = "resolve".into();
                    self.phase = "topology".into();
                } else {
                    self.phase = "resolve".into();
                }
            }
            "resolve" => self.resolve_one()?,
            "expire" => {
                let mut due: Vec<_> = self
                    .world
                    .pending
                    .iter()
                    .filter(|p| p.deadline <= self.world.time)
                    .cloned()
                    .collect();
                due.sort_by_key(|p| (p.owner, p.ball, p.id));
                if due.is_empty() {
                    self.world.validate_in_step(cache)?;
                    return self.restart_search();
                }
                let p = &due[0];
                self.world.pending.retain(|s| s.id != p.id);
                if self.world.valid_strike(p) {
                    if self.world.version >= 6 {
                        return self.v6_capture(p.to, p.ball, "expire", json!({"strike":p.id}));
                    }
                    self.job = Some(topology::capture(
                        &mut self.world,
                        p.to,
                        p.owner,
                        self.fast_topology,
                    )?);
                    self.job_meta = Some(
                        json!({"kind":"capture","attacker":p.owner,"ball":p.ball,"target":p.to,"strike":p.id}),
                    );
                    self.after_topology = "expire".into();
                    self.phase = "topology".into();
                } else {
                    self.emit(
                        json!({"kind":"strike_cancelled","strike":p.id,"reason":"INVALIDATED"}),
                    )?;
                }
            }
            "topology" => {
                let done = topology::step(
                    &mut self.world,
                    self.job.as_mut().ok_or("missing topology job")?,
                )?;
                if done {
                    crate::passage_v20::prune_removed(&mut self.world);
                    let mut j = self.job.take().ok_or("missing topology job")?;
                    j.cells.sort_unstable();
                    let meta = self.job_meta.take().ok_or("missing topology event")?;
                    let changes = if self.world.version == 5 {
                        json!({"cell_ranges":j.changed_ranges.iter().map(|r| [r.start,r.end]).collect::<Vec<_>>()})
                    } else {
                        json!({"cells":j.cells})
                    };
                    self.emit(merge(
                        merge(meta, changes),
                        json!({"destroyed_balls":j.killed,"eliminated_cannons":j.eliminated}),
                    ))?;
                    self.area_dirty = true;
                    self.phase = self.after_topology.clone();
                }
            }
            "done" => {}
            _ => return Err("unknown cursor phase".into()),
        }
        Ok(())
    }
    fn resolve_one(&mut self) -> Result<()> {
        if self.resolving >= self.intents.len() {
            self.phase = "expire".into();
            return Ok(());
        }
        let i = self.intents[self.resolving].clone();
        self.resolving += 1;
        let Some(index) = self
            .world
            .balls
            .iter()
            .position(|b| b.id == i.crossing.ball)
        else {
            return Ok(());
        };
        let mut b = self.world.balls[index].clone();
        let (pass_x, pass_y, vertex_blocked) = crate::geometry::passage(&self.world, &b, &i);
        let sx = b.vx.signum() as i64;
        let sy = b.vy.signum() as i64;
        let xy = position(&b, &self.world.time)?;
        let d = if self.world.version >= 7 && !(i.crossing.x && i.crossing.y) {
            i.targets
                .iter()
                .filter_map(|t| {
                    t.target
                        .and_then(|c| crate::deflectors_v12::at(&self.world, c))
                })
                .find(|d| Some(d.id) == i.deflector_target)
                .cloned()
        } else {
            None
        };
        let deflector_contact = if let Some(d) = d {
            let face = if i.crossing.x {
                if b.vx > 0 {
                    "W"
                } else {
                    "E"
                }
            } else if b.vy > 0 {
                "N"
            } else {
                "S"
            };
            Some(crate::deflectors_v12::contact(
                &mut b,
                &self.world.time,
                &d,
                face,
                if i.crossing.x {
                    i.crossing.xwall
                } else {
                    i.crossing.ywall
                },
            )?)
        } else {
            if i.crossing.x && !pass_x {
                reflect(&mut b, "x", i.crossing.xwall);
            }
            if i.crossing.y && !pass_y {
                reflect(&mut b, "y", i.crossing.ywall);
            }
            None
        };
        let old_cell = b.cell;
        if self.world.torus() {
            let x = (b.cell % self.world.width) as i64 + if pass_x { sx } else { 0 };
            let y = (b.cell / self.world.width) as i64 + if pass_y { sy } else { 0 };
            b.cell = crate::world::wrap_cell(x, y, self.world.width, self.world.height);
            if x < 0 {
                b.x0.0 += BigInt::from(self.world.width as i64 * Q)
                    * b.den
                        .as_ref()
                        .map(|d| d.0.clone())
                        .unwrap_or_else(|| 1.into())
            }
            if x >= self.world.width as i64 {
                b.x0.0 -= BigInt::from(self.world.width as i64 * Q)
                    * b.den
                        .as_ref()
                        .map(|d| d.0.clone())
                        .unwrap_or_else(|| 1.into())
            }
            if y < 0 {
                b.y0.0 += BigInt::from(self.world.height as i64 * Q)
                    * b.den
                        .as_ref()
                        .map(|d| d.0.clone())
                        .unwrap_or_else(|| 1.into())
            }
            if y >= self.world.height as i64 {
                b.y0.0 -= BigInt::from(self.world.height as i64 * Q)
                    * b.den
                        .as_ref()
                        .map(|d| d.0.clone())
                        .unwrap_or_else(|| 1.into())
            }
        } else {
            b.cell = (b.cell as i64
                + (if pass_x { sx } else { 0 })
                + (if pass_y {
                    sy * self.world.width as i64
                } else {
                    0
                })) as usize;
        }
        self.world.balls[index] = b.clone();
        crate::passage_v20::retire_after_contact(&mut self.world, b.id);
        let mut motion = json!({"kind":"motion","ball":b.id,"from_cell":old_cell,"ball_state":b,"vertex_blocked":vertex_blocked});
        if let Some(d) = deflector_contact {
            motion["deflector_contact"] = d;
        }
        self.emit(motion)?;
        let attack = i.attack.filter(|t| {
            !vertex_blocked
                && t.target.is_some_and(|target| {
                    !self.claimed.contains(&target)
                        && self.world.player_at(target) == Some(t.defender)
                        && !self.world.cannons.iter().any(|c| c.cell == target)
                        && crate::deflectors_v12::at(&self.world, target).is_none()
                })
                && !self.world.pending.iter().any(|p| p.ball == b.id)
        });
        if let Some(t) = attack {
            let target = t.target.ok_or("attack target")?;
            if t.defender != 0 {
                if self.world.next_strike_id == u32::MAX {
                    return Err("strike ID exhausted".into());
                }
                let p = Strike {
                    id: self.world.next_strike_id,
                    from: t.from.unwrap_or(old_cell),
                    to: target,
                    axis: t.axis.clone(),
                    ball: b.id,
                    owner: b.owner,
                    defender: t.defender,
                    born: self.world.time.clone(),
                    deadline: self.world.time.add(&Rat::new(1.into(), 16.into())?)?,
                    position: xy[usize::from(t.axis == "x")].clone(),
                };
                self.world.next_strike_id += 1;
                self.world.pending.push(p.clone());
                self.emit(json!({"kind":"strike_armed","strike":p}))?;
            } else {
                self.claimed.push(target);
                if self.world.version >= 6 {
                    return self.v6_capture(target, b.id, "resolve", json!({}));
                }
                self.job = Some(topology::capture(
                    &mut self.world,
                    target,
                    b.owner,
                    self.fast_topology,
                )?);
                self.job_meta =
                    Some(json!({"kind":"capture","attacker":b.owner,"ball":b.id,"target":target}));
                self.after_topology = "resolve".into();
                self.phase = "topology".into();
            }
        }
        Ok(())
    }
    // Only a whole search with its reduction in the same work unit.
    // Min over Balls of min over moving axes == min over all moving axes.
    // Keep equal times, then use the ordinary crossing and deadline logic.
    fn first_walls(&self) -> Option<u64> {
        if self.world.version != 13
            || self.scan != 0
            || !self.candidates.is_empty()
            || self.world.width != 1000
            || self.world.balls.len() > 64
        {
            return None;
        }
        let mut mask = 0;
        let mut best = (0i128, 0i128);
        for (i, b) in self.world.balls.iter().enumerate() {
            let d = b.den.as_ref()?.0.to_i64()?;
            if !(1..=65536).contains(&d)
                || b.cell >= 1000000
                || (b.vx == 0 && b.vy == 0)
                || b.vx.unsigned_abs() > 65536
                || b.vy.unsigned_abs() > 65536
            {
                return None;
            }
            for (cell, origin, v) in [(b.cell % 1000, &b.x0, b.vx), (b.cell / 1000, &b.y0, b.vy)] {
                if v == 0 {
                    continue;
                }
                // Wall below 2^37, origin fits signed 64, denominator <= 2^32.
                let wall = (cell as i64 + i64::from(v > 0)) * Q * d;
                let n =
                    (i128::from(wall) - i128::from(origin.0.to_i64()?)) * i128::from(v.signum());
                let den = i128::from(d) * i128::from(v.unsigned_abs());
                let lhs = n * best.1;
                let rhs = best.0 * den;
                if mask == 0 || lhs < rhs {
                    mask = 1u64 << i;
                    best = (n, den);
                } else if lhs == rhs {
                    mask |= 1u64 << i;
                }
            }
        }
        Some(mask)
    }
    pub fn step(&mut self, budget: usize) -> Result<(usize, bool)> {
        if budget == 0 || budget > 1_000_000 {
            return Err("work budget".into());
        }
        let mut used = 0;
        let mut checked = Default::default();
        while self.phase != "done" && used < budget {
            if self.phase == "search" {
                if let Some(mut mask) = self.first_walls() {
                    while mask != 0 {
                        self.scan = mask.trailing_zeros() as usize;
                        self.work_in_step(Some(&mut checked))?;
                        mask &= mask - 1;
                    }
                    self.scan = self.world.balls.len();
                    self.work_in_step(Some(&mut checked))?;
                    used += 1;
                    continue;
                }
            }
            let batched = (self.world.version >= 5
                && matches!(self.phase.as_str(), "search" | "resolve"))
            .then(|| self.phase.clone());
            self.work_in_step(Some(&mut checked))?;
            // Preserve the v5 bounded 64-entity chunk in v6 as well. Larger
            // populations yield between chunks; the per-Step budget stays
            // unchanged and every topology/purchase continuation still yields.
            for _ in 0..64 {
                if batched.as_ref() != Some(&self.phase) {
                    break;
                }
                self.work_in_step(Some(&mut checked))?;
            }
            used += 1;
        }
        Ok((used, self.phase == "done"))
    }
    pub fn result(&self) -> Result<Output> {
        if self.phase != "done" {
            return Err("incomplete segment".into());
        }
        if self.needs_elapsed() {
            return Err("missing lifecycle time".into());
        }
        let mut scores = Vec::new();
        for s in &self.world.credits {
            let initial = self
                .initial_credits
                .binary_search_by(|c| c.account.cmp(&s.account))
                .ok()
                .map(|i| self.initial_credits[i].units.clone())
                .unwrap_or_else(|| Rat::integer(0));
            scores.push(Credit {
                account: s.account.clone(),
                units: s.units.sub(&initial)?,
            });
        }
        let wire_events = if self.world.version >= 7 {
            self.events
                .iter()
                .map(crate::deflectors_v12::pack_event)
                .collect::<Result<Vec<_>>>()?
        } else {
            self.events.clone()
        };
        #[cfg(feature = "legacy-reservoir-publication-probe")]
        let legacy = if self.legacy_reservoir_publication == Some(true) {
            let mut world = self.world.clone();
            world.version = 10;
            world.reservoirs = Some(crate::reservoirs::legacy_bitmap(&world));
            world.reservoir_ranges = None;
            Some(world)
        } else {
            None
        };
        let world = &self.world;
        #[cfg(feature = "legacy-reservoir-publication-probe")]
        let world = legacy.as_ref().unwrap_or(world);
        Ok(Output {
            state: world.encode()?,
            events: encode(
                &json!({"version":world.version,"receipts":self.receipts,"events":wire_events}),
            )?,
            scores: encode(&json!({"version":world.version,"area_time":scores}))?,
        })
    }
    pub fn snapshot(&self) -> Result<Vec<u8>> {
        encode(&Snapshot {
            version: 3,
            cursor: self.clone(),
        })
    }
    // Shared by full external restore and the private typed execution session.
    // This does not attest arbitrary caller-created Cursor objects.
    pub(crate) fn validate_fields(&self, version: u32) -> Result<()> {
        let c = self;
        if c.join_e8s
            .as_ref()
            .is_some_and(|j| j.0 != BigInt::from(JOIN_E8S))
        {
            return Err("cursor economics".into());
        }
        if (c.world.version >= 6) != c.v6.is_some()
            || version != 3
            || !matches!(
                c.phase.as_str(),
                "commands"
                    | "spawn"
                    | "v6_spawn"
                    | "v6_purchase"
                    | "v6_topology"
                    | "search"
                    | "area"
                    | "batch"
                    | "resolve"
                    | "expire"
                    | "topology"
                    | "done"
            )
            || c.world.time < c.start
            || c.world.time > c.end
            || c.input_index > c.inputs.len()
            || c.receipts.len() != c.input_index
            || c.world.cell_count() > 1_000_000
            || c.events.len() > 131072
            || c.world.version < 9
                && c.world.balls.len()
                    > if c.world.version >= 6 {
                        crate::playability::MAX_BALLS
                    } else {
                        64
                    }
            || c.world.version < 9
                && c.intents.len()
                    > if c.world.version >= 6 {
                        crate::playability::MAX_BALLS
                    } else {
                        64
                    }
            || c.world.version < 9
                && c.world.pending.len()
                    > if c.world.version >= 6 {
                        crate::playability::MAX_BALLS
                    } else {
                        64
                    }
            || c.spawn_job.as_ref().is_some_and(|j| {
                j.candidates.len() > if c.world.version >= 6 { 8192 } else { 5120 }
            })
        {
            return Err("cursor bounds".into());
        }
        if c.world.version >= 6
            || matches!(
                c.phase.as_str(),
                "done" | "commands" | "spawn" | "search" | "area"
            )
        {
            c.world.validate()?;
        }
        if c.world.version >= 6 {
            c.validate_v6()?;
        }
        Ok(())
    }
    /// The digest must come from trusted durable metadata, NOT an untrusted caller's own checksum.
    pub fn restore(bytes: &[u8], trusted_hash: &str) -> Result<Self> {
        if hash(bytes) != trusted_hash {
            return Err("cursor integrity".into());
        }
        let p: Snapshot = decode(bytes)?;
        let c = p.cursor;
        c.validate_fields(p.version)?;
        // Detect dropped fields or type changes in nested continuations as well as outer records.
        if c.snapshot()? != bytes {
            return Err("cursor schema roundtrip".into());
        }
        Ok(c)
    }
}
