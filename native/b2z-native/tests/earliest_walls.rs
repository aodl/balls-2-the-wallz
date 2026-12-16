//! Compare one batched Rules21 search against the original per-Ball cursor.
//! Synthetic geometry here exercises search only, not ownership or collision resolution.
use b2z_native::{delegation_v20, reservoirs, world::World, Cursor};
use dtr_wire::{unhex, Int, Rat};
use serde_json::{json, Value};

fn search_start() -> Cursor {
    let fixture: Value = serde_json::from_str(include_str!(
        "../../../tests/fixtures/b2z-delegation-v18.json"
    ))
    .unwrap();
    let base =
        World::decode(&unhex(fixture["execution"]["state"].as_str().unwrap()).unwrap()).unwrap();
    let old = delegation_v20::migrate(reservoirs::migrate_compact(base).unwrap()).unwrap();
    let world = reservoirs::migrate_competitive(old).unwrap();
    let mut context = reservoirs::competitive_identity();
    context["logical_start"] = json!(Int(0.into()));
    context["logical_end"] = json!(Int(1.into()));
    let mut c = Cursor::begin(&world.encode().unwrap(), vec![], &context).unwrap();
    while c.phase != "search" {
        c.work().unwrap();
    }
    c
}

fn compare(mut actual: Cursor) {
    let mut reference = actual.clone();
    for _ in 0..65 {
        reference.work().unwrap();
        if reference.phase != "search" {
            break;
        }
    }
    assert_eq!(actual.step(1).unwrap(), (1, false));
    assert_eq!(actual.snapshot().unwrap(), reference.snapshot().unwrap());
}

#[test]
fn search_preserves_ties_trajectory_scale_and_chunk_boundaries() {
    let initial = search_start();
    for count in [0, 1, 2, 7, 63, 64, 65, 66, 129] {
        let mut c = initial.clone();
        c.world.balls = (0..count)
            .map(|i| {
                let mut b = initial.world.balls[0].clone();
                b.id = i + 1;
                b.cell = 0;
                // The first and last cross together, including bit 63 at the boundary.
                let d = if i == 0 { 1i64 } else { 3 };
                let gap = if i == 0 || i + 1 == count { 512 } else { 513 };
                b.den = Some(Int(d.into()));
                b.x0 = Int(((1024 - gap) * d).into());
                b.y0 = Int((gap * d).into());
                b.vx = if i % 3 == 1 { 0 } else { 22627 };
                b.vy = if i % 3 == 2 { 0 } else { -22627 };
                b
            })
            .collect();
        compare(c.clone());
        // Exact boundary is excluded. A later step handles that crossing.
        let mut boundary = c.clone();
        boundary.end = Rat::new(512.into(), 22627.into()).unwrap();
        compare(boundary);
        if count > 0 {
            c.work().unwrap();
            compare(c);
        }
    }
}

#[test]
fn earlier_invalid_crossing_still_rejects_the_step() {
    let mut c = search_start();
    let mut b = c.world.balls[0].clone();
    b.cell = 0;
    b.x0 = Int(1025.into());
    b.vx = 1;
    b.vy = 0;
    c.world.balls.push(b);
    assert_eq!(c.step(1).unwrap_err(), "invalid sided trajectory");
}
