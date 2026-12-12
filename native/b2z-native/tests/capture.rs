//! Cross-language, resumable capture proposals; no installed-IC claim.
use b2z_native::{capture_v6::Job, world::World};
use dtr_wire::{decode, encode, hash, unhex};
use serde_json::Value;
fn fixture() -> Value {
    serde_json::from_str(include_str!("../../../tests/fixtures/capture-v6.json")).unwrap()
}
#[test]
fn atomic_capture_and_mutual_destruction_match_independent_js() {
    let f = fixture();
    for (name, v) in f["cases"].as_object().unwrap() {
        let bytes = unhex(v["before_hex"].as_str().unwrap()).unwrap();
        let mut w = World::decode(&bytes).unwrap();
        let mut j = if v["pairs"].is_null() {
            Job::capture(
                &w,
                v["target"].as_u64().unwrap() as usize,
                v["ball"].as_u64().unwrap() as u32,
            )
            .unwrap()
        } else {
            Job::cleanup(
                &w,
                &serde_json::from_value::<Vec<[u32; 2]>>(v["pairs"].clone()).unwrap(),
            )
            .unwrap()
        };
        let mut work = 0;
        while !j.step(&mut w).unwrap() {
            assert_eq!(
                w.encode().unwrap(),
                bytes,
                "{name}: committed world changed during proposal"
            );
            j = decode(&encode(&j).unwrap()).unwrap();
            work += 1;
            assert!(work < 10000);
        }
        w.validate().unwrap();
        assert_eq!(hash(&w.encode().unwrap()), v["state_sha256"], "{name}");
        assert_eq!(
            hash(&encode(&j.event().unwrap()).unwrap()),
            v["event_sha256"],
            "{name}"
        );
        let committed = w.encode().unwrap();
        assert!(j.step(&mut w).unwrap());
        assert_eq!(w.encode().unwrap(), committed);
    }
}
#[test]
fn invalid_pair_or_cannon_target_never_mutates_the_world() {
    let f = fixture();
    let v = &f["cases"]["both"];
    let w = World::decode(&unhex(v["before_hex"].as_str().unwrap()).unwrap()).unwrap();
    let before = w.encode().unwrap();
    let ball = v["ball"].as_u64().unwrap() as u32;
    for cell in [100, 106, 1103] {
        assert!(Job::capture(&w, cell, ball).is_err());
    }
    assert!(Job::cleanup(&w, &[[1, 2]]).is_err());
    assert!(Job::cleanup(&w, &[[ball, 1], [ball, 2]]).is_err());
    assert_eq!(w.encode().unwrap(), before);
}

#[test]
fn captured_reservoirs_follow_only_committed_enemy_transfers() {
    use b2z_native::{deflectors_v12, delegation_v18, delegation_v20, economy17, reservoirs};
    let vector: Value = serde_json::from_str(include_str!(
        "../../../tests/fixtures/b2z-delegation-v18.json"
    ))
    .unwrap();
    let reference =
        World::decode(&unhex(vector["execution"]["state"].as_str().unwrap()).unwrap()).unwrap();
    let recipient = match reference.authorization.unwrap() {
        delegation_v20::AuthorizationState::Historical(registry) => registry.recipient,
        _ => unreachable!(),
    };
    for name in [
        "left",
        "right",
        "both",
        "seam",
        "unanchored",
        "direct",
        "fragment",
    ] {
        let case = &fixture()["cases"][if name == "fragment" {
            "unanchored"
        } else {
            name
        }];
        let old = World::decode(&unhex(case["before_hex"].as_str().unwrap()).unwrap()).unwrap();
        let mut world = reservoirs::migrate(deflectors_v12::migrate(&old).unwrap()).unwrap();
        let elapsed =
            b2z_native::playability::elapsed(&world.playability.as_ref().unwrap().elapsed_ns)
                .unwrap();
        world = economy17::migrate(world, elapsed).unwrap();
        world = delegation_v18::migrate(world, recipient.clone()).unwrap();
        world = delegation_v20::migrate(reservoirs::migrate_compact(world).unwrap()).unwrap();
        if name == "fragment" {
            // Put the defender on the anchored side so the other side transfers.
            // The attack comes across the vertical seam from the last row.
            world.set_owner(1103, 0).unwrap();
            world.set_owner(999103, 3).unwrap();
            world.cannons[1].cell = 999103;
            world.balls[1].cell = 999103;
            world.balls[1].y0 = dtr_wire::Int((999u64 * 1024 + 512).into());
            world.balls[0].cell = 101;
            world.balls[0].x0 = dtr_wire::Int(103936u64.into());
        }
        let target = case["target"].as_u64().unwrap() as usize;
        let ball = case["ball"].as_u64().unwrap() as u32;
        let cells: Vec<_> = (0..3000)
            .filter(|&cell| {
                (cell == target || world.owner(cell) != Some(0))
                    && !world.cannons.iter().any(|c| c.cell == cell)
            })
            .collect();
        assert!(cells.contains(&target));
        for &cell in &cells {
            reservoirs::place(&mut world, cell).unwrap();
        }
        for version in [12, 13] {
            let mut current = world.clone();
            current.version = version;
            let before = current.encode().unwrap();
            let mut job = Job::capture(&current, target, ball).unwrap();
            while !job.step(&mut current).unwrap() {
                assert_eq!(current.encode().unwrap(), before);
                job = decode(&encode(&job).unwrap()).unwrap();
            }
            let event = job.event().unwrap();
            if name == "fragment" {
                assert_eq!(event["kind"], "capture");
                for cell in 103..107 {
                    assert_eq!(current.player_at(cell), Some(2));
                    assert_eq!(reservoirs::has(&current, cell), version == 12);
                }
            }
            for &cell in &cells {
                let changed = world.player_at(cell) != Some(0)
                    && current.player_at(cell) != Some(0)
                    && current.player_at(cell) != world.player_at(cell);
                let destroyed = version == 13 && event["kind"] == "capture" && changed;
                assert_eq!(reservoirs::has(&current, cell), !destroyed, "{name} {cell}");
            }
        }
    }
}
