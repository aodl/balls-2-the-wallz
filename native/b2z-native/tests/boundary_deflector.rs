//! Shared public outputs, independent Rust execution and actual cursor recovery.
use b2z_native::{world::World, Cursor, Input};
use dtr_wire::{decode, hash, hex, unhex};
use serde_json::Value;
#[test]
fn exact_boundary_public_outputs_and_recovery() {
    let f: Value = serde_json::from_str(include_str!(
        "../../../tests/fixtures/boundary-deflector-v12.json"
    ))
    .unwrap();
    assert_eq!(
        b2z_native::deflectors_v12::identity().unwrap(),
        f["identity"]
    );
    for row in f["rows"].as_array().unwrap() {
        if let Ok(filter) = std::env::var("B2Z_BOUNDARY_VECTOR_FILTER") {
            if row["name"].as_str() != Some(filter.as_str()) {
                continue;
            }
        }
        eprintln!("boundary vector {}", row["name"]);
        let initial = unhex(row["initial_hex"].as_str().unwrap()).unwrap();
        let inputs: Vec<Input> =
            decode(&unhex(row["inputs_hex"].as_str().unwrap()).unwrap()).unwrap();
        let context: Value = decode(&unhex(row["context_hex"].as_str().unwrap()).unwrap()).unwrap();
        let mut c = Cursor::begin(&initial, inputs, &context).unwrap();
        let budget = if row["recover_each_work_unit"] == true {
            1
        } else {
            17
        };
        let mut count = 0;
        loop {
            let (_, done) = c.step(budget).unwrap();
            count += 1;
            if count % 1000 == 0 {
                eprintln!("boundary progress {} work calls {}", row["name"], count);
            }
            if budget == 1 || count % 13 == 0 {
                let b = c.snapshot().unwrap();
                c = Cursor::restore(&b, &hash(&b)).unwrap();
            }
            if done {
                break;
            }
            assert!(count < 100000, "{}", row["name"]);
        }
        c.finalize_elapsed(row["observed_ns"].as_str().unwrap().parse().unwrap())
            .unwrap();
        let out = c.result().unwrap();
        World::decode(&out.state).unwrap();
        for (kind, bytes) in [
            ("state", out.state),
            ("events", out.events),
            ("scores", out.scores),
        ] {
            assert_eq!(
                hash(&bytes),
                row["outputs"][kind]["sha256"],
                "{} {kind} hash",
                row["name"]
            );
            assert_eq!(
                hex(&bytes),
                row["outputs"][kind]["hex"],
                "{} {kind} exact bytes",
                row["name"]
            );
        }
    }
}

#[test]
fn unit_denominator_matches_reduction_and_keeps_trajectory_bounds() {
    use b2z_native::deflector_boundary::Trajectory;
    const LIMIT: i64 = 6_553_600_000_000_000_000;
    for (x, y) in [(0, 0), (-17, 23), (LIMIT, -LIMIT), (0, LIMIT)] {
        let make = |scale: i128| {
            Trajectory::new(
                (i128::from(x) * scale).into(),
                (i128::from(y) * scale).into(),
                scale.into(),
                22627,
                -22627,
            )
        };
        let plain = make(1).unwrap();
        assert_eq!(plain.den, 1);
        assert_eq!(plain, make(65536).unwrap());
    }
    for (x, y, vx, vy) in [
        (LIMIT + 1, 0, 1, 0),
        (0, -LIMIT - 1, 1, 0),
        (0, 0, 0, 0),
        (0, 0, 65537, 0),
    ] {
        assert!(Trajectory::new(x.into(), y.into(), 1.into(), vx, vy).is_err());
    }
}

#[test]
fn first_wall_agrees_with_independently_reduced_axis_times() {
    use b2z_native::{
        geometry::next_crossing_rational,
        world::{Ball, Q},
    };
    use dtr_wire::{Int, Rat};
    use num_bigint::BigInt;
    for d in [1u32, 3, 65536] {
        for vx in [-22627i32, 0, 32000] {
            for vy in [-32000i32, 0, 22627] {
                // Start at a corner crossing at t=1 and perturb each intercept
                // by one trajectory unit. Cell (0,0) has walls at 0 and Q.
                for (a, b) in [(0, 0), (1, 0), (-1, 0), (0, 1), (0, -1)] {
                    let origin = |v: i32, delta: i64| {
                        let wall = if v > 0 { Q } else { 0 };
                        Int(((wall - i64::from(v)) * i64::from(d) + delta).into())
                    };
                    let ball = Ball {
                        id: 1,
                        owner: 1,
                        cell: 0,
                        vx,
                        vy,
                        x0: origin(vx, a),
                        y0: origin(vy, b),
                        den: Some(Int(d.into())),
                        deflector_rearm: None,
                    };
                    let axis = |v: i32, delta: i64| {
                        let divisor = BigInt::from(v) * d;
                        (v != 0).then(|| Rat::new(&divisor - delta, divisor).unwrap())
                    };
                    let (tx, ty) = (axis(vx, a), axis(vy, b));
                    let first = tx.iter().chain(ty.iter()).min();
                    for now in [Rat::integer(0), Rat::integer(1)] {
                        let result = next_crossing_rational(&ball, 1000, &now, d);
                        match first {
                            None => assert_eq!(result.unwrap_err(), "stationary trajectory"),
                            Some(t) if t < &now => {
                                assert_eq!(result.unwrap_err(), "invalid sided trajectory")
                            }
                            Some(t) => {
                                let hit = result.unwrap();
                                assert_eq!(&hit.time, t);
                                assert_eq!(
                                    (hit.x, hit.y),
                                    (tx.as_ref() == first, ty.as_ref() == first)
                                );
                            }
                        }
                    }
                }
            }
        }
    }
}
