//! Opt-in Rules18 profiling with the pinned 13-node disposable application subnet.
use super::*;
use b2z_native::{
    playability,
    territory_v6::Territory,
    world::{self, Ball, Cannon, World},
};
use serde_json::{Value, json};

fn seed(case: &str) -> World {
    let mut world = World::decode(&bytes("B2Z_COST_WORLD")).unwrap();
    assert_eq!((world.version, world.width, world.height), (10, 1000, 1000));
    assert_eq!(world.balls.len(), 2);
    if case == "compact_bitmap" {
        // An explicitly different fixture keeps the same number of Reservoirs
        // while removing the large neutral prefix from their canonical bitmap.
        let count = world
            .reservoirs
            .as_ref()
            .unwrap()
            .bytes()
            .map(|b| (char::from(b).to_digit(16).unwrap()).count_ones() as usize)
            .sum::<usize>();
        world.reservoirs.as_mut().unwrap().clear();
        let sites = (0..world.cell_count())
            .filter(|&cell| {
                world.owner(cell) == Some(0)
                    && !world.cannons.iter().any(|c| c.cell == cell)
                    && !world.deflectors.iter().flatten().any(|d| d.cell == cell)
            })
            .take(count)
            .collect::<Vec<_>>();
        assert_eq!(sites.len(), count);
        for cell in sites {
            b2z_native::reservoirs::place(&mut world, cell).unwrap();
        }
    }
    if case == "idle" || case == "empty" {
        let elapsed = world.playability.as_ref().unwrap().elapsed_ns.clone();
        let deadline = Int(&elapsed.0 + playability::DORMANCY_GRACE_NS);
        let anchors = world
            .cannons
            .iter()
            .map(|c| (c.cell, world.owner(c.cell).unwrap()))
            .collect::<Vec<_>>();
        let owners = world.ownership.as_ref().unwrap().clone();
        world.ownership = Some(
            world::ScaledOwnership::from_32x32(vec![0; 1024], world.width, world.height).unwrap(),
        );
        for (cell, owner) in anchors {
            world.set_owner_range(cell, cell + 1, 0, owner).unwrap();
        }
        assert_ne!(world.ownership.as_ref(), Some(&owners));
        world.deflectors.as_mut().unwrap().clear();
        world.balls.clear();
        world.pending.clear();
        for life in &mut world.playability.as_mut().unwrap().lifecycle {
            life.dormant_since_ns = Some(elapsed.clone());
            life.deadline_ns = Some(deadline.clone());
        }
        if case == "empty" {
            for (cell, _) in world
                .cannons
                .iter()
                .map(|c| (c.cell, c.id))
                .collect::<Vec<_>>()
            {
                let owner = world.owner(cell).unwrap();
                world.set_owner_range(cell, cell + 1, owner, 0).unwrap();
            }
            world.cannons.clear();
            let play = world.playability.as_mut().unwrap();
            play.players.clear();
            play.territories.clear();
            play.lifecycle.clear();
            world.validate().unwrap();
        }
    }
    let (players, balls_per_player) = match case {
        "barrier" => (1, 0),
        "moderate" => (4, 3),
        "large" => (14, 6),
        _ => (0, 0),
    };
    let sites = (0..50)
        .map(|slot| (45 + slot % 10 * 55, 70 + slot / 10 * 60))
        .filter(|&(x, y)| {
            (y..y + 7).all(|r| (x..x + 12).all(|c| world.owner(r * 1000 + c) == Some(0)))
        })
        .take(players)
        .collect::<Vec<_>>();
    assert_eq!(sites.len(), players);
    for (i, (x, y)) in sites.into_iter().enumerate() {
        let s = world.playability.as_mut().unwrap();
        let player = s.next_player_id;
        let territory = s.next_territory_id;
        let cannon = world.next_cannon_id;
        let owner = AccountIdentifier::new(
            &Principal::self_authenticating([30 + i as u8; 32]),
            &DEFAULT_SUBACCOUNT,
        )
        .to_hex();
        s.next_player_id += 1;
        s.next_territory_id += 1;
        s.players.push(playability::Player {
            id: player,
            account: owner.clone(),
        });
        s.territories.push(Territory {
            id: territory,
            player,
        });
        s.lifecycle.push(playability::Lifecycle {
            cannon,
            player,
            generation: 1,
            dormant_since_ns: None,
            deadline_ns: None,
        });
        world.next_cannon_id += 1;
        world.cannons.push(Cannon {
            id: cannon,
            account: owner,
            cell: y * 1000 + x,
            heading: Some(0),
        });
        for row in y..y + 7 {
            world
                .set_owner_range(row * 1000 + x, row * 1000 + x + 12, 0, territory)
                .unwrap();
        }
        for j in 0..balls_per_player {
            let xx = x + 2 + j;
            let yy = y + 2 + j % 2;
            let time = world.time.0.to_integer();
            let q = i64::from(world::Q);
            let speed = 512i64;
            world.balls.push(Ball {
                id: world.next_ball_id,
                owner: player,
                cell: yy * 1000 + xx,
                x0: Int((xx as i64 * q + q / 2).into()),
                y0: Int((yy as i64 * q + q / 2) - time * speed),
                vx: 0,
                vy: speed as i32,
                den: Some(Int(1.into())),
                deflector_rearm: None,
            });
            world.next_ball_id += 1;
        }
        b2z_native::reservoirs::place(&mut world, (y + 6) * 1000 + x + 11).unwrap();
    }
    if case == "barrier" {
        let s = world.playability.as_mut().unwrap();
        let elapsed = s.elapsed_ns.clone();
        let life = s.lifecycle.last_mut().unwrap();
        life.dormant_since_ns = Some(elapsed.clone());
        life.deadline_ns = Some(Int(&elapsed.0 + playability::DORMANCY_GRACE_NS));
        let cell = world.cannons.last().unwrap().cell;
        let territory = world.owner(cell).unwrap();
        let x = cell % 1000;
        let y = cell / 1000;
        for row in y..y + 7 {
            let start = row * 1000 + x + usize::from(row == y);
            world
                .set_owner_range(start, row * 1000 + x + 12, territory, 0)
                .unwrap();
        }
    }
    world.validate().unwrap();
    world
}

fn seed_symbolic_population(target: u32) -> World {
    let mut world = seed("two_ball");
    let additions = target as usize - b2z_native::economy17::population(&world) as usize;
    let elapsed = world.playability.as_ref().unwrap().elapsed_ns.clone();
    let deadline = Int(&elapsed.0 + playability::DORMANCY_GRACE_NS);
    let mut accounts = world
        .cannons
        .iter()
        .map(|c| c.account.clone())
        .collect::<std::collections::BTreeSet<_>>();
    let sites = (50usize..950)
        .step_by(8)
        .flat_map(|y| (50usize..950).step_by(8).map(move |x| (x, y)))
        .filter(|&(x, y)| {
            (y - 1..=y + 1)
                .all(|row| (x - 1..=x + 1).all(|col| world.owner(row * 1000 + col) == Some(0)))
                && world.cannons.iter().all(|c| {
                    let cx = c.cell % 1000;
                    let cy = c.cell / 1000;
                    cx.abs_diff(x).max(cy.abs_diff(y)) >= 4
                })
        })
        .take(additions)
        .collect::<Vec<_>>();
    assert_eq!(
        sites.len(),
        additions,
        "isolated synthetic population sites"
    );
    // Dormant, one-tile retained Cannons count as participating accounts. The
    // grid spacing keeps this synthetic tariff fixture away from real anchors.
    for (n, (x, y)) in sites.into_iter().enumerate() {
        let mut principal_seed = [0u8; 32];
        principal_seed[..4].copy_from_slice(&(n as u32).to_le_bytes());
        principal_seed[31] = 0x20;
        let account = AccountIdentifier::new(
            &Principal::self_authenticating(principal_seed),
            &DEFAULT_SUBACCOUNT,
        )
        .to_hex();
        assert!(accounts.insert(account.clone()), "unique synthetic account");
        let state = world.playability.as_mut().unwrap();
        let player = state.next_player_id;
        let territory = state.next_territory_id;
        let cannon = world.next_cannon_id;
        state.next_player_id += 1;
        state.next_territory_id += 1;
        state.players.push(playability::Player {
            id: player,
            account: account.clone(),
        });
        state.territories.push(Territory {
            id: territory,
            player,
        });
        state.lifecycle.push(playability::Lifecycle {
            cannon,
            player,
            generation: 1,
            dormant_since_ns: Some(elapsed.clone()),
            deadline_ns: Some(deadline.clone()),
        });
        world.next_cannon_id += 1;
        world.cannons.push(Cannon {
            id: cannon,
            account,
            cell: y * 1000 + x,
            heading: Some(0),
        });
        world
            .set_owner_range(y * 1000 + x, y * 1000 + x + 1, 0, territory)
            .unwrap();
    }
    assert_eq!(b2z_native::economy17::population(&world), target);
    world.validate().unwrap();
    world
}

fn profile(pic: &PocketIc, id: Principal, instrumented: bool) -> Option<Value> {
    instrumented.then(|| {
        let value: String = get_query(pic, id, "test_cost_profile", encode_args(()).unwrap());
        serde_json::from_str(&value).unwrap()
    })
}

fn runtime(pic: &PocketIc, id: Principal) -> Value {
    playability_profile::metric_values(pic, id)
}

fn advance(pic: &PocketIc, millis: u64) {
    pic.advance_time(Duration::from_millis(millis));
    for _ in 0..4 {
        pic.tick();
    }
}

fn pause(pic: &PocketIc, id: Principal) {
    get_result::<Status>(pic, id, "pause_autonomous", encode_args(()).unwrap());
}

#[derive(CandidType, Deserialize)]
struct ObservationBundle {
    observation: Observation,
    artifacts: Vec<Vec<u8>>,
}

fn capture(pic: &PocketIc, id: Principal, out: &Path, ordinal: u64) -> (Observation, Publication) {
    let bundle: ObservationBundle =
        get_query(pic, id, "observation_bundle", encode_args(()).unwrap());
    let obs = bundle.observation;
    let p: Publication = decode(&obs.publication).unwrap();
    let virtual_ns = pic.get_time().as_nanos_since_unix_epoch();
    let wall = std::time::UNIX_EPOCH.elapsed().unwrap();
    // Agent::verify compares with real wall time. Translate the disposable
    // clock offset here and check the signed timestamp against consensus below.
    let expiry = wall.saturating_sub(Duration::from_nanos(virtual_ns)) + Duration::from_secs(120);
    let agent = ic_agent::Agent::builder()
        .with_url("http://127.0.0.1:1")
        .with_ingress_expiry(expiry)
        .build()
        .unwrap();
    agent.set_root_key(pic.root_key().unwrap());
    let cert: ic_agent::Certificate =
        serde_cbor::from_slice(obs.certificate.as_ref().unwrap()).unwrap();
    agent.verify(&cert, id).unwrap();
    let certified_time =
        leb128::read::unsigned(&mut ic_agent::lookup_value(&cert, [b"time".as_slice()]).unwrap())
            .unwrap();
    assert!(virtual_ns.abs_diff(certified_time) < 1_000_000_000);
    let certified = ic_agent::lookup_value(
        &cert,
        [
            b"canister".as_slice(),
            id.as_slice(),
            b"certified_data".as_slice(),
        ],
    )
    .unwrap();
    let mut expected = unhex(&dtr_wire::hash(&obs.publication)).unwrap();
    if let Some(record) = &obs.operational_burn {
        let mut envelope = b"B2Z-CERTIFIED-OPERATIONAL-01".to_vec();
        envelope.extend(&expected);
        envelope.extend(unhex(&dtr_wire::hash(record)).unwrap());
        expected = unhex(&dtr_wire::hash(&envelope)).unwrap();
    }
    assert_eq!(certified, expected);
    std::fs::write(
        out.join(format!("{ordinal}-publication.bin")),
        &obs.publication,
    )
    .unwrap();
    assert_eq!(p.artifacts.len(), bundle.artifacts.len());
    for (descriptor, body) in p.artifacts.iter().zip(&bundle.artifacts) {
        assert_eq!(body.len(), descriptor.length);
        assert_eq!(dtr_wire::hash(body), descriptor.sha256);
        assert_eq!(
            body.chunks(p.chunk_bytes)
                .map(dtr_wire::hash)
                .collect::<Vec<_>>(),
            descriptor.chunks
        );
        std::fs::write(out.join(format!("{ordinal}-{}.bin", descriptor.kind)), body).unwrap();
    }
    (obs, p)
}

fn capture_retained(
    pic: &PocketIc,
    id: Principal,
    out: &Path,
    segment: u64,
    ordinal: u64,
) -> Publication {
    let raw: Vec<u8> = get_query(
        pic,
        id,
        "retained_publication",
        candid::encode_one(segment).unwrap(),
    );
    let publication: Publication = decode(&raw).unwrap();
    assert_eq!(
        publication.head.segment_id.as_ref().unwrap(),
        &Int(segment.into())
    );
    std::fs::write(out.join(format!("{ordinal}-publication.bin")), &raw).unwrap();
    let artifacts: Vec<Vec<u8>> = get_query(
        pic,
        id,
        "artifact_bundle",
        encode_args((segment, dtr_wire::hash(&raw))).unwrap(),
    );
    assert_eq!(artifacts.len(), publication.artifacts.len());
    for (descriptor, body) in publication.artifacts.iter().zip(artifacts) {
        assert_eq!(body.len(), descriptor.length);
        assert_eq!(dtr_wire::hash(&body), descriptor.sha256);
        std::fs::write(out.join(format!("{ordinal}-{}.bin", descriptor.kind)), body).unwrap();
    }
    publication
}

fn replay(out: &Path, checkpoints: u64, inputs: &[b2z_native::Input]) {
    for number in 1..=checkpoints {
        let artifact = |n, kind| std::fs::read(out.join(format!("{n}-{kind}.bin"))).unwrap();
        let publication: Publication = decode(&artifact(number, "publication")).unwrap();
        let seal = publication.head.seal.as_ref().unwrap();
        assert_eq!(seal.input_count as usize, inputs.len());
        let records = inputs
            .iter()
            .map(|input| dtr_host::Input {
                position: input.position.clone(),
                payload_hex: input.payload_hex.clone(),
            })
            .collect::<Vec<_>>();
        let source = |n: &Int| n.0.to_string().parse().unwrap();
        assert_eq!(
            dtr_host::input_root(
                &records,
                source(&seal.source_from),
                source(&seal.source_to_exclusive)
            )
            .unwrap(),
            seal.input_root
        );
        assert_eq!(&seal.logical_end.0 - &seal.logical_start.0, 1u32.into());
        let mut cursor = b2z_native::Cursor::begin(
            &artifact(number - 1, "state"),
            inputs.to_vec(),
            &serde_json::to_value(seal).unwrap(),
        )
        .unwrap();
        while !cursor.step(101).unwrap().1 {}
        let event_bytes = artifact(number, "events");
        let audit: Value = decode(&event_bytes).unwrap();
        let observed = audit["events"]
            .as_array()
            .unwrap()
            .iter()
            .find_map(|event| event["observed_ns"]["$integer"].as_str())
            .unwrap()
            .parse()
            .unwrap();
        cursor.finalize_elapsed(observed).unwrap();
        let result = cursor.result().unwrap();
        assert_eq!(result.events, event_bytes);
        assert_eq!(result.scores, artifact(number, "scores"));
        assert_eq!(result.state, artifact(number, "state"));
    }
}

fn commit_fixture_interval(pic: &PocketIc, id: Principal, logical_end: Int) {
    #[derive(CandidType, Deserialize)]
    struct Work {
        ready_manifest: Option<String>,
    }
    let apply = |action: Action| {
        let revision = status(pic, id).revision;
        get_result::<Status>(
            pic,
            id,
            "test_apply",
            encode_args((revision, dtr_wire::encode(&action).unwrap())).unwrap(),
        );
    };
    apply(Action::Seal { logical_end });
    for _ in 0..32 {
        let work: Work = get_query(pic, id, "controller_work", encode_args(()).unwrap());
        if let Some(manifest_hash) = work.ready_manifest {
            apply(Action::Publish { manifest_hash });
            return;
        }
        apply(Action::Step { budget: 512 });
    }
    panic!("fixture predecessor did not finish");
}

struct CompactBrowser {
    live: PocketIc,
    child: OwnedBrowser,
    out: PathBuf,
    old_head: u64,
}

impl CompactBrowser {
    fn start(
        pic: &PocketIc,
        id: Principal,
        ledger: Principal,
        out: &Path,
        old_head: u64,
        python: std::ffi::OsString,
    ) -> Self {
        let wall = pocket_ic::Time::from(std::time::SystemTime::now());
        if wall > pic.get_time() {
            pic.set_time(wall);
        }
        let out = out.join("browser");
        std::fs::create_dir_all(&out).unwrap();
        let config = json!({
            "network":"pocketic-local","canister_id":id.to_text(),"ledger":ledger.to_text(),
            "index":status(pic,id).source.index.to_text(),"recipient":source::receiving_account(id,0).to_hex(),
            "root_key_hex":hex(&pic.root_key().unwrap()),
        });
        std::fs::write(out.join("metadata.json"), b"{}").unwrap();
        std::fs::write(out.join("root-key.der"), pic.root_key().unwrap()).unwrap();
        let config_path = out.join("configuration.json");
        std::fs::write(&config_path, serde_json::to_vec(&config).unwrap()).unwrap();
        let mut live =
            PocketIc::new_from_existing_instance(pic.get_server_url(), pic.instance_id(), None);
        let gateway = live.make_live(None);
        let log = std::fs::File::create(out.join("browser.log")).unwrap();
        let child = OwnedBrowser(
            std::process::Command::new(python)
                .current_dir(Path::new(env!("CARGO_MANIFEST_DIR")).join("../.."))
                .args([
                    "-B",
                    "tools/verify_s14_deployment.py",
                    "--compact-reservoir-scene-only",
                    "--configuration",
                ])
                .arg(config_path)
                .arg("--gateway")
                .arg(gateway.as_str())
                .arg("--output")
                .arg(&out)
                .stdout(log.try_clone().unwrap())
                .stderr(log)
                .spawn()
                .unwrap(),
        );
        let mut browser = Self {
            live,
            child,
            out,
            old_head,
        };
        browser.wait_marker("compact-browser-ready", 100);
        let held_head = std::fs::read_to_string(browser.out.join("compact-browser-ready"))
            .unwrap()
            .parse::<u64>()
            .unwrap();
        assert!(held_head >= old_head);
        browser.old_head = held_head;
        browser
    }

    fn wait_marker(&mut self, marker: &str, seconds: u64) {
        let until = std::time::Instant::now() + Duration::from_secs(seconds);
        loop {
            assert!(
                self.child.0.try_wait().unwrap().is_none(),
                "browser exited early: {}",
                self.out.display()
            );
            if self.out.join(marker).is_file() {
                return;
            }
            assert!(
                std::time::Instant::now() < until,
                "browser did not reach {marker}: {}",
                self.out.display()
            );
            std::thread::sleep(Duration::from_millis(100));
        }
    }

    fn finish(mut self, pic: &PocketIc, id: Principal) {
        self.wait_marker("compact-browser-transition-seen", 75);
        let operator = Principal::self_authenticating([38; 32]);
        super::dev_speed_installed::bind(pic, id, Some(operator));
        playability_installed::configuration(pic, id, 512);
        super::dev_speed_installed::switch(pic, id, operator, true, Some(75)).unwrap();
        let needed = self.old_head + 1;
        let until = std::time::Instant::now() + Duration::from_secs(70);
        let head = loop {
            let (_, p) = observe(pic, id);
            let head: u64 = p.head.segment_id.unwrap().0.to_string().parse().unwrap();
            if head >= self.old_head + 17 {
                let raw = pic
                    .query_call(
                        id,
                        controller(),
                        "retained_publication",
                        candid::encode_one(needed).unwrap(),
                    )
                    .unwrap();
                let retained = decode_one::<Result<Vec<u8>, String>>(&raw).unwrap();
                if retained.as_ref().err().map(String::as_str)
                    == Some("publication unavailable: snapshot resync required")
                {
                    break head;
                }
            }
            assert!(
                std::time::Instant::now() < until,
                "retention gap was not created"
            );
            std::thread::sleep(Duration::from_millis(250));
        };
        super::dev_speed_installed::switch(pic, id, operator, false, None).unwrap();
        pause(pic, id);
        std::fs::write(
            self.out.join("compact-browser-gap"),
            json!({"first_needed": needed, "latest": head, "evicted": true}).to_string(),
        )
        .unwrap();
        let until = std::time::Instant::now() + Duration::from_secs(70);
        loop {
            if let Some(exit) = self.child.0.try_wait().unwrap() {
                assert!(
                    exit.success(),
                    "browser qualification: {}",
                    self.out.display()
                );
                break;
            }
            assert!(
                std::time::Instant::now() < until,
                "browser reconnect exceeded deadline"
            );
            std::thread::sleep(Duration::from_millis(100));
        }
        let report: Value =
            serde_json::from_slice(&std::fs::read(self.out.join("results.json")).unwrap()).unwrap();
        assert_eq!(report["status"], "PASS");
        self.live.stop_live();
    }
}

fn upgrade_during_recovery(
    pic: &PocketIc,
    id: Principal,
    module: &[u8],
) -> Result<(), pocket_ic::RejectResponse> {
    let mut retries = 4;
    loop {
        let result = pic.upgrade_canister(
            id,
            module.to_vec(),
            encode_args(()).unwrap(),
            Some(controller()),
        );
        if retries == 0
            || !result.as_ref().is_err_and(|error| {
                error.error_code == pocket_ic::ErrorCode::CanisterInstallCodeRateLimited
            })
        {
            return result;
        }
        // The disposable replica enforces the install limit. Let it recover
        // before the next install while the authoritative game stays paused.
        for _ in 0..20 {
            tick(pic);
        }
        retries -= 1;
    }
}

fn compact_cutover(
    pic: &PocketIc,
    id: Principal,
    ledger: Principal,
    env: &std::path::Path,
    out: &Path,
) -> Value {
    let world = arena_world(pic, id);
    commit_fixture_interval(pic, id, Int(world.time.0.to_integer() + 1));
    let mut audit = out.to_path_buf();
    audit.push("cutover");
    let before_module = audit.join("before-module");
    std::fs::create_dir_all(&before_module).unwrap();
    let (old_obs, old_pub) = capture(pic, id, &before_module, 0);
    let old_segment: u64 = old_pub
        .head
        .segment_id
        .as_ref()
        .unwrap()
        .0
        .to_string()
        .parse()
        .unwrap();
    let before_upgrade = pic.cycle_balance(id);
    let module = std::fs::read(env).unwrap();
    let predecessor =
        std::env::var_os("B2Z_COST_ROLLBACK_WASM").map(|path| std::fs::read(path).unwrap());
    pic.upgrade_canister(
        id,
        module.clone(),
        encode_args(()).unwrap(),
        Some(controller()),
    )
    .unwrap();
    let after_upgrade = pic.cycle_balance(id);
    // A pending callback refund can put the measured end above the start.
    // This bracket records net balance movement, not isolated install cost.
    let upgrade_cycles = Int(before_upgrade.into()).0 - Int(after_upgrade.into()).0;
    assert_eq!(observe(pic, id).0.publication, old_obs.publication);
    if let Some(prior) = &predecessor {
        upgrade_during_recovery(pic, id, prior).unwrap();
        assert_eq!(observe(pic, id).0.publication, old_obs.publication);
        upgrade_during_recovery(pic, id, &module).unwrap();
        assert_eq!(observe(pic, id).0.publication, old_obs.publication);
    }
    playability_installed::configuration(pic, id, 512);
    pause(pic, id);
    for _ in 0..10 {
        advance(pic, 250);
    }
    if predecessor.is_some() {
        let before = pic.cycle_balance(id);
        get_result::<Status>(
            pic,
            id,
            "test_liquid_budget",
            candid::encode_one(900_000_000_000u64).unwrap(),
        );
        let result = pic
            .update_call(
                id,
                controller(),
                "prepare_compact_reservoir_transition",
                encode_args(()).unwrap(),
            )
            .unwrap();
        assert_eq!(
            decode_one::<Result<Vec<u8>, String>>(&result)
                .unwrap()
                .unwrap_err(),
            "resource protection forbids Rules19 cutover"
        );
        assert_eq!(observe(pic, id).0.publication, old_obs.publication);
        pic.add_cycles(id, before - pic.cycle_balance(id));

        let index = status(pic, id).source.index;
        pic.stop_canister(index, Some(controller())).unwrap();
        playability_installed::prepare(pic, id, "prepare_compact_reservoir_transition");
        for _ in 0..5 {
            tick(pic);
        }
        let result = pic
            .update_call(
                id,
                controller(),
                "commit_compact_reservoir_transition",
                candid::encode_one(dtr_wire::hash(&old_obs.publication)).unwrap(),
            )
            .unwrap();
        assert!(
            decode_one::<Result<Vec<u8>, String>>(&result)
                .unwrap()
                .is_err()
        );
        assert_eq!(observe(pic, id).0.publication, old_obs.publication);
        pic.start_canister(index, Some(controller())).unwrap();
    }
    let browser = std::env::var_os("B2Z_COST_BROWSER_PYTHON")
        .map(|python| CompactBrowser::start(pic, id, ledger, out, old_segment, python));
    let before_cutover = pic.cycle_balance(id);
    // Live browser startup aligns the fixture with wall time. A UTC day
    // rollover can publish additional Rules18 maintenance before the fence.
    let mut ready = None;
    super::war_cry_installed::transition_with_predecessor(pic, id, "compact_reservoir", || {
        ready = Some(capture(pic, id, &audit, 0));
    });
    let (ready_obs, ready_pub) = ready.unwrap();
    let after_cutover = pic.cycle_balance(id);
    let cutover_cycles = Int(before_cutover.into()).0 - Int(after_cutover.into()).0;
    let (new_obs, new_pub) = capture(pic, id, &audit, 1);
    let legacy = World::decode(&std::fs::read(audit.join("0-state.bin")).unwrap()).unwrap();
    let actual = arena_world(pic, id);
    assert_eq!(
        actual,
        b2z_native::reservoirs::migrate_compact(legacy.clone()).unwrap()
    );
    let retained: Vec<u8> = get_query(
        pic,
        id,
        "retained_publication",
        candid::encode_one(old_segment).unwrap(),
    );
    assert_eq!(retained, old_obs.publication);
    let retained_artifacts: Vec<Vec<u8>> = get_query(
        pic,
        id,
        "artifact_bundle",
        encode_args((old_segment, dtr_wire::hash(&old_obs.publication))).unwrap(),
    );
    for (artifact, name) in retained_artifacts.iter().zip(["state", "events", "scores"]) {
        assert_eq!(
            artifact,
            &std::fs::read(before_module.join(format!("0-{name}.bin"))).unwrap()
        );
    }
    let ready_segment = ready_pub.head.segment_id.as_ref().unwrap();
    let ready_hash = dtr_wire::hash(&ready_obs.publication);
    let retained_ready: Vec<Vec<u8>> = get_query(
        pic,
        id,
        "artifact_bundle",
        encode_args((
            ready_segment.0.to_string().parse::<u64>().unwrap(),
            &ready_hash,
        ))
        .unwrap(),
    );
    for (artifact, name) in retained_ready.iter().zip(["state", "events", "scores"]) {
        assert_eq!(
            artifact,
            &std::fs::read(audit.join(format!("0-{name}.bin"))).unwrap()
        );
    }
    assert_eq!(new_pub.head.logical_end, ready_pub.head.logical_end);
    assert_eq!(
        new_pub.head.source_to_exclusive,
        old_pub.head.source_to_exclusive
    );
    if let Some(prior) = &predecessor {
        let expected = pic
            .canister_status(id, Some(controller()))
            .unwrap()
            .module_hash;
        let rejected = upgrade_during_recovery(pic, id, prior).unwrap_err();
        assert!(
            rejected
                .reject_message
                .contains("compact_reservoir_transition"),
            "{rejected:?}"
        );
        assert_eq!(
            pic.canister_status(id, Some(controller()))
                .unwrap()
                .module_hash,
            expected
        );
        assert_eq!(observe(pic, id).0.publication, new_obs.publication);
    }
    let report = json!({
        "old_state_hash":ready_pub.head.state_hash,"new_state_hash":new_pub.head.state_hash,
        "old_publication_hash":ready_hash,"new_publication_hash":dtr_wire::hash(&new_obs.publication),
        "old_state_bytes":legacy.encode().unwrap().len(),"new_state_bytes":actual.encode().unwrap().len(),
        "old_ranges":legacy.reservoirs.as_ref().unwrap().len(),"new_ranges":actual.reservoir_ranges,
        "upgrade_cycles":upgrade_cycles.to_string(),"cutover_cycles":cutover_cycles.to_string(),
        "upgrade_balance_before":before_upgrade.to_string(),"upgrade_balance_after":after_upgrade.to_string(),
        "cutover_balance_before":before_cutover.to_string(),"cutover_balance_after":after_cutover.to_string(),
        "source_cursor":old_pub.head.source_to_exclusive,"rollback_rehearsed":predecessor.is_some(),
    });
    std::fs::write(
        audit.join("ranges.json"),
        serde_json::to_vec_pretty(&report).unwrap(),
    )
    .unwrap();
    if let Some(browser) = browser {
        browser.finish(pic, id);
    }
    report
}

#[test]
#[ignore = "explicit disposable Rules18 cost matrix; requires exact seed and profiling Wasm"]
fn rules18_cost_matrix() {
    assert_ne!(std::env::var("B2Z_PROFILE_FIDUCIARY").as_deref(), Ok("1"));
    let case = std::env::var("B2Z_COST_CASE").unwrap();
    let initial = seed(&case);
    let out = PathBuf::from(std::env::var("S14_DEPLOYMENT_OUTPUT").unwrap());
    std::fs::create_dir_all(&out).unwrap();
    let setup = bytes("B2Z_COST_PROFILE_WASM");
    let measured =
        std::env::var_os("B2Z_COST_MEASURE_WASM").map(|path| std::fs::read(path).unwrap());
    let compact = std::env::var_os("B2Z_COST_COMPACT_WASM").map(PathBuf::from);
    let configured = compact.as_ref().map(|path| std::fs::read(path).unwrap());
    let instrumented = measured.is_none() || std::env::var_os("B2Z_COST_PROFILE_ACTIVE").is_some();
    let module_hash = dtr_wire::hash(
        measured
            .as_deref()
            .or(configured.as_deref())
            .unwrap_or(&setup),
    );
    let (pic, id, ledger, payer) = arena_setup_world(setup, initial.encode().unwrap());
    assert_eq!(arena_world(&pic, id).version, 10);
    let protected = case.starts_with("protected");
    let protected_retained = case == "protected_retained";
    let background = protected || case == "idle";
    let target_liquid = if protected && !protected_retained {
        900_000_000_000
    } else {
        7_000_000_000_000u64
    };
    if compact.is_some() {
        get_result::<Status>(
            &pic,
            id,
            "test_liquid_budget",
            candid::encode_one(7_000_000_000_000u64).unwrap(),
        );
    }
    let cutover = compact
        .as_deref()
        .map(|path| compact_cutover(&pic, id, ledger, path, &out));
    let genesis = arena_world(&pic, id);
    if std::env::var_os("B2Z_COST_BROWSER_PYTHON").is_none() {
        get_result::<Status>(
            &pic,
            id,
            "test_liquid_budget",
            candid::encode_one(target_liquid).unwrap(),
        );
    }
    if let Some(measured) = measured {
        pic.upgrade_canister(id, measured, encode_args(()).unwrap(), Some(controller()))
            .unwrap();
        assert_eq!(arena_world(&pic, id), genesis);
    }
    if case == "protected_no_index" {
        get_result::<()>(
            &pic,
            id,
            "test_source_interval",
            candid::encode_one(0u64).unwrap(),
        );
    }
    if case == "protected_no_treasury" {
        playability_installed::funding_paused(&pic, id, true);
    } else {
        playability_installed::funding_paused(&pic, id, false);
    }
    if case != "payment" {
        playability_installed::configuration(&pic, id, 512);
    }
    if case == "protected_paused" {
        pause(&pic, id);
    }
    let tier = if protected {
        "ReserveProtection"
    } else {
        "Survival"
    };
    assert_eq!(
        status(&pic, id).run.pace.unwrap().mode,
        if protected_retained { "Survival" } else { tier }
    );
    // Drain init/start scans. Active fixtures get two completed publications
    // before measuring so slot allocation and genesis startup stay distinguishable.
    let warm_target = status(&pic, id).run.completed_segments
        + if case == "retained" || protected_retained {
            17
        } else if background || case == "payment" {
            0
        } else {
            2
        };
    for _ in 0..(80 + warm_target * 48) {
        advance(&pic, 250);
        let s = status(&pic, id);
        assert!(s.run.last_error.is_none(), "{:?}", s.run.last_error);
        if s.run.completed_segments >= warm_target
            && !s.source.scan_in_flight
            && !s.source.reconciliation_requested
        {
            break;
        }
    }
    assert_eq!(status(&pic, id).run.completed_segments, warm_target);
    if protected_retained {
        get_result::<Status>(
            &pic,
            id,
            "test_liquid_budget",
            candid::encode_one(900_000_000_000u64).unwrap(),
        );
        assert_eq!(status(&pic, id).run.pace.unwrap().mode, tier);
    }
    capture(&pic, id, &out, 0);
    let before = status(&pic, id);
    let started = pic.get_time().as_nanos_since_unix_epoch();
    let balance = pic.cycle_balance(id);
    let before_profile = profile(&pic, id, instrumented);
    let before_driver = runtime(&pic, id);
    let mut admission = None;
    let mut payment_position = None;
    if case == "payment" {
        let position = transfer_text(&pic, ledger, payer, id, 100_000_000, b"NEW 0 1");
        payment_position = Some(position);
        for _ in 0..90 {
            advance(&pic, 1_000);
            if status(&pic, id).source.admitted_to_exclusive > position {
                break;
            }
        }
        let admitted = status(&pic, id);
        assert!(
            admitted.source.admitted_to_exclusive > position,
            "{:?}",
            admitted.source.last_error
        );
        assert_eq!(
            admitted.run.completed_segments,
            before.run.completed_segments
        );
        admission = Some(json!({
            "position": position, "cursor": admitted.source.admitted_to_exclusive,
            "cycles_through_admission": (balance - pic.cycle_balance(id)).to_string(),
            "profile": profile(&pic, id, instrumented),
        }));
        playability_installed::configuration(&pic, id, 512);
    }

    let checkpoints = if background {
        0
    } else if case == "payment" {
        1
    } else {
        4
    };
    let mut consecutive = Vec::new();
    if background {
        for _ in 0..30 {
            advance(&pic, 30_000);
        }
    } else {
        let mut previous = before.run.completed_segments;
        for _ in 0..420 {
            advance(&pic, 250);
            let s = status(&pic, id);
            assert!(s.run.last_error.is_none(), "{:?}", s.run.last_error);
            if s.run.completed_segments > previous {
                assert_eq!(s.run.completed_segments, previous + 1);
                let (obs, p) = capture(
                    &pic,
                    id,
                    &out,
                    s.run.completed_segments - before.run.completed_segments,
                );
                consecutive.push(json!({
                    "publication": dtr_wire::hash(&obs.publication), "artifacts": p.artifacts,
                    "work": s.run.last_segment_work.unwrap(), "driver_callbacks": s.run.callback_count - before.run.callback_count,
                }));
                previous = s.run.completed_segments;
            }
            if previous == before.run.completed_segments + checkpoints {
                break;
            }
        }
    }
    let elapsed_ns = pic.get_time().as_nanos_since_unix_epoch() - started;
    let after = status(&pic, id);
    let pace = after.run.pace.as_ref().unwrap();
    assert_eq!(pace.mode, tier);
    assert_eq!(pace.admission_open, !protected);
    let remaining = pic.cycle_balance(id);
    let management = pic.canister_status(id, Some(controller())).unwrap();
    let after_profile = profile(&pic, id, instrumented);
    let after_driver = runtime(&pic, id);
    assert_eq!(
        after.run.completed_segments - before.run.completed_segments,
        checkpoints
    );
    assert!(
        after.source.last_error.is_none(),
        "{:?}",
        after.source.last_error
    );
    let mut inputs = Vec::new();
    if let Some(position) = payment_position {
        let events: Value =
            serde_json::from_slice(&std::fs::read(out.join("1-events.bin")).unwrap()).unwrap();
        assert!(
            events["receipts"]
                .as_array()
                .unwrap()
                .iter()
                .any(|receipt| receipt["reason"] == "ACCEPTED"),
            "{events}"
        );
        let expected = BTreeMap::from([(position, ("ACCEPTED".into(), 0, None))]);
        let rows = super::delegation_installed::official_inputs(&pic, id, &expected);
        inputs = rows
            .into_iter()
            .map(|(payment, _)| b2z_native::Input {
                position: Int(payment.position.into()),
                payload_hex: hex(&payment.encode().unwrap()),
            })
            .collect();
    }
    replay(&out, checkpoints, &inputs);
    if compact.is_some() {
        std::fs::write(
            out.join("replay-inputs.bin"),
            dtr_wire::encode(&inputs).unwrap(),
        )
        .unwrap();
        let verify = Path::new(env!("CARGO_MANIFEST_DIR"))
            .join("../../tools/verify_compact_cost_replay.mjs");
        assert!(
            std::process::Command::new("node")
                .arg(verify)
                .arg(&out)
                .arg(checkpoints.to_string())
                .status()
                .unwrap()
                .success()
        );
    }
    let world = arena_world(&pic, id);
    let result = json!({
        "case":case,"module_sha256":module_hash,"instrumented":instrumented,
        "seed_world_sha256":dtr_wire::hash(&genesis.encode().unwrap()),"state_bytes":genesis.encode().unwrap().len(),
        "reservoir_bitmap_bytes":genesis.reservoirs.as_ref().map_or(0, String::len),
        "reservoir_range_bytes":genesis.reservoir_ranges.as_ref().map(|ranges| dtr_wire::encode(ranges).unwrap().len()),
        "world_version":genesis.version,"cutover":cutover,
        "cannons_before":genesis.cannons.len(),"balls_before":genesis.balls.len(),
        "players_before":genesis.playability.as_ref().unwrap().players.len(),
        "balls_after":world.balls.len(),"pace":pace,"virtual_ns":elapsed_ns.to_string(),
        "work_budget":after.run.work_budget.unwrap(),"checkpoints":checkpoints,
        "replayed_checkpoints":checkpoints,
        "callbacks":after.run.callback_count-before.run.callback_count,
        "index_calls":after.source.index_calls-before.source.index_calls,
        "net_cycles":(balance-remaining).to_string(),
        "backend_memory_bytes":management.memory_size.0.to_string(),
        "reserved_cycles":management.reserved_cycles.0.to_string(),
        "management_idle_cycles_per_day":management.idle_cycles_burned_per_day.0.to_string(),
        "before_profile":before_profile,"after_profile":after_profile,
        "before_driver":before_driver,"after_driver":after_driver,
        "admission":admission,"consecutive":consecutive,
    });
    std::fs::write(
        out.join("rules18-cost.json"),
        serde_json::to_vec_pretty(&result).unwrap(),
    )
    .unwrap();
    println!(
        "RULES18 COST {case}: {checkpoints} checkpoints, {} net cycles",
        balance - remaining
    );
}

fn measure_ordinary(
    pic: &PocketIc,
    id: Principal,
    out: &Path,
    expected_period_ms: u64,
) -> Vec<u128> {
    std::fs::create_dir_all(out).unwrap();
    capture(pic, id, out, 0);
    let mut costs = Vec::new();
    for ordinal in 1..=4 {
        let before = status(pic, id);
        let started = pic.get_time().as_nanos_since_unix_epoch();
        if ordinal > 1 || expected_period_ms == 100_000 {
            advance(pic, expected_period_ms - 5_000);
            assert_eq!(
                status(pic, id).run.completed_segments,
                before.run.completed_segments
            );
        }
        let mut observed = false;
        for _ in 0..(expected_period_ms / 1000 + 8) {
            let balance = pic.cycle_balance(id);
            advance(pic, 1000);
            let next = status(pic, id);
            assert!(next.run.last_error.is_none());
            if next.run.completed_segments == before.run.completed_segments {
                continue;
            }
            assert_eq!(
                next.run.completed_segments,
                before.run.completed_segments + 1
            );
            assert_eq!(next.run.callback_count, before.run.callback_count + 1);
            let elapsed = pic.get_time().as_nanos_since_unix_epoch() - started;
            if ordinal > 1 {
                assert!(elapsed >= expected_period_ms * 1_000_000);
            }
            costs.push(balance - pic.cycle_balance(id));
            capture(pic, id, out, ordinal);
            observed = true;
            break;
        }
        assert!(observed, "ordinary checkpoint did not publish on schedule");
    }
    replay(out, 4, &[]);
    costs
}

#[test]
#[ignore = "explicit exact Rules19 to pre-launch capped Wasm rehearsal"]
fn prelaunch_trickle_rules19() {
    use super::dev_speed_installed as speed;

    let out = PathBuf::from(std::env::var_os("S14_DEPLOYMENT_OUTPUT").unwrap());
    let production = PathBuf::from(std::env::var_os("B2Z_COST_COMPACT_WASM").unwrap());
    let prior = std::fs::read(&production).unwrap();
    assert_eq!(
        dtr_wire::hash(&prior),
        "b258ec234b9abd7db9e7b170c14e432b4d1ef2d9b2545632bddb58668a6095de"
    );
    let candidate = bytes("B2Z_COST_MEASURE_WASM");
    let (pic, id, ledger, payer) = arena_setup_world(
        bytes("B2Z_COST_PROFILE_WASM"),
        seed("two_ball").encode().unwrap(),
    );
    get_result::<Status>(
        &pic,
        id,
        "test_liquid_budget",
        candid::encode_one(3_750_000_000_000u64).unwrap(),
    );
    compact_cutover(&pic, id, ledger, &production, &out);
    playability_installed::configuration(&pic, id, 512);

    let prior_paid = arena_world(&pic, id).received_e8s;
    let payment = transfer_text(&pic, ledger, payer, id, 1_000_000, b"RESERVOIR 998000");
    for _ in 0..180 {
        advance(&pic, 1000);
        if status(&pic, id).source.admitted_to_exclusive > payment && transition_drained(&pic, id) {
            break;
        }
    }
    assert!(status(&pic, id).source.admitted_to_exclusive > payment);
    assert_eq!(
        arena_world(&pic, id).received_e8s.0,
        &prior_paid.0 + 1_000_000u64
    );
    assert_eq!(arena_world(&pic, id).balls.len(), 2);
    assert_eq!(status(&pic, id).run.pace.unwrap().mode, "Lifeline");
    let baseline = measure_ordinary(&pic, id, &out.join("uncapped"), 20_000);
    pause(&pic, id);

    let head = observe(&pic, id).0.publication;
    let financial = funding_tests::preserved_finance(&pic, id);
    let history = retained_bytes(&pic, id);
    let cursor = status(&pic, id).source.admitted_to_exclusive;
    let before = pic.cycle_balance(id);
    upgrade_during_recovery(&pic, id, &candidate).unwrap();
    let upgrade_cycles = before - pic.cycle_balance(id);
    assert_eq!(observe(&pic, id).0.publication, head);
    assert_eq!(retained_bytes(&pic, id), history);
    assert_eq!(funding_tests::preserved_finance(&pic, id), financial);
    assert_eq!(status(&pic, id).source.admitted_to_exclusive, cursor);
    assert!(!status(&pic, id).run.running);

    let operator = Principal::self_authenticating([38; 32]);
    let read =
        || get_query::<speed::DevSpeed>(&pic, id, "dev_simulation_speed", encode_args(()).unwrap());
    assert_eq!(read().adaptive_tier, "Lifeline");
    let capped = status(&pic, id).run.pace.unwrap();
    assert_eq!(
        (capped.mode.as_str(), capped.supported_milli),
        ("Trickle", 10)
    );
    assert!(capped.admission_open);
    playability_installed::configuration(&pic, id, 512);
    assert!(!read().can_start);
    assert_eq!(read().effective_milli, Some(10));
    assert!(speed::switch(&pic, id, controller(), true, None).is_err());
    speed::bind(&pic, id, Some(operator));
    assert!(speed::switch(&pic, id, payer, true, None).is_err());
    let capped_cost = measure_ordinary(&pic, id, &out.join("capped"), 100_000);
    std::fs::write(out.join("capped/replay-inputs.bin"), b"[]").unwrap();
    assert!(
        std::process::Command::new("node")
            .current_dir(Path::new(env!("CARGO_MANIFEST_DIR")).join("../.."))
            .arg("tools/verify_compact_cost_replay.mjs")
            .arg(out.join("capped"))
            .arg("4")
            .arg(out.join("cutover"))
            .status()
            .unwrap()
            .success()
    );
    // The minimum observed checkpoint debit excludes a coincident source poll.
    let baseline_cost = *baseline.iter().min().unwrap();
    let adjusted_cost = *capped_cost.iter().min().unwrap();
    assert!(
        adjusted_cost <= baseline_cost * 105 / 100,
        "{baseline:?} versus {capped_cost:?}"
    );

    let count = status(&pic, id).run.completed_segments;
    advance(&pic, 45_000);
    pic.add_cycles(id, 2_000_000_000_000);
    advance(&pic, 45_000);
    assert_eq!(read().adaptive_tier, "Survival");
    assert_eq!(status(&pic, id).run.completed_segments, count);
    advance(&pic, 10_000);
    assert_eq!(status(&pic, id).run.completed_segments, count + 1);

    let armed = speed::switch(&pic, id, operator, true, None).unwrap();
    assert_eq!(armed.remaining_seconds, 120);
    assert_eq!(status(&pic, id).run.pace.unwrap().supported_milli, 1000);
    let fast_start = status(&pic, id).run.completed_segments;
    advance(&pic, 1100);
    assert!(status(&pic, id).run.completed_segments > fast_start);
    advance(&pic, 120_000);
    assert_eq!(read().mode, "Adaptive");
    assert_eq!(read().last_stop.as_deref(), Some("window-expired"));
    assert_eq!(status(&pic, id).run.pace.unwrap().supported_milli, 10);
    speed::switch(&pic, id, operator, true, None).unwrap();
    advance(&pic, 1100);
    let last_fast = status(&pic, id).run.completed_segments;
    assert_eq!(
        speed::switch(&pic, id, operator, false, None)
            .unwrap()
            .last_stop
            .as_deref(),
        Some("manual")
    );
    assert_eq!(status(&pic, id).run.pace.unwrap().supported_milli, 10);
    advance(&pic, 90_000);
    assert_eq!(status(&pic, id).run.completed_segments, last_fast);

    speed::switch(&pic, id, operator, true, None).unwrap();
    let head = observe(&pic, id).0.publication;
    upgrade_during_recovery(&pic, id, &candidate).unwrap();
    assert_eq!(observe(&pic, id).0.publication, head);
    assert!(status(&pic, id).run.running);
    assert_eq!(read().mode, "Adaptive");
    assert!(speed::switch(&pic, id, operator, true, None).is_err());
    speed::bind(&pic, id, Some(operator));
    assert_eq!(
        speed::switch(&pic, id, operator, false, None).unwrap().mode,
        "Adaptive"
    );
    pause(&pic, id);
    let head = observe(&pic, id).0.publication;
    let before = pic.cycle_balance(id);
    upgrade_during_recovery(&pic, id, &prior).unwrap();
    let rollback_cycles = before - pic.cycle_balance(id);
    assert_eq!(observe(&pic, id).0.publication, head);
    assert!(!status(&pic, id).run.running);
    assert_eq!(status(&pic, id).source.admitted_to_exclusive, cursor);

    let probe = bytes("B2Z_PRELAUNCH_TEST_WASM");
    upgrade_during_recovery(&pic, id, &probe).unwrap();
    playability_installed::configuration(&pic, id, 512);
    speed::bind(&pic, id, Some(operator));
    speed::switch(&pic, id, operator, true, None).unwrap();
    get_result::<Status>(
        &pic,
        id,
        "test_liquid_budget",
        candid::encode_one(999_000_000_000u64).unwrap(),
    );
    let protected = status(&pic, id).run.pace.unwrap();
    assert_eq!(
        (protected.mode.as_str(), protected.supported_milli),
        ("ReserveProtection", 0)
    );
    assert!(!protected.admission_open);
    assert_eq!(read().mode, "Adaptive");
    let protected_head = observe(&pic, id).0.publication;
    advance(&pic, 105_000);
    assert_eq!(observe(&pic, id).0.publication, protected_head);
    pic.add_cycles(id, 2_800_000_000_000);
    advance(&pic, 60_000);
    assert_eq!(status(&pic, id).run.pace.unwrap().supported_milli, 10);
    pause(&pic, id);
    upgrade_during_recovery(&pic, id, &candidate).unwrap();
    verify_prelaunch_browser(&pic, id, ledger, &out);
    let release = PathBuf::from(std::env::var_os("B2Z_DEV_SPEED_FRONTEND").unwrap());
    speed::certify_frontend(&release, &out);
    std::fs::write(out.join("prelaunch.json"), serde_json::to_vec_pretty(&json!({
        "status":"PASS","exact_predecessor":dtr_wire::hash(&prior),"candidate":dtr_wire::hash(&candidate),
        "baseline_cycles":baseline,"capped_cycles":capped_cost,"baseline_checkpoint":baseline_cost,
        "capped_checkpoint":adjusted_cost,"upgrade_cycles":upgrade_cycles,"rollback_cycles":rollback_cycles,
        "payment_position":payment,"paid_cursor":cursor,"unchanged_retained_publications":history.len(),
        "independently_replayed":8,"same_id":id.to_text()
    })).unwrap()).unwrap();
}

fn verify_prelaunch_browser(pic: &PocketIc, id: Principal, ledger: Principal, out: &Path) {
    let wall = pocket_ic::Time::from(std::time::SystemTime::now());
    if wall > pic.get_time() {
        pic.set_time(wall);
    }
    playability_installed::configuration(pic, id, 512);
    let out = out.join("browser");
    std::fs::create_dir_all(&out).unwrap();
    std::fs::write(out.join("metadata.json"), b"{}").unwrap();
    std::fs::write(out.join("root-key.der"), pic.root_key().unwrap()).unwrap();
    let policy = json!({
        "network":"pocketic-local","canister_id":id.to_text(),"ledger":ledger.to_text(),
        "index":status(pic,id).source.index.to_text(),"recipient":source::receiving_account(id,0).to_hex(),
        "root_key_hex":hex(&pic.root_key().unwrap()),
    });
    let configuration = out.join("configuration.json");
    std::fs::write(&configuration, serde_json::to_vec(&policy).unwrap()).unwrap();
    let mut live =
        PocketIc::new_from_existing_instance(pic.get_server_url(), pic.instance_id(), None);
    let gateway = live.make_live(None);
    let log = std::fs::File::create(out.join("browser.log")).unwrap();
    let mut browser = OwnedBrowser(
        std::process::Command::new(std::env::var_os("B2Z_PRELAUNCH_BROWSER_PYTHON").unwrap())
            .current_dir(Path::new(env!("CARGO_MANIFEST_DIR")).join("../.."))
            .args([
                "-B",
                "tools/verify_s14_deployment.py",
                "--prelaunch-trickle-scene-only",
                "--configuration",
            ])
            .arg(configuration)
            .arg("--gateway")
            .arg(gateway.as_str())
            .arg("--output")
            .arg(&out)
            .stdout(log.try_clone().unwrap())
            .stderr(log)
            .spawn()
            .unwrap(),
    );
    let deadline = std::time::Instant::now() + Duration::from_secs(185);
    loop {
        if let Some(status) = browser.0.try_wait().unwrap() {
            assert!(
                status.success(),
                "capped Chromium evidence: {}",
                out.display()
            );
            break;
        }
        assert!(
            std::time::Instant::now() < deadline,
            "capped Chromium deadline"
        );
        std::thread::sleep(Duration::from_millis(100));
    }
    live.stop_live();
    pause(pic, id);
}

#[test]
#[ignore = "explicit Rules19 construction payment-to-presentation rehearsal"]
fn signed_rules19_construction_presentation() {
    let out = PathBuf::from(std::env::var("S14_DEPLOYMENT_OUTPUT").unwrap());
    std::fs::create_dir_all(&out).unwrap();
    let mut signer = super::delegation_installed::Signer::start(&out);
    let mut fixture = seed("moderate");
    let account = AccountIdentifier::new(&signer.owner, &DEFAULT_SUBACCOUNT).to_hex();
    let cannon = &mut fixture.cannons[2];
    let previous = std::mem::replace(&mut cannon.account, account.clone());
    let owner = fixture
        .playability
        .as_mut()
        .unwrap()
        .players
        .iter_mut()
        .find(|player| player.account == previous)
        .unwrap();
    owner.account = account.clone();
    let owner = owner.id;
    let (pic, id, ledger, _) = arena_setup_world_fee_clock_payers_options(
        bytes("B2Z_COST_PROFILE_WASM"),
        fixture.encode().unwrap(),
        10_000,
        120,
        &[signer.owner],
        true,
    );
    let compact = PathBuf::from(std::env::var("B2Z_COST_COMPACT_WASM").unwrap());
    compact_cutover(&pic, id, ledger, &compact, &out);
    upgrade_during_recovery(&pic, id, &bytes("B2Z_CONSTRUCTION_PRIOR_WASM")).unwrap();
    pause(&pic, id);
    let (_, before_publication) = capture(&pic, id, &out, 0);
    let prior = arena_world(&pic, id);
    let sites = (0..prior.cell_count())
        .filter(|&cell| prior.player_at(cell) == Some(owner))
        .filter(|&cell| {
            b2z_native::context_structures::site_reason(&prior, owner, cell, None, false, true)
                .unwrap()
                .is_none()
        })
        .collect::<Vec<_>>();
    let cannon = sites[0];
    let diverter = *sites
        .iter()
        .find(|&&cell| {
            let dx = (cell % prior.width).abs_diff(cannon % prior.width);
            let dy = (cell / prior.width).abs_diff(cannon / prior.width);
            dx.min(prior.width - dx).max(dy.min(prior.height - dy)) >= 4
        })
        .expect("two separated eligible construction sites");
    let buy = format!("NEW 0 1 {cannon}");
    let manual = format!("DEFLECT {diverter} N");
    let expected = signer.pay_construction(&pic, id, ledger, &prior, [&buy, &manual]);
    let mut records = super::delegation_installed::official_inputs(&pic, id, &expected);
    records.sort_by_key(|(payment, _)| payment.position);
    let inputs = records
        .iter()
        .map(|(payment, _)| {
            assert_eq!(
                payment.from,
                *AccountIdentifier::from_hex(&account).unwrap().as_bytes()
            );
            assert_eq!(payment.fee, 10_000);
            b2z_native::Input {
                position: Int(payment.position.into()),
                payload_hex: hex(&payment.encode().unwrap()),
            }
        })
        .collect::<Vec<_>>();
    let last = *expected.keys().last().unwrap();
    for _ in 0..180 {
        advance(&pic, 1000);
        // Admission can produce a no-tick publication while these payments
        // remain unapplied. The source cursor and structures, not publication
        // byte identity, fence the actual paid construction outcome.
        if status(&pic, id).source.admitted_to_exclusive > last {
            break;
        }
    }
    assert_eq!(status(&pic, id).source.admitted_to_exclusive, last + 1);
    assert_eq!(
        observe(&pic, id).1.head.source_to_exclusive,
        before_publication.head.source_to_exclusive
    );
    let held = arena_world(&pic, id);
    assert!(!held.cannons.iter().any(|c| c.cell == cannon));
    assert!(!held.deflectors.iter().flatten().any(|d| d.cell == diverter));
    // Replay begins at the latest certified pre-payment publication. Its
    // predecessor may be a source-admission no-tick publication; starting
    // from the earlier snapshot would skip that valid history link.
    let (_, staged_publication) = capture(&pic, id, &out, 0);
    assert_eq!(
        staged_publication.head.source_to_exclusive,
        before_publication.head.source_to_exclusive
    );
    let target = status(&pic, id).run.completed_segments + 1;
    playability_installed::configuration(&pic, id, 512);
    advance(&pic, 100_000);
    for _ in 0..250 {
        let state = status(&pic, id);
        assert!(state.run.last_error.is_none(), "{:?}", state.run.last_error);
        if state.run.completed_segments >= target {
            break;
        }
        advance(&pic, 50);
    }
    pause(&pic, id);
    assert_eq!(status(&pic, id).run.completed_segments, target);
    let (_, publication) = capture(&pic, id, &out, 1);
    replay(&out, 1, &inputs);
    std::fs::write(
        out.join("replay-inputs.bin"),
        dtr_wire::encode(&inputs).unwrap(),
    )
    .unwrap();
    std::fs::write(
        out.join("placement.json"),
        serde_json::to_vec(&json!({
            "backend":id.to_text(),"ledger":ledger.to_text(),"account":account,
            "cannon":cannon,"diverter":diverter,"manual_memo":manual,
            "committed_segment":publication.head.segment_id,
        }))
        .unwrap(),
    )
    .unwrap();
    let repository = Path::new(env!("CARGO_MANIFEST_DIR")).join("../..");
    let independently_replayed = std::process::Command::new("node")
        .current_dir(&repository)
        .arg("tools/verify_compact_cost_replay.mjs")
        .arg(&out)
        .arg("1")
        .output()
        .unwrap();
    assert!(
        independently_replayed.status.success(),
        "{}",
        String::from_utf8_lossy(&independently_replayed.stderr)
    );
    let verified = std::process::Command::new("node")
        .current_dir(repository)
        .arg("tools/verify_installed_construction_presentation.mjs")
        .arg(out)
        .output()
        .unwrap();
    assert!(
        verified.status.success(),
        "{}",
        String::from_utf8_lossy(&verified.stderr)
    );
}

/// A genuine disposable ICRC-2 approval and transfer_from. The transfer's
/// immutable Ledger block time is deliberately later than the prior grant.
fn expired_delegated_payment(
    pic: &PocketIc,
    ledger: Principal,
    payer: Principal,
    spender: Principal,
    receiver: Principal,
) -> u64 {
    #[derive(CandidType)]
    struct ApproveArg {
        from_subaccount: Option<Vec<u8>>,
        spender: IcrcAccount,
        amount: candid::Nat,
        expected_allowance: Option<candid::Nat>,
        expires_at: Option<u64>,
        fee: Option<candid::Nat>,
        memo: Option<Vec<u8>>,
        created_at_time: Option<u64>,
    }
    #[derive(CandidType, Deserialize, Debug)]
    enum ApproveError {
        BadFee {
            expected_fee: candid::Nat,
        },
        InsufficientFunds {
            balance: candid::Nat,
        },
        AllowanceChanged {
            current_allowance: candid::Nat,
        },
        Expired {
            ledger_time: u64,
        },
        TooOld,
        CreatedInFuture {
            ledger_time: u64,
        },
        Duplicate {
            duplicate_of: candid::Nat,
        },
        TemporarilyUnavailable,
        GenericError {
            error_code: candid::Nat,
            message: String,
        },
    }
    #[derive(CandidType)]
    struct TransferFromArg {
        spender_subaccount: Option<Vec<u8>>,
        from: IcrcAccount,
        to: IcrcAccount,
        amount: candid::Nat,
        fee: Option<candid::Nat>,
        memo: Option<Vec<u8>>,
        created_at_time: Option<u64>,
    }
    #[derive(CandidType, Deserialize, Debug)]
    enum TransferFromError {
        BadFee {
            expected_fee: candid::Nat,
        },
        BadBurn {
            min_burn_amount: candid::Nat,
        },
        InsufficientFunds {
            balance: candid::Nat,
        },
        InsufficientAllowance {
            allowance: candid::Nat,
        },
        TooOld,
        CreatedInFuture {
            ledger_time: u64,
        },
        Duplicate {
            duplicate_of: candid::Nat,
        },
        TemporarilyUnavailable,
        GenericError {
            error_code: candid::Nat,
            message: String,
        },
    }
    let now = pic.get_time().as_nanos_since_unix_epoch();
    let lifetime = b2z_protocol::delegation::LIFETIME_NS;
    let approved_until = now + 2 * lifetime;
    let reply = pic
        .update_call(
            ledger,
            payer,
            "icrc2_approve",
            candid::encode_one(ApproveArg {
                from_subaccount: None,
                spender: IcrcAccount {
                    owner: spender,
                    subaccount: None,
                },
                amount: 200_000_000u64.into(),
                expected_allowance: None,
                expires_at: Some(approved_until),
                fee: Some(10_000u64.into()),
                memo: None,
                created_at_time: None,
            })
            .unwrap(),
        )
        .unwrap();
    decode_one::<Result<candid::Nat, ApproveError>>(&reply)
        .unwrap()
        .unwrap();
    let expired_at = now + lifetime + 86_400_000_000_000;
    pic.set_time(pocket_ic::Time::from(
        std::time::UNIX_EPOCH + Duration::from_nanos(expired_at),
    ));
    let reply = pic
        .update_call(
            ledger,
            spender,
            "icrc2_transfer_from",
            candid::encode_one(TransferFromArg {
                spender_subaccount: None,
                from: IcrcAccount {
                    owner: payer,
                    subaccount: None,
                },
                to: IcrcAccount {
                    owner: receiver,
                    subaccount: None,
                },
                amount: 100_000_000u64.into(),
                fee: Some(10_000u64.into()),
                memo: Some(b"NEW 0 1".to_vec()),
                created_at_time: None,
            })
            .unwrap(),
        )
        .unwrap();
    decode_one::<Result<candid::Nat, TransferFromError>>(&reply)
        .unwrap()
        .unwrap()
        .0
        .to_string()
        .parse()
        .unwrap()
}

#[test]
#[ignore = "isolated reproduction of the current authorization wire boundary"]
fn rules19_digit_leading_grant_wire_boundary() {
    run_rules19_digit_leading_grant_wire_boundary(false, false, false, false, false, false, false);
}

#[test]
#[ignore = "multiple real pending Rules19 inputs through authenticated recovery"]
fn rules19_multi_pending_recovery() {
    run_rules19_digit_leading_grant_wire_boundary(true, false, false, false, false, false, false);
}

#[test]
#[ignore = "ordered Rules19 grants, revoke and payments through installed recovery"]
fn rules19_grant_revoke_recovery() {
    run_rules19_digit_leading_grant_wire_boundary(true, true, false, false, false, false, false);
}

#[test]
#[ignore = "Rules19 recovery preparation and commit across UTC tariff midnight"]
fn rules19_recovery_utc_boundary() {
    run_rules19_digit_leading_grant_wire_boundary(true, true, true, false, false, false, false);
}

#[test]
#[ignore = "obstructed Rules19 recovery remains fail-closed under disposable resource protection"]
fn rules19_recovery_resource_protection() {
    run_rules19_digit_leading_grant_wire_boundary(false, false, false, true, false, false, false);
}

#[test]
#[ignore = "obstructed Rules19 reserved execution stage through authenticated recovery"]
fn rules19_reserved_stage_recovery() {
    run_rules19_digit_leading_grant_wire_boundary(false, false, false, false, true, false, false);
}

#[test]
#[ignore = "obstructed Rules19 interrupted execution cursor through authenticated recovery"]
fn rules19_partial_stage_recovery() {
    run_rules19_digit_leading_grant_wire_boundary(false, false, false, false, true, true, false);
}

#[test]
#[ignore = "expired delegated Ledger payment retains Rules19 authorization policy through recovery"]
fn rules19_expired_delegation_recovery() {
    run_rules19_digit_leading_grant_wire_boundary(false, false, false, false, false, false, true);
}

#[test]
#[ignore = "overdue Rules19 lifecycle barrier and pending grant through authenticated recovery"]
fn rules19_overdue_lifecycle_barrier_recovery() {
    run_rules19_digit_leading_grant_wire_boundary_seed(
        false, false, false, false, false, false, false, true, false,
    );
}

#[test]
#[ignore = "later Ledger payment arriving during prepared recovery remains behind its source fence"]
fn rules19_prepared_recovery_later_arrival() {
    run_rules19_digit_leading_grant_wire_boundary_seed(
        false, false, false, false, false, false, false, false, true,
    );
}

fn run_rules19_digit_leading_grant_wire_boundary(
    extra_pending: bool,
    revoke_pending: bool,
    cross_utc: bool,
    protect: bool,
    reserved_stage: bool,
    partial_stage: bool,
    expired_delegate: bool,
) {
    run_rules19_digit_leading_grant_wire_boundary_seed(
        extra_pending,
        revoke_pending,
        cross_utc,
        protect,
        reserved_stage,
        partial_stage,
        expired_delegate,
        false,
        false,
    );
}

fn run_rules19_digit_leading_grant_wire_boundary_seed(
    extra_pending: bool,
    revoke_pending: bool,
    cross_utc: bool,
    protect: bool,
    reserved_stage: bool,
    partial_stage: bool,
    expired_delegate: bool,
    barrier_due: bool,
    prepared_arrival: bool,
) {
    assert!(!revoke_pending || extra_pending);
    assert!(!cross_utc || revoke_pending);
    assert!(!partial_stage || reserved_stage);
    assert!(!expired_delegate || !reserved_stage);
    assert!(!barrier_due || !reserved_stage);
    assert!(!prepared_arrival || !extra_pending && !barrier_due);
    let out = PathBuf::from(std::env::var("S14_DEPLOYMENT_OUTPUT").unwrap());
    std::fs::create_dir_all(&out).unwrap();
    let payer = (0..=u8::MAX)
        .map(|value| Principal::self_authenticating([value; 32]))
        .find(|p| {
            AccountIdentifier::new(p, &DEFAULT_SUBACCOUNT)
                .to_hex()
                .as_bytes()[0]
                .is_ascii_digit()
        })
        .unwrap();
    let other = Principal::self_authenticating([9; 32]);
    let third = Principal::self_authenticating([10; 32]);
    assert_ne!(other, payer);
    assert_ne!(third, payer);
    let (pic, id, ledger, _) = arena_setup_world_fee_clock_payers_options(
        bytes("B2Z_COST_PROFILE_WASM"),
        seed(if barrier_due { "barrier" } else { "two_ball" })
            .encode()
            .unwrap(),
        10_000,
        0,
        &[payer, other, third],
        true,
    );
    let compact = PathBuf::from(std::env::var("B2Z_COST_COMPACT_WASM").unwrap());
    compact_cutover(&pic, id, ledger, &compact, &out);
    let installed = bytes("B2Z_RULES20_INSTALLED_WASM");
    let installed_sha256 = dtr_wire::hash(&installed);
    assert_eq!(
        installed_sha256,
        "b19e4ba3a11339b71dc20134bcfac525f63530461f11a593d7d880eb86b5bc90"
    );
    upgrade_during_recovery(&pic, id, &installed).unwrap();
    // Recovery must start from a sealed Rules19 publication. The dormant
    // Cannon in the barrier fixture has no Balls; the original pair still
    // advances and supplies this genuine predecessor interval.
    playability_installed::one_tick(&pic, id);
    let (prior, publication) = capture(&pic, id, &out, 0);
    let prior_received = arena_world(&pic, id).received_e8s;
    let spender = Principal::self_authenticating([77; 32]);
    let grant = b2z_protocol::delegation::encode_authorization(
        &b2z_protocol::delegation::AuthorizationMemo::Grant(spender.as_slice().to_vec()),
    )
    .unwrap();
    let first_valid_position =
        partial_stage.then(|| transfer_text(&pic, ledger, other, id, 100_000_000, b"NEW 0 1"));
    let position = transfer_text(&pic, ledger, payer, id, 0, &grant);
    for _ in 0..180 {
        advance(&pic, 1000);
        if status(&pic, id).source.admitted_to_exclusive > position && transition_drained(&pic, id)
        {
            break;
        }
    }
    assert_eq!(status(&pic, id).source.admitted_to_exclusive, position + 1);
    if reserved_stage {
        // The exact installed scheduler coalesces Seal and the failing Step
        // in one callback, leaving no durable reservation. Use the reviewed
        // disposable test hook only to commit the normal DTR Seal over the
        // genuine admitted Ledger input, then let exact Rules19 execute it.
        upgrade_during_recovery(&pic, id, &bytes("B2Z_COST_PROFILE_WASM")).unwrap();
        let revision = status(&pic, id).revision;
        let _: Status = get_result(
            &pic,
            id,
            "test_apply",
            encode_args((
                revision,
                dtr_wire::encode(&Action::Seal {
                    logical_end: Int(&publication.head.logical_end.0 + 1u32),
                })
                .unwrap(),
            ))
            .unwrap(),
        );
        if partial_stage {
            let revision = status(&pic, id).revision;
            let _: Status = get_result(
                &pic,
                id,
                "test_apply",
                encode_args((
                    revision,
                    dtr_wire::encode(&Action::Step { budget: 1 }).unwrap(),
                ))
                .unwrap(),
            );
        }
        upgrade_during_recovery(&pic, id, &installed).unwrap();
        assert_eq!(observe(&pic, id).0.publication, prior.publication);
    }
    playability_installed::configuration(&pic, id, 512);
    advance(&pic, 100_000);
    for _ in 0..250 {
        if status(&pic, id).run.last_error.is_some() {
            break;
        }
        advance(&pic, 50);
    }
    let state = status(&pic, id);
    let error = state
        .run
        .last_error
        .as_deref()
        .expect("dependent wire fault should be explicit");
    assert!(error.contains("reserved/noncanonical key"), "{error}");
    assert!(!state.run.running);
    assert_eq!(observe(&pic, id).0.publication, prior.publication);

    // The failed publication is not a Ledger rollback. Probe the independent
    // source cursor, a normal retry, and stable-module recovery separately.
    let expired_position =
        expired_delegate.then(|| expired_delegated_payment(&pic, ledger, payer, spender, id));
    let later_command = if partial_stage {
        format!("FIRE {} 0 1", arena_world(&pic, id).next_cannon_id)
    } else {
        "NEW 0 1".into()
    };
    let later_position = transfer_text(
        &pic,
        ledger,
        other,
        id,
        100_000_000,
        later_command.as_bytes(),
    );
    let mut extra_positions = Vec::new();
    if extra_pending {
        let extra_spender = Principal::self_authenticating([78; 32]);
        let extra_grant = b2z_protocol::delegation::encode_authorization(
            &b2z_protocol::delegation::AuthorizationMemo::Grant(extra_spender.as_slice().to_vec()),
        )
        .unwrap();
        extra_positions.push(transfer_text(&pic, ledger, payer, id, 0, &extra_grant));
        if revoke_pending {
            let other_spender = Principal::self_authenticating([79; 32]);
            let other_grant = b2z_protocol::delegation::encode_authorization(
                &b2z_protocol::delegation::AuthorizationMemo::Grant(
                    other_spender.as_slice().to_vec(),
                ),
            )
            .unwrap();
            let other_revoke = b2z_protocol::delegation::encode_authorization(
                &b2z_protocol::delegation::AuthorizationMemo::Revoke,
            )
            .unwrap();
            extra_positions.push(transfer_text(&pic, ledger, other, id, 0, &other_grant));
            extra_positions.push(transfer_text(&pic, ledger, other, id, 0, &other_revoke));
        }
        extra_positions.push(transfer_text(
            &pic,
            ledger,
            third,
            id,
            200_000_000,
            b"NEW 0 1",
        ));
    }
    let pending_count =
        2 + extra_positions.len() as u32 + u32::from(partial_stage) + u32::from(expired_delegate);
    let last_old_position = extra_positions.last().copied().unwrap_or(later_position);
    for _ in 0..180 {
        advance(&pic, 1000);
        if status(&pic, id).source.admitted_to_exclusive > last_old_position {
            break;
        }
    }
    if barrier_due {
        let due_at = pic.get_time().as_nanos_since_unix_epoch()
            + playability::DORMANCY_GRACE_NS
            + 60_000_000_000;
        pic.set_time(pocket_ic::Time::from(
            std::time::UNIX_EPOCH + Duration::from_nanos(due_at),
        ));
        for _ in 0..4 {
            pic.tick();
        }
    }
    let after_later_payment = status(&pic, id);
    playability_installed::configuration(&pic, id, 512);
    advance(&pic, 100_000);
    for _ in 0..250 {
        if status(&pic, id).run.last_error.is_some() {
            break;
        }
        advance(&pic, 50);
    }
    let after_retry = status(&pic, id);
    assert_eq!(observe(&pic, id).0.publication, prior.publication);
    upgrade_during_recovery(&pic, id, &installed).unwrap();
    let after_upgrade = status(&pic, id);
    playability_installed::configuration(&pic, id, 512);
    advance(&pic, 100_000);
    for _ in 0..250 {
        if status(&pic, id).run.last_error.is_some() {
            break;
        }
        advance(&pic, 50);
    }
    let after_upgrade_retry = status(&pic, id);
    let final_observation = observe(&pic, id).0;
    let final_world = arena_world(&pic, id);
    #[derive(CandidType, Deserialize)]
    struct PendingWork {
        phase: Option<String>,
        pending_inputs: u32,
    }
    let pending: PendingWork = get_query(&pic, id, "controller_work", encode_args(()).unwrap());
    assert_eq!(
        final_world.received_e8s, prior_received,
        "no later transfer may be falsely reported as applied while publication is blocked"
    );
    assert_eq!(
        after_later_payment.source.admitted_to_exclusive,
        last_old_position + 1
    );
    assert_eq!(after_retry.run.last_error.as_deref(), Some(error));
    assert_eq!(after_upgrade.run.last_error.as_deref(), Some(error));
    assert_eq!(after_upgrade_retry.run.last_error.as_deref(), Some(error));
    assert_eq!(pending.pending_inputs, pending_count);
    if reserved_stage {
        assert_eq!(pending.phase.as_deref(), Some("running"));
    }
    assert_eq!(final_observation.publication, prior.publication);

    let candidate = bytes("B2Z_RULES20_CANDIDATE_WASM");
    let recovery_install_before_cycles = pic.cycle_balance(id);
    upgrade_during_recovery(&pic, id, &candidate).unwrap();
    let recovery_install_after_cycles = pic.cycle_balance(id);
    let prepare = || -> Result<Vec<u8>, String> {
        let reply = pic
            .update_call(
                id,
                controller(),
                "prepare_rules20_transition",
                encode_args(()).unwrap(),
            )
            .expect("preparation call must return an application result");
        candid::decode_one(&reply).unwrap()
    };
    // Let the upgrade's independent Index check settle. The actual
    // obstruction must survive a clean source scan and a compatible upgrade.
    for _ in 0..180 {
        advance(&pic, 1000);
        let source = status(&pic, id).source;
        if !source.scan_in_flight && source.pending_records == 0 && source.last_error.is_none() {
            break;
        }
    }
    let after_successor_upgrade = status(&pic, id);
    if barrier_due {
        let observed = decode::<Value>(&get_query::<Vec<u8>>(
            &pic,
            id,
            "rules20_transition_status",
            encode_args(()).unwrap(),
        ))
        .unwrap();
        assert!(!observed["lifecycle_barrier"].is_null(), "{observed}");
    }
    assert_eq!(
        after_successor_upgrade.run.last_error.as_deref(),
        Some(error)
    );
    assert_eq!(
        after_successor_upgrade.source.admitted_to_exclusive,
        last_old_position + 1
    );
    let preparation_error = prepare().unwrap_err();
    assert_eq!(
        preparation_error,
        "finish existing source reconciliation and recover errors before cutover"
    );
    assert_eq!(observe(&pic, id).0.publication, prior.publication);
    let successor_pending: PendingWork =
        get_query(&pic, id, "controller_work", encode_args(()).unwrap());
    assert_eq!(successor_pending.pending_inputs, pending_count);

    std::fs::write(
        out.join("digit-leading-grant.json"),
        serde_json::to_vec_pretty(&json!({
            "status":"REPRODUCED","scope":"genuine disposable Rules19 Ledger/Index and installed backend",
            "installed_sha256":installed_sha256,"candidate_sha256":dtr_wire::hash(&candidate),
            "normal_transition_preparation_error":preparation_error,
            "funding_account_key_begins_with_digit":true,"grant_position":position,
            "source_cursor":state.source.admitted_to_exclusive,"published_head":publication.head.segment_id,
            "published_head_preserved":true,"run_error":error,"running":state.run.running,
            "later_valid_payment_position":later_position,
            "later_payment_source_cursor":after_later_payment.source.admitted_to_exclusive,
            "retry_error":after_retry.run.last_error,"retry_running":after_retry.run.running,
            "upgrade_error":after_upgrade.run.last_error,"upgrade_running":after_upgrade.run.running,
            "upgrade_retry_error":after_upgrade_retry.run.last_error,
            "upgrade_retry_running":after_upgrade_retry.run.running,
            "publication_still_preserved":final_observation.publication==prior.publication,
            "pending_controller_inputs":pending.pending_inputs,
            "pending_stage_phase":pending.phase,
            "received_e8s_before_grant":prior_received,
            "received_e8s_after_retries":final_world.received_e8s,
        }))
        .unwrap(),
    )
    .unwrap();

    let refuse_under_protection = |method: &str, argument: Vec<u8>| {
        let before = pic.cycle_balance(id);
        let probe = bytes("B2Z_RULES20_PROTECTION_PROBE_WASM");
        upgrade_during_recovery(&pic, id, &probe).unwrap();
        let _: Status = get_result(
            &pic,
            id,
            "test_liquid_budget",
            candid::encode_one(400_000_000_000u64).unwrap(),
        );
        upgrade_during_recovery(&pic, id, &candidate).unwrap();
        assert_eq!(
            pic.canister_status(id, Some(controller()))
                .unwrap()
                .module_hash,
            Some(dtr_wire::unhex(&dtr_wire::hash(&candidate)).unwrap())
        );
        let reply = pic.update_call(id, controller(), method, argument).unwrap();
        assert_eq!(
            decode_one::<Result<Vec<u8>, String>>(&reply)
                .unwrap()
                .unwrap_err(),
            "insufficient liquid cycles for safe recovery"
        );
        assert_eq!(observe(&pic, id).0.publication, prior.publication);
        let work: PendingWork = get_query(&pic, id, "controller_work", encode_args(()).unwrap());
        assert_eq!(work.pending_inputs, pending_count);
        pic.add_cycles(id, before - pic.cycle_balance(id));
    };
    if protect {
        refuse_under_protection("prepare_rules19_recovery", encode_args(()).unwrap());
    }
    if expired_delegate {
        let source = status(&pic, id).source;
        eprintln!(
            "expired recovery preflight source={:?} status={:?} lifecycle={:?}",
            (
                source.binding_checked,
                source.pending_records,
                source.scan_in_flight,
                source.reconciliation_requested,
                source.last_error
            ),
            decode::<Value>(&get_query::<Vec<u8>>(
                &pic,
                id,
                "rules19_recovery_status",
                encode_args(()).unwrap(),
            )),
            decode::<Value>(&get_query::<Vec<u8>>(
                &pic,
                id,
                "rules20_transition_status",
                encode_args(()).unwrap(),
            ))
        );
    }

    // The exceptional boundary is controller-only even while the old
    // interpreter remains unable to retire its admitted prefix.
    let unauthorized = pic.update_call(
        id,
        Principal::anonymous(),
        "prepare_rules19_recovery",
        encode_args(()).unwrap(),
    );
    if let Ok(reply) = unauthorized {
        assert!(
            decode_one::<Result<Vec<u8>, String>>(&reply)
                .unwrap()
                .is_err(),
            "anonymous recovery preparation must be rejected"
        );
    }
    assert_eq!(observe(&pic, id).0.publication, prior.publication);
    assert_eq!(
        get_query::<PendingWork>(&pic, id, "controller_work", encode_args(()).unwrap())
            .pending_inputs,
        pending_count
    );

    // Positive route: the same durable obstructed journal, without test_apply
    // or input mutation, crosses the authenticated DTR recovery boundary.
    let first_preparation: Vec<u8> = get_result(
        &pic,
        id,
        "prepare_rules19_recovery",
        encode_args(()).unwrap(),
    );
    let identical_preparation: Vec<u8> = get_result(
        &pic,
        id,
        "prepare_rules19_recovery",
        encode_args(()).unwrap(),
    );
    assert_eq!(identical_preparation, first_preparation);
    let mut recovery_ready = false;
    for _ in 0..180 {
        advance(&pic, 1000);
        let raw: Vec<u8> = get_query(
            &pic,
            id,
            "rules19_recovery_status",
            encode_args(()).unwrap(),
        );
        let view: serde_json::Value = decode(&raw).unwrap();
        if view["transition"]["phase"] == "ready" {
            recovery_ready = true;
            break;
        }
    }
    assert!(recovery_ready, "measured recovery Ledger/Index fence");
    let precommitted_successor_payment = prepared_arrival.then(|| {
        let payment = transfer_text(&pic, ledger, third, id, 300_000_000, b"NEW 0 1");
        assert!(payment > last_old_position);
        for _ in 0..5 {
            advance(&pic, 1000);
        }
        assert_eq!(
            status(&pic, id).source.admitted_to_exclusive,
            last_old_position + 1
        );
        assert_eq!(observe(&pic, id).0.publication, prior.publication);
        let raw: Vec<u8> = get_query(
            &pic,
            id,
            "rules19_recovery_status",
            encode_args(()).unwrap(),
        );
        let view: serde_json::Value = decode(&raw).unwrap();
        assert_eq!(view["transition"]["phase"], "ready");
        payment
    });
    let day_ns = b2z_protocol::economy17::DAY_NS;
    let preparation_utc_day = pic.get_time().as_nanos_since_unix_epoch() / day_ns;
    if cross_utc {
        let next_day = (preparation_utc_day + 1) * day_ns + 1_000_000_000;
        pic.set_time(pocket_ic::Time::from(
            std::time::UNIX_EPOCH + Duration::from_nanos(next_day),
        ));
        advance(&pic, 1000);
        assert_eq!(
            pic.get_time().as_nanos_since_unix_epoch() / day_ns,
            preparation_utc_day + 1
        );
        let raw: Vec<u8> = get_query(
            &pic,
            id,
            "rules19_recovery_status",
            encode_args(()).unwrap(),
        );
        let view: serde_json::Value = decode(&raw).unwrap();
        assert_eq!(
            view["transition"]["phase"], "ready",
            "prepared source obligations survive UTC midnight"
        );
        assert_eq!(observe(&pic, id).0.publication, prior.publication);
        // The prepared recovery fence is durable across a same-ID software
        // restart before the controller commits the authenticated boundary.
        upgrade_during_recovery(&pic, id, &candidate).unwrap();
        assert_eq!(observe(&pic, id).0.publication, prior.publication);
        let mut prepared_after_restart = false;
        for _ in 0..180 {
            let raw: Vec<u8> = get_query(
                &pic,
                id,
                "rules19_recovery_status",
                encode_args(()).unwrap(),
            );
            let view: serde_json::Value = decode(&raw).unwrap();
            if view["transition"]["phase"] == "ready" {
                prepared_after_restart = true;
                break;
            }
            advance(&pic, 1000);
        }
        assert!(
            prepared_after_restart,
            "recovery preparation survives restart"
        );
    }
    let commit_utc_day = pic.get_time().as_nanos_since_unix_epoch() / day_ns;
    if protect {
        refuse_under_protection(
            "commit_rules19_recovery",
            candid::encode_one(publication.head.manifest_hash.clone()).unwrap(),
        );
    }
    let stale = pic
        .update_call(
            id,
            controller(),
            "commit_rules19_recovery",
            candid::encode_one("00".repeat(32)).unwrap(),
        )
        .unwrap();
    assert!(
        decode_one::<Result<Vec<u8>, String>>(&stale)
            .unwrap()
            .is_err()
    );
    assert_eq!(observe(&pic, id).0.publication, prior.publication);
    let recovery_commit_before_cycles = pic.cycle_balance(id);
    let _: Vec<u8> = get_result(
        &pic,
        id,
        "commit_rules19_recovery",
        candid::encode_one(publication.head.manifest_hash.clone()).unwrap(),
    );
    let recovery_commit_after_cycles = pic.cycle_balance(id);
    let (recovered_observation, recovered_publication) = capture(&pic, id, &out, 1);
    let conflicting_retry = pic
        .update_call(
            id,
            controller(),
            "commit_rules19_recovery",
            candid::encode_one("00".repeat(32)).unwrap(),
        )
        .unwrap();
    assert_eq!(
        decode_one::<Result<Vec<u8>, String>>(&conflicting_retry)
            .unwrap()
            .unwrap_err(),
        "conflicting Rules19 recovery retry"
    );
    assert_eq!(
        observe(&pic, id).0.publication,
        recovered_observation.publication
    );
    assert_eq!(recovered_publication.version, 10);
    assert_eq!(recovered_publication.epoch.as_ref().unwrap().version, 4);
    assert_eq!(
        recovered_publication.head.source_to_exclusive,
        publication.head.source_to_exclusive
    );
    assert_eq!(
        recovered_publication
            .epoch
            .as_ref()
            .unwrap()
            .recovery
            .as_ref()
            .unwrap()
            .pending_count,
        pending_count
    );
    assert_eq!(
        recovered_publication
            .epoch
            .as_ref()
            .unwrap()
            .recovery
            .as_ref()
            .unwrap()
            .version,
        if reserved_stage { 1 } else { 2 }
    );
    assert_eq!(arena_world(&pic, id).received_e8s, prior_received);
    let old_segment = publication
        .head
        .segment_id
        .as_ref()
        .unwrap()
        .0
        .to_string()
        .parse::<u64>()
        .unwrap();
    let retained: Vec<u8> = get_query(
        &pic,
        id,
        "retained_publication",
        candid::encode_one(old_segment).unwrap(),
    );
    assert_eq!(
        retained, prior.publication,
        "committed Rules19 bytes survive recovery"
    );
    let _: Vec<u8> = get_result(
        &pic,
        id,
        "commit_rules19_recovery",
        candid::encode_one(publication.head.manifest_hash.clone()).unwrap(),
    );
    assert_eq!(
        observe(&pic, id).0.publication,
        recovered_observation.publication
    );
    let recovery_module_hash = pic
        .canister_status(id, Some(controller()))
        .unwrap()
        .module_hash;
    assert!(upgrade_during_recovery(&pic, id, &installed).is_err());
    assert_eq!(
        pic.canister_status(id, Some(controller()))
            .unwrap()
            .module_hash,
        recovery_module_hash,
        "Rules19 must reject the first durable recovery boundary"
    );
    let recovery_reinstall_before_cycles = pic.cycle_balance(id);
    upgrade_during_recovery(&pic, id, &candidate).unwrap();
    let recovery_reinstall_after_cycles = pic.cycle_balance(id);
    assert_eq!(
        observe(&pic, id).0.publication,
        recovered_observation.publication
    );
    // A payment arriving after the measured Ledger fence belongs to the
    // successor. It must not enter the retained Rules19 execution prefix.
    let expected_other_cannon = arena_world(&pic, id).next_cannon_id;
    let successor_command = format!("FIRE {expected_other_cannon} 0 1");
    let successor_payment = precommitted_successor_payment.unwrap_or_else(|| {
        transfer_text(
            &pic,
            ledger,
            other,
            id,
            300_000_000,
            successor_command.as_bytes(),
        )
    });
    assert!(successor_payment > last_old_position);
    let digit_account = AccountIdentifier::new(&payer, &DEFAULT_SUBACCOUNT).to_hex();
    let mut settled = false;
    for _ in 0..600 {
        advance(&pic, 1000);
        let work: PendingWork = get_query(&pic, id, "controller_work", encode_args(()).unwrap());
        let raw: Vec<u8> = get_query(
            &pic,
            id,
            "rules19_recovery_status",
            encode_args(()).unwrap(),
        );
        let view: serde_json::Value = decode(&raw).unwrap();
        let world = arena_world(&pic, id);
        let granted = matches!(world.authorization.as_ref(),
            Some(b2z_native::delegation_v20::AuthorizationState::Rows(rows))
                if rows.grants.iter().any(|row| row.account == digit_account));
        if work.pending_inputs == 0
            && work.phase.is_none()
            && view["transition"]["recovery_source_complete"] == true
            && granted
            && world.received_e8s.0
                == prior_received.0.clone()
                    + (if extra_pending {
                        300_000_000u64
                    } else {
                        100_000_000u64
                    })
                    + if partial_stage { 100_000_000u64 } else { 0 }
                    + if expired_delegate { 100_000_000u64 } else { 0 }
        {
            settled = true;
            break;
        }
    }
    assert!(
        settled,
        "both original inputs must retire and publish under Rules19 policy: {:?}",
        status(&pic, id).run.last_error
    );
    let final_world = arena_world(&pic, id);
    assert_eq!(final_world.version, 11);
    assert!(final_world.cannons.iter().any(|c| {
        c.id == expected_other_cannon
            && c.account == AccountIdentifier::new(&other, &DEFAULT_SUBACCOUNT).to_hex()
    }));
    if extra_pending {
        let rows = match final_world.authorization.as_ref() {
            Some(b2z_native::delegation_v20::AuthorizationState::Rows(rows)) => rows,
            _ => panic!("canonical recovery grant rows required"),
        };
        let row = rows
            .grants
            .iter()
            .find(|row| row.account == digit_account)
            .expect("digit-leading grant retained");
        assert_eq!(
            row.spender_principal,
            hex(Principal::self_authenticating([78; 32]).as_slice()),
            "later Rules19 grant replaces the first without losing its input receipt"
        );
        if revoke_pending {
            let other_account = AccountIdentifier::new(&other, &DEFAULT_SUBACCOUNT).to_hex();
            assert!(
                rows.grants.iter().all(|row| row.account != other_account),
                "Rules19 revoke removes only its funding account's grant"
            );
        }
    }
    assert_eq!(
        status(&pic, id).source.admitted_to_exclusive,
        last_old_position + 1
    );
    let _: Vec<u8> = get_result(
        &pic,
        id,
        "finish_rules19_recovery",
        encode_args(()).unwrap(),
    );
    let raw: Vec<u8> = get_query(
        &pic,
        id,
        "rules19_recovery_status",
        encode_args(()).unwrap(),
    );
    let view: serde_json::Value = decode(&raw).unwrap();
    assert_eq!(view["transition"]["phase"], "fenced");
    eprintln!("Rules19 recovery fenced with original inputs retired");
    let old_final_ordinal = if reserved_stage { 3 } else { 2 };
    let first_reserved_pub =
        reserved_stage.then(|| capture_retained(&pic, id, &out, old_segment + 2, 2));
    let (before_successor, mut before_successor_pub) = capture(&pic, id, &out, old_final_ordinal);
    if let Some(expired) = expired_position {
        let events: Value = decode(&std::fs::read(out.join("2-events.bin")).unwrap()).unwrap();
        let receipts = events["receipts"].as_array().unwrap();
        assert_eq!(receipts.len(), pending_count as usize);
        let row = receipts
            .iter()
            .find(|row| row["position"]["$integer"] == expired.to_string())
            .unwrap();
        assert_eq!(row["reason"], "UNAUTHORIZED_SPENDER");
        assert_eq!(row["status"], "rejected");
        assert_eq!(row["amount"]["$integer"], "100000000");
    }
    if extra_pending {
        let event_log: Value = decode(&std::fs::read(out.join("2-events.bin")).unwrap()).unwrap();
        let receipts = event_log["receipts"].as_array().unwrap();
        assert_eq!(
            receipts.len(),
            pending_count as usize,
            "every admitted Rules19 input has one receipt"
        );
        let mut receipt_positions = vec![position, later_position];
        receipt_positions.extend(extra_positions.iter().copied());
        for (row, expected_position) in receipts.iter().zip(receipt_positions) {
            assert_eq!(row["position"]["$integer"], expected_position.to_string());
        }
        assert_eq!(receipts[0]["reason"], "DELEGATION_GRANTED");
        assert_eq!(receipts[2]["reason"], "DELEGATION_GRANTED");
        if revoke_pending {
            assert_eq!(receipts[3]["reason"], "DELEGATION_GRANTED");
            assert_eq!(receipts[4]["reason"], "DELEGATION_REVOKED");
        }
        for (row, paid) in [(1, 100_000_000u64), (receipts.len() - 1, 200_000_000u64)] {
            assert_eq!(receipts[row]["status"], "applied");
            assert_eq!(receipts[row]["amount"]["$integer"], paid.to_string());
            assert_eq!(receipts[row]["price_multiplier"], 1);
            assert_eq!(receipts[row]["per_item_prices"][0]["$integer"], "1000000");
        }
    }
    assert_eq!(
        before_successor_pub.head.segment_id.as_ref().unwrap(),
        &Int((old_segment + 2 + u64::from(reserved_stage)).into()),
        "recovered segments must retire the exact pending prefix"
    );
    let recovered_seal = before_successor_pub.head.seal.as_ref().unwrap();
    let reserved_inputs = 1 + usize::from(partial_stage);
    assert_eq!(
        recovered_seal.input_count,
        pending_count
            - if reserved_stage {
                reserved_inputs as u32
            } else {
                0
            }
    );
    assert_eq!(
        recovered_seal.source_to_exclusive,
        Int((last_old_position + 1).into())
    );
    let mut expected = BTreeMap::from([
        (position, ("DELEGATION_GRANTED".into(), 0, None)),
        (later_position, ("ACCEPTED".into(), 100_000_000, None)),
        (successor_payment, ("ACCEPTED".into(), 300_000_000, None)),
    ]);
    if let Some(first) = first_valid_position {
        expected.insert(first, ("ACCEPTED".into(), 100_000_000, None));
    }
    if let Some(expired) = expired_position {
        expected.insert(
            expired,
            ("UNAUTHORIZED_SPENDER".into(), 100_000_000, Some(spender)),
        );
    }
    if extra_pending {
        expected.insert(extra_positions[0], ("DELEGATION_GRANTED".into(), 0, None));
        if revoke_pending {
            expected.insert(extra_positions[1], ("DELEGATION_GRANTED".into(), 0, None));
            expected.insert(extra_positions[2], ("DELEGATION_REVOKED".into(), 0, None));
        }
        expected.insert(
            *extra_positions.last().unwrap(),
            ("ACCEPTED".into(), 200_000_000, None),
        );
    }
    let mut records = super::delegation_installed::official_inputs(&pic, id, &expected);
    records.sort_by_key(|(payment, _)| payment.position);
    if let Some(expired) = expired_position {
        let payment = &records
            .iter()
            .find(|(payment, _)| payment.position == expired)
            .unwrap()
            .0;
        let account = AccountIdentifier::new(&payer, &DEFAULT_SUBACCOUNT).to_hex();
        assert_eq!(hex(&payment.from), account);
        assert_eq!(
            payment.spender.map(|value| hex(&value)),
            Some(AccountIdentifier::new(&spender, &DEFAULT_SUBACCOUNT).to_hex())
        );
        let rows = match final_world.authorization.as_ref() {
            Some(b2z_native::delegation_v20::AuthorizationState::Rows(rows)) => rows,
            _ => panic!("recovery authorization rows required"),
        };
        let grant = rows
            .grants
            .iter()
            .find(|row| row.account == account)
            .unwrap();
        assert!(grant.expires_at_ns <= Int(payment.ledger_time_ns.into()));
    }
    let inputs = records
        .into_iter()
        .filter(|(payment, _)| payment.position <= last_old_position)
        .into_iter()
        .map(|(payment, _)| b2z_native::Input {
            position: Int(payment.position.into()),
            payload_hex: hex(&payment.encode().unwrap()),
        })
        .collect::<Vec<_>>();
    let mut expected_positions = first_valid_position.into_iter().collect::<Vec<_>>();
    expected_positions.push(position);
    expected_positions.extend(expired_position);
    expected_positions.push(later_position);
    expected_positions.extend(extra_positions.iter().copied());
    assert_eq!(
        inputs
            .iter()
            .map(|i| i.position.clone())
            .collect::<Vec<_>>(),
        expected_positions
            .into_iter()
            .map(|p| Int(p.into()))
            .collect::<Vec<_>>()
    );
    let final_inputs = if reserved_stage {
        &inputs[reserved_inputs..]
    } else {
        &inputs[..]
    };
    let root = dtr_host::input_root(
        &final_inputs
            .iter()
            .map(|i| dtr_host::Input {
                position: i.position.clone(),
                payload_hex: i.payload_hex.clone(),
            })
            .collect::<Vec<_>>(),
        recovered_seal.source_from.0.to_string().parse().unwrap(),
        recovered_seal
            .source_to_exclusive
            .0
            .to_string()
            .parse()
            .unwrap(),
    )
    .unwrap();
    assert_eq!(root, recovered_seal.input_root);
    if let Some(first_pub) = first_reserved_pub {
        let first_seal = first_pub.head.seal.as_ref().unwrap();
        let obligation = recovered_publication
            .epoch
            .as_ref()
            .unwrap()
            .recovery
            .as_ref()
            .unwrap();
        let original_seal = obligation.reserved_seal.as_ref().unwrap();
        assert!(obligation.reserved_stage_hash.is_some());
        assert_eq!(first_seal.logical_end, original_seal.logical_end);
        assert_eq!(
            first_seal.source_to_exclusive,
            original_seal.source_to_exclusive
        );
        assert_eq!(first_seal.source_anchor, original_seal.source_anchor);
        assert_eq!(first_seal.input_root, original_seal.input_root);
        assert_eq!(first_seal.input_count, reserved_inputs as u32);
        assert_eq!(first_seal.source_to_exclusive, Int((position + 1).into()));
        assert_eq!(recovered_seal.source_from, first_seal.source_to_exclusive);
        let first_root = dtr_host::input_root(
            &inputs[..reserved_inputs]
                .iter()
                .map(|input| dtr_host::Input {
                    position: input.position.clone(),
                    payload_hex: input.payload_hex.clone(),
                })
                .collect::<Vec<_>>(),
            first_seal.source_from.0.to_string().parse().unwrap(),
            first_seal
                .source_to_exclusive
                .0
                .to_string()
                .parse()
                .unwrap(),
        )
        .unwrap();
        assert_eq!(first_root, first_seal.input_root);
        let first_events: Value =
            decode(&std::fs::read(out.join("2-events.bin")).unwrap()).unwrap();
        let first_receipts = first_events["receipts"].as_array().unwrap();
        assert_eq!(first_receipts.len(), reserved_inputs);
        if let Some(first) = first_valid_position {
            assert_eq!(first_receipts[0]["position"]["$integer"], first.to_string());
            assert_eq!(first_receipts[0]["status"], "applied");
            assert_eq!(first_receipts[0]["price_multiplier"], 1);
        }
        let grant_receipt = &first_receipts[reserved_inputs - 1];
        assert_eq!(grant_receipt["position"]["$integer"], position.to_string());
        assert_eq!(grant_receipt["reason"], "DELEGATION_GRANTED");
        let later_events: Value =
            decode(&std::fs::read(out.join("3-events.bin")).unwrap()).unwrap();
        let later_receipts = later_events["receipts"].as_array().unwrap();
        assert_eq!(later_receipts.len(), 1);
        assert_eq!(
            later_receipts[0]["position"]["$integer"],
            later_position.to_string()
        );
        assert_eq!(later_receipts[0]["status"], "applied");
        assert_eq!(later_receipts[0]["price_multiplier"], 1);
        std::fs::write(
            out.join("2-inputs.bin"),
            dtr_wire::encode(&inputs[..reserved_inputs]).unwrap(),
        )
        .unwrap();
    }
    std::fs::write(
        out.join(format!("{old_final_ordinal}-inputs.bin")),
        dtr_wire::encode(final_inputs).unwrap(),
    )
    .unwrap();
    upgrade_during_recovery(&pic, id, &candidate).unwrap();
    assert_eq!(
        observe(&pic, id).0.publication,
        before_successor.publication
    );
    let mut source_settled = false;
    for _ in 0..180 {
        let current = status(&pic, id);
        let raw: Vec<u8> = get_query(
            &pic,
            id,
            "rules19_recovery_status",
            encode_args(()).unwrap(),
        );
        let view: serde_json::Value = decode(&raw).unwrap();
        if !current.source.scan_in_flight
            && current.source.pending_records == 0
            && current.source.last_error.is_none()
            && current.run.last_error.is_none()
            && view["source_pending"] == false
            && view["source_in_flight"] == false
        {
            source_settled = true;
            break;
        }
        advance(&pic, 1000);
    }
    assert!(
        source_settled,
        "source reconciliation after recovery restart: source={:?} run={:?}",
        status(&pic, id).source.last_error,
        status(&pic, id).run.last_error
    );
    if barrier_due {
        // The recovered input fence precedes the already due lifecycle
        // checkpoint. Let that independently committed Rules19-policy work
        // finish before preparing the ordinary successor epoch.
        let mut cleared = false;
        for _ in 0..180 {
            let raw: Vec<u8> = get_query(
                &pic,
                id,
                "rules20_transition_status",
                encode_args(()).unwrap(),
            );
            let view: Value = decode(&raw).unwrap();
            if view["lifecycle_barrier"].is_null() && view["lifecycle_error"].is_null() {
                cleared = true;
                break;
            }
            advance(&pic, 1000);
        }
        assert!(cleared, "overdue predecessor lifecycle must settle");
    }
    if cross_utc || expired_delegate || barrier_due {
        let mut prepared = false;
        let mut last_error = String::new();
        for _ in 0..180 {
            let reply = pic
                .update_call(
                    id,
                    controller(),
                    "prepare_rules20_transition",
                    encode_args(()).unwrap(),
                )
                .unwrap();
            match decode_one::<Result<Vec<u8>, String>>(&reply).unwrap() {
                Ok(_) => {
                    prepared = true;
                    break;
                }
                Err(error)
                    if error
                        == "finish existing source reconciliation and recover errors before cutover" =>
                {
                    last_error = error;
                    advance(&pic, 1000);
                }
                Err(error) => panic!("unexpected Rules20 preparation error: {error}"),
            }
        }
        let transition_status: Vec<u8> = get_query(
            &pic,
            id,
            "rules20_transition_status",
            encode_args(()).unwrap(),
        );
        let transition_view: serde_json::Value = decode(&transition_status).unwrap();
        std::fs::write(
            out.join("utc-transition-status.json"),
            serde_json::to_vec_pretty(&transition_view).unwrap(),
        )
        .unwrap();
        assert!(
            prepared,
            "Rules20 preparation after UTC recovery remained blocked: {last_error}; lifecycle={transition_view}"
        );
        eprintln!("Rules20 preparation accepted after Rules19 recovery");
    } else {
        playability_installed::prepare(&pic, id, "prepare_rules20_transition");
    }
    let mut successor_ordinal = old_final_ordinal + 1;
    if expired_delegate || barrier_due {
        // Long elapsed time or the deliberately overdue dormant Cannon can
        // commit a lifecycle checkpoint after the recovered input prefix.
        // Bind the successor to the actual last committed predecessor and
        // retain every intervening historical publication for replay.
        let prior_segment = before_successor_pub
            .head
            .segment_id
            .as_ref()
            .unwrap()
            .0
            .to_string()
            .parse::<u64>()
            .unwrap();
        let current_pub = observe(&pic, id).1;
        let current_segment = current_pub
            .head
            .segment_id
            .as_ref()
            .unwrap()
            .0
            .to_string()
            .parse::<u64>()
            .unwrap();
        assert!(current_segment >= prior_segment && current_segment - prior_segment <= 16);
        if barrier_due {
            assert!(
                current_segment > prior_segment,
                "overdue lifecycle checkpoint must commit"
            );
        }
        for segment in prior_segment + 1..=current_segment {
            let ordinal = old_final_ordinal + segment - prior_segment;
            let checkpoint = capture_retained(&pic, id, &out, segment, ordinal);
            assert!(
                checkpoint.head.seal.is_none(),
                "overdue lifecycle checkpoint"
            );
        }
        successor_ordinal += current_segment - prior_segment;
        before_successor_pub = current_pub;
    }
    let mut ready = false;
    for _ in 0..180 {
        advance(&pic, 1000);
        let raw: Vec<u8> = get_query(
            &pic,
            id,
            "rules20_transition_status",
            encode_args(()).unwrap(),
        );
        let view: serde_json::Value = decode(&raw).unwrap();
        if view["transition"]["phase"] == "ready" && transition_drained(&pic, id) {
            ready = true;
            break;
        }
    }
    assert!(ready, "ordinary Rules20 transition after drained recovery");
    eprintln!("Rules20 successor drain ready after Rules19 recovery");
    // A due lifecycle or ordinary zero-input predecessor interval may
    // commit while Index preparation settles. The expected manifest is a
    // compare-and-swap against the current committed head, so retain and
    // replay each intervening predecessor publication before committing.
    let current_pub = observe(&pic, id).1;
    let prior_segment = before_successor_pub
        .head
        .segment_id
        .as_ref()
        .unwrap()
        .0
        .to_string()
        .parse::<u64>()
        .unwrap();
    let current_segment = current_pub
        .head
        .segment_id
        .as_ref()
        .unwrap()
        .0
        .to_string()
        .parse::<u64>()
        .unwrap();
    assert!(current_segment >= prior_segment && current_segment - prior_segment <= 16);
    for segment in prior_segment + 1..=current_segment {
        let checkpoint = capture_retained(&pic, id, &out, segment, successor_ordinal);
        if let Some(seal) = &checkpoint.head.seal {
            assert_eq!(
                seal.input_count, 0,
                "no later source input may cross the recovery fence"
            );
            std::fs::write(
                out.join(format!("{successor_ordinal}-inputs.bin")),
                dtr_wire::encode(&Vec::<b2z_native::Input>::new()).unwrap(),
            )
            .unwrap();
        }
        successor_ordinal += 1;
    }
    before_successor_pub = current_pub;
    let rules20_commit_before_cycles = pic.cycle_balance(id);
    let _: Vec<u8> = get_result(
        &pic,
        id,
        "commit_rules20_transition",
        candid::encode_one(before_successor_pub.head.manifest_hash).unwrap(),
    );
    let rules20_commit_after_cycles = pic.cycle_balance(id);
    let successor = arena_world(&pic, id);
    assert_eq!(successor.version, 12);
    assert_eq!(successor.received_e8s, final_world.received_e8s);
    let (_, successor_pub) = capture(&pic, id, &out, successor_ordinal);
    assert_eq!(successor_pub.version, 8);
    playability_installed::configuration(&pic, id, 512);
    let mut later_settled = false;
    for _ in 0..300 {
        advance(&pic, 1000);
        let world = arena_world(&pic, id);
        if status(&pic, id).source.admitted_to_exclusive > successor_payment
            && world.received_e8s.0 == &successor.received_e8s.0 + 300_000_000u64
        {
            later_settled = true;
            break;
        }
    }
    assert!(
        later_settled,
        "post-fence payment must publish under Rules20"
    );
    let paid_segment = observe(&pic, id)
        .1
        .head
        .segment_id
        .as_ref()
        .unwrap()
        .0
        .to_string()
        .parse::<u64>()
        .unwrap();
    let successor_segment = successor_pub
        .head
        .segment_id
        .as_ref()
        .unwrap()
        .0
        .to_string()
        .parse::<u64>()
        .unwrap();
    assert!(
        paid_segment > successor_segment && paid_segment - successor_segment <= 16,
        "bounded retained successor history"
    );
    for segment in successor_segment + 1..paid_segment {
        let ordinal = successor_ordinal + segment - successor_segment;
        let intermediate = capture_retained(&pic, id, &out, segment, ordinal);
        assert_eq!(
            intermediate.head.seal.as_ref().unwrap().input_count,
            0,
            "only the final successor segment applies the later payment"
        );
        std::fs::write(
            out.join(format!("{ordinal}-inputs.bin")),
            dtr_wire::encode(&Vec::<b2z_native::Input>::new()).unwrap(),
        )
        .unwrap();
    }
    let paid_ordinal = successor_ordinal + paid_segment - successor_segment;
    let (_, successor_paid_pub) = capture(&pic, id, &out, paid_ordinal);
    assert_eq!(
        successor_paid_pub.head.seal.as_ref().unwrap().input_count,
        1
    );
    let successor_events: Value =
        decode(&std::fs::read(out.join(format!("{paid_ordinal}-events.bin"))).unwrap()).unwrap();
    let successor_receipt = successor_events["receipts"]
        .as_array()
        .unwrap()
        .iter()
        .find(|row| row["position"]["$integer"] == successor_payment.to_string())
        .expect("one later Rules20 receipt");
    assert_eq!(successor_receipt["status"], "applied");
    assert_eq!(successor_receipt["actual_quantity"], 1);
    assert_eq!(
        successor_receipt["cannon"],
        if prepared_arrival {
            successor.next_cannon_id
        } else {
            expected_other_cannon
        }
    );
    assert!(successor_receipt["amount_used"]["$integer"] != "0");
    let expected_later =
        BTreeMap::from([(successor_payment, ("ACCEPTED".into(), 300_000_000, None))]);
    let later_input = super::delegation_installed::official_inputs(&pic, id, &expected_later)
        .into_iter()
        .map(|(payment, _)| b2z_native::Input {
            position: Int(payment.position.into()),
            payload_hex: hex(&payment.encode().unwrap()),
        })
        .collect::<Vec<_>>();
    std::fs::write(
        out.join(format!("{paid_ordinal}-inputs.bin")),
        dtr_wire::encode(&later_input).unwrap(),
    )
    .unwrap();
    let independent = std::process::Command::new("node")
        .current_dir(Path::new(env!("CARGO_MANIFEST_DIR")).join("../.."))
        .arg("tools/verify_rules20_installed_replay.mjs")
        .arg(&out)
        .arg(paid_ordinal.to_string())
        .output()
        .unwrap();
    assert!(
        independent.status.success(),
        "independent obstructed recovery replay: {}{}",
        String::from_utf8_lossy(&independent.stdout),
        String::from_utf8_lossy(&independent.stderr)
    );
    std::fs::write(
        out.join("obstructed-recovery-result.json"),
        serde_json::to_vec_pretty(&json!({
            "status":"PASS","old_manifest":publication.head.manifest_hash,
            "preparation_utc_day":preparation_utc_day,"commit_utc_day":commit_utc_day,
            "cross_utc":cross_utc,"resource_protection_checked":protect,
            "reserved_stage":reserved_stage,"partial_stage":partial_stage,
            "payment_arrived_during_prepared_recovery":prepared_arrival,
            "expired_delegate":expired_delegate,"expired_payment_position":expired_position,
            "resource_protection_probe_sha256":protect.then(|| dtr_wire::hash(&bytes("B2Z_RULES20_PROTECTION_PROBE_WASM"))),
            "recovery_manifest":recovered_publication.head.manifest_hash,
            "pending_count":pending_count,"grant_position":position,
            "later_payment_position":later_position,"extra_pending_positions":extra_positions,
            "admitted_cursor":status(&pic, id).source.admitted_to_exclusive,
            "received_e8s_at_transition":successor.received_e8s,
            "successor_payment_position":successor_payment,
            "successor_payment_applied":true,
            "received_e8s_after_successor_payment":arena_world(&pic, id).received_e8s,
            "successor_version":successor.version,
            "disposable_cycle_budget":{
                "recovery_capable_install_before":recovery_install_before_cycles,
                "recovery_capable_install_after":recovery_install_after_cycles,
                "recovery_commit_before":recovery_commit_before_cycles,
                "recovery_commit_after":recovery_commit_after_cycles,
                "compatible_reinstall_before":recovery_reinstall_before_cycles,
                "compatible_reinstall_after":recovery_reinstall_after_cycles,
                "rules20_commit_before":rules20_commit_before_cycles,
                "rules20_commit_after":rules20_commit_after_cycles
            }
        }))
        .unwrap(),
    )
    .unwrap();
}

#[test]
#[ignore = "exact installed Rules19 predecessor and valueless Rules20 Ledger/Index cutover"]
fn rules20_paid_epoch_and_recovery() {
    let out = PathBuf::from(std::env::var("S14_DEPLOYMENT_OUTPUT").unwrap()).join("rules20");
    std::fs::create_dir_all(&out).unwrap();
    let profile = bytes("B2Z_COST_PROFILE_WASM");
    let world = seed("two_ball").encode().unwrap();
    let digit_payer = (0..=u8::MAX)
        .map(|value| Principal::self_authenticating([value; 32]))
        .find(|p| {
            AccountIdentifier::new(p, &DEFAULT_SUBACCOUNT)
                .to_hex()
                .as_bytes()[0]
                .is_ascii_digit()
        })
        .unwrap();
    let later_payer = Principal::self_authenticating([10; 32]);
    let (pic, id, ledger, payer) = arena_setup_world_fee_clock_payers_options(
        profile,
        world,
        10_000,
        0,
        &[digit_payer, later_payer],
        true,
    );
    let compact = PathBuf::from(std::env::var("B2Z_COST_COMPACT_WASM").unwrap());
    assert_eq!(
        dtr_wire::hash(&std::fs::read(&compact).unwrap()),
        "b258ec234b9abd7db9e7b170c14e432b4d1ef2d9b2545632bddb58668a6095de"
    );
    compact_cutover(&pic, id, ledger, &compact, &out);
    // The cutover itself is a zero-time publication. Rules20 preparation
    // requires one complete predecessor gameplay interval after that epoch.
    playability_installed::one_tick(&pic, id);
    let installed = bytes("B2Z_RULES20_INSTALLED_WASM");
    assert_eq!(
        dtr_wire::hash(&installed),
        "b19e4ba3a11339b71dc20134bcfac525f63530461f11a593d7d880eb86b5bc90"
    );
    let candidate = bytes("B2Z_RULES20_CANDIDATE_WASM");
    let predecessor_publication = observe(&pic, id).0.publication;
    upgrade_during_recovery(&pic, id, &installed).unwrap();
    assert_eq!(observe(&pic, id).0.publication, predecessor_publication);
    let healthy_install_before_cycles = pic.cycle_balance(id);
    upgrade_during_recovery(&pic, id, &candidate).unwrap();
    let healthy_install_after_cycles = pic.cycle_balance(id);
    assert_eq!(observe(&pic, id).0.publication, predecessor_publication);
    // Before the durable epoch, the exact installed module remains a valid
    // recovery target; after activation it must fail rather than misdecode.
    upgrade_during_recovery(&pic, id, &installed).unwrap();
    upgrade_during_recovery(&pic, id, &candidate).unwrap();
    playability_installed::prepare(&pic, id, "prepare_rules20_transition");
    let mut ready = false;
    for _ in 0..1800 {
        let raw: Vec<u8> = get_query(
            &pic,
            id,
            "rules20_transition_status",
            encode_args(()).unwrap(),
        );
        let view: serde_json::Value = dtr_wire::decode(&raw).unwrap();
        if view["transition"]["phase"] == "ready" && transition_drained(&pic, id) {
            ready = true;
            break;
        }
        advance(&pic, 1000);
    }
    assert!(
        ready,
        "Rules20 source must drain to an official Ledger/Index cutoff"
    );
    let before = arena_world(&pic, id);
    let (before_obs, before_pub) = capture(&pic, id, &out, 0);
    let source_cursor = status(&pic, id).source.admitted_to_exclusive;
    let received = before.received_e8s.clone();
    let wrong = pic
        .update_call(
            id,
            controller(),
            "commit_rules20_transition",
            candid::encode_one("00".repeat(32)).unwrap(),
        )
        .unwrap();
    assert!(
        decode_one::<Result<Vec<u8>, String>>(&wrong)
            .unwrap()
            .is_err()
    );
    assert_eq!(observe(&pic, id).0.publication, before_obs.publication);
    // A same-ID restart preserves the prepared source fence and predecessor
    // publication before the authenticated commit.
    upgrade_during_recovery(&pic, id, &candidate).unwrap();
    assert_eq!(observe(&pic, id).0.publication, before_obs.publication);
    assert!(transition_drained(&pic, id));
    let day = b2z_protocol::economy17::DAY_NS;
    let prepared_ns = pic.get_time().as_nanos_since_unix_epoch();
    let midnight = (prepared_ns / day + 1) * day;
    pic.advance_time(Duration::from_nanos(midnight - prepared_ns + 1_000_000_000));
    let healthy_commit_before_cycles = pic.cycle_balance(id);
    let _: Vec<u8> = get_result(
        &pic,
        id,
        "commit_rules20_transition",
        candid::encode_one(before_pub.head.manifest_hash.clone()).unwrap(),
    );
    let healthy_commit_after_cycles = pic.cycle_balance(id);
    let after = arena_world(&pic, id);
    let (after_obs, after_pub) = capture(&pic, id, &out, 1);
    assert_eq!(
        after,
        b2z_native::delegation_v20::migrate_at(before.clone(), midnight).unwrap()
    );
    assert_eq!(
        after.economy_formula_start_ns,
        Some(Int((midnight + 2 * day).into()))
    );
    assert_eq!(after.received_e8s, received);
    assert_eq!(status(&pic, id).source.admitted_to_exclusive, source_cursor);
    assert_eq!(after_pub.head.logical_end, before_pub.head.logical_end);
    assert_eq!(
        after_pub.head.source_to_exclusive,
        before_pub.head.source_to_exclusive
    );
    assert_ne!(after_obs.publication, before_obs.publication);
    let _: Vec<u8> = get_result(
        &pic,
        id,
        "commit_rules20_transition",
        candid::encode_one(before_pub.head.manifest_hash.clone()).unwrap(),
    );
    assert_eq!(observe(&pic, id).0.publication, after_obs.publication);
    let before_segment = before_pub
        .head
        .segment_id
        .as_ref()
        .unwrap()
        .0
        .to_string()
        .parse::<u64>()
        .unwrap();
    let retained: Vec<u8> = get_query(
        &pic,
        id,
        "retained_publication",
        candid::encode_one(before_segment).unwrap(),
    );
    assert_eq!(retained, before_obs.publication);
    let current_hash = pic
        .canister_status(id, Some(controller()))
        .unwrap()
        .module_hash;
    assert!(upgrade_during_recovery(&pic, id, &installed).is_err());
    assert_eq!(
        pic.canister_status(id, Some(controller()))
            .unwrap()
            .module_hash,
        current_hash
    );
    assert_eq!(observe(&pic, id).0.publication, after_obs.publication);
    let healthy_reinstall_before_cycles = pic.cycle_balance(id);
    upgrade_during_recovery(&pic, id, &candidate).unwrap();
    let healthy_reinstall_after_cycles = pic.cycle_balance(id);
    assert_eq!(observe(&pic, id).0.publication, after_obs.publication);
    // Midnight crossed while the predecessor clock was paused. Observe and
    // independently verify the first successor economy checkpoint in order.
    for _ in 0..120 {
        advance(&pic, 1000);
        if observe(&pic, id).1.version == 9 {
            break;
        }
    }
    let (_, midnight_pub) = capture(&pic, id, &out, 2);
    assert_eq!(midnight_pub.version, 9);
    assert_eq!(midnight_pub.head.logical_end, after_pub.head.logical_end);
    assert_eq!(
        arena_world(&pic, id).economy_formula_start_ns,
        after.economy_formula_start_ns
    );
    playability_installed::configuration(&pic, id, 512);
    let position = transfer_text(&pic, ledger, payer, id, 1_000_000, b"NEW 0 1");
    let account = AccountIdentifier::new(&payer, &DEFAULT_SUBACCOUNT).to_hex();
    let previous_cannons = after.cannons.len();
    let mut applied = false;
    for _ in 0..240 {
        advance(&pic, 1000);
        let current = arena_world(&pic, id);
        if status(&pic, id).source.admitted_to_exclusive > position
            && current.cannons.len() == previous_cannons + 1
            && current.cannons.iter().any(|c| c.account == account)
        {
            assert_eq!(current.received_e8s.0, &received.0 + 1_000_000u64);
            applied = true;
            break;
        }
    }
    assert!(
        applied,
        "successor must execute a real indexed Ledger Join after activation"
    );
    let (_, paid_pub) = capture(&pic, id, &out, 3);
    let paid_events: Value = decode(&std::fs::read(out.join("3-events.bin")).unwrap()).unwrap();
    assert!(
        paid_events["events"]
            .as_array()
            .unwrap()
            .iter()
            .any(|event| event["kind"] == "purchase_completed" && event["status"] == "applied")
    );
    let save_inputs = |position: u64, ordinal: u64| {
        let expected = BTreeMap::from([(position, ("ACCEPTED".into(), 0, None))]);
        let inputs = super::delegation_installed::official_inputs(&pic, id, &expected)
            .into_iter()
            .map(|(payment, _)| b2z_native::Input {
                position: Int(payment.position.into()),
                payload_hex: hex(&payment.encode().unwrap()),
            })
            .collect::<Vec<_>>();
        std::fs::write(
            out.join(format!("{ordinal}-inputs.bin")),
            dtr_wire::encode(&inputs).unwrap(),
        )
        .unwrap();
    };
    save_inputs(position, 3);

    // The exact old module cannot publish this valid account as a map key.
    // Schema12 must apply and publish the genuine indexed grant as a row.
    let digit_account = AccountIdentifier::new(&digit_payer, &DEFAULT_SUBACCOUNT).to_hex();
    assert!(digit_account.as_bytes()[0].is_ascii_digit());
    let grant_memo = b2z_protocol::delegation::encode_authorization(
        &b2z_protocol::delegation::AuthorizationMemo::Grant(
            Principal::self_authenticating([77; 32]).as_slice().to_vec(),
        ),
    )
    .unwrap();
    let grant_position = transfer_text(&pic, ledger, digit_payer, id, 0, &grant_memo);
    let mut grant_applied = false;
    for _ in 0..300 {
        advance(&pic, 1000);
        let current = arena_world(&pic, id);
        let stored = match current.authorization.as_ref().unwrap() {
            b2z_native::delegation_v20::AuthorizationState::Rows(rows) => {
                rows.grants.iter().any(|row| row.account == digit_account)
            }
            _ => false,
        };
        if status(&pic, id).source.admitted_to_exclusive > grant_position && stored {
            assert!(status(&pic, id).run.last_error.is_none());
            grant_applied = true;
            break;
        }
    }
    assert!(
        grant_applied,
        "digit-leading grant must publish and remain usable"
    );
    let (_, grant_pub) = capture(&pic, id, &out, 4);
    save_inputs(grant_position, 4);

    // A subsequent independent payer must progress after the repaired grant.
    let later_account = AccountIdentifier::new(&later_payer, &DEFAULT_SUBACCOUNT).to_hex();
    let later_position = transfer_text(&pic, ledger, later_payer, id, 1_000_000, b"NEW 0 1");
    let mut later_applied = false;
    for _ in 0..300 {
        advance(&pic, 1000);
        let current = arena_world(&pic, id);
        if status(&pic, id).source.admitted_to_exclusive > later_position
            && current.cannons.iter().any(|c| c.account == later_account)
            && current.received_e8s.0 == &received.0 + 2_000_000u64
        {
            assert!(status(&pic, id).run.last_error.is_none());
            later_applied = true;
            break;
        }
    }
    assert!(
        later_applied,
        "later unrelated indexed payment must publish"
    );
    let (_, later_pub) = capture(&pic, id, &out, 5);
    save_inputs(later_position, 5);
    let independent = std::process::Command::new("node")
        .current_dir(Path::new(env!("CARGO_MANIFEST_DIR")).join("../.."))
        .arg("tools/verify_rules20_installed_replay.mjs")
        .arg(&out)
        .arg("5")
        .output()
        .unwrap();
    assert!(
        independent.status.success(),
        "independent successor replay: {}{}",
        String::from_utf8_lossy(&independent.stdout),
        String::from_utf8_lossy(&independent.stderr)
    );
    std::fs::write(
        out.join("results.json"),
        serde_json::to_vec_pretty(&json!({
            "status":"PASS","scope":"disposable exact Rules19 same-ID upgrade, authenticated Rules20 epoch, genuine Ledger/Index payments and digit-leading grant",
            "installed_wasm_sha256":dtr_wire::hash(&installed),
            "candidate_wasm_sha256":dtr_wire::hash(&candidate),
            "predecessor_publication_sha256":dtr_wire::hash(&before_obs.publication),
            "successor_publication_sha256":dtr_wire::hash(&after_obs.publication),
            "source_cursor_at_cutover":source_cursor,
            "post_cutover_payment_position":position,
            "post_cutover_publication":paid_pub.head.segment_id,
            "digit_leading_grant_position":grant_position,
            "digit_leading_grant_publication":grant_pub.head.segment_id,
            "later_unrelated_payment_position":later_position,
            "later_unrelated_publication":later_pub.head.segment_id,
            "old_module_rejected_after_epoch":true,
            "same_candidate_recovery":true,
            "disposable_cycle_budget":{
                "successor_install_before":healthy_install_before_cycles,
                "successor_install_after":healthy_install_after_cycles,
                "rules20_commit_before":healthy_commit_before_cycles,
                "rules20_commit_after":healthy_commit_after_cycles,
                "compatible_reinstall_before":healthy_reinstall_before_cycles,
                "compatible_reinstall_after":healthy_reinstall_after_cycles
            },
        })).unwrap(),
    ).unwrap();
}

#[test]
#[ignore = "disposable authenticated Rules20 high-population Ledger/Index tariff"]
fn rules20_paid_symbolic_population() {
    run_rules20_paid_symbolic_population(1001, Some(2_000_000_000), false);
}

#[test]
#[ignore = "disposable authenticated Rules20 threshold Ledger/Index tariff"]
fn rules20_paid_threshold_population() {
    run_rules20_paid_symbolic_population(1000, Some(1_000_000_000), false);
}

#[test]
#[ignore = "disposable authenticated Rules20 second doubling Ledger/Index tariff"]
fn rules20_paid_second_doubling_population() {
    run_rules20_paid_symbolic_population(1002, Some(4_000_000_000), false);
}

#[test]
#[ignore = "disposable authenticated Rules20 unrepresentable Ledger/Index tariff"]
fn rules20_paid_unrepresentable_population() {
    run_rules20_paid_symbolic_population(1035, None, false);
}

#[test]
#[ignore = "disposable authenticated first exponential grace Ledger/Index payment"]
fn rules20_paid_first_exponential_grace() {
    run_rules20_paid_symbolic_population(1001, Some(1_000_000), true);
}

#[test]
#[ignore = "disposable authenticated overflow-current linear grace Ledger/Index payment"]
fn rules20_paid_overflow_grace() {
    run_rules20_paid_symbolic_population(1035, Some(1_000_000), true);
}

#[test]
#[ignore = "disposable authenticated Rules20 personal Diverter inventory prices"]
fn rules20_paid_diverter_inventory() {
    run_rules20_paid_symbolic_population_mode(1001, Some(200_000_000), false, true, false, false);
}

#[test]
#[ignore = "genuine Ledger payment fills a representable Ball prefix before next-price overflow"]
fn rules20_paid_midbatch_overflow() {
    run_rules20_paid_symbolic_population(1037, None, false);
}

#[test]
#[ignore = "genuine Ledger block admitted after Index restart retains its earlier grace tariff"]
fn rules20_paid_delayed_index_grace() {
    run_rules20_paid_symbolic_population_mode(1001, Some(1_000_000), true, false, true, false);
}

#[test]
#[ignore = "genuine two-item Ball purchase resumes after an installed mid-batch restart"]
fn rules20_paid_interrupted_purchase() {
    run_rules20_paid_symbolic_population_mode(1000, Some(1_000_000_000), false, false, false, true);
}

fn run_rules20_paid_symbolic_population(target: u32, exact_price: Option<u64>, grace: bool) {
    run_rules20_paid_symbolic_population_mode(target, exact_price, grace, false, false, false);
}

fn run_rules20_paid_symbolic_population_mode(
    target: u32,
    exact_price: Option<u64>,
    grace: bool,
    diverter_inventory: bool,
    delayed_index: bool,
    interrupted_purchase: bool,
) {
    let expect_applied = exact_price.is_some();
    let out = PathBuf::from(std::env::var("S14_DEPLOYMENT_OUTPUT").unwrap()).join(format!(
        "rules20-symbolic-population-{target}{}{}{}",
        if diverter_inventory {
            "-diverter-inventory"
        } else {
            ""
        },
        if delayed_index { "-delayed-index" } else { "" },
        if interrupted_purchase {
            "-interrupted-purchase"
        } else {
            ""
        }
    ));
    std::fs::create_dir_all(&out).unwrap();
    let mut population = seed_symbolic_population(target);
    if diverter_inventory || target == 1037 {
        // The automatic Join island is deliberately small and has only one
        // legal spaced structure site. Use the genuine pre-existing active
        // player with broad territory for the second personal purchase.
        let old = population.cannons[0].account.clone();
        let account = AccountIdentifier::new(
            &Principal::self_authenticating([9; 32]),
            &DEFAULT_SUBACCOUNT,
        )
        .to_hex();
        for cannon in &mut population.cannons {
            if cannon.account == old {
                cannon.account = account.clone();
            }
        }
        for player in &mut population.playability.as_mut().unwrap().players {
            if player.account == old {
                player.account = account.clone();
            }
        }
        if diverter_inventory {
            population
                .deflectors
                .as_mut()
                .unwrap()
                .retain(|row| row.owner != 1);
        }
        population.validate().unwrap();
    }
    let fixture_payer = Principal::self_authenticating([99; 32]);
    let fixture_balance = if target == 1037 && !grace {
        13_000_000_000_000_000_000
    } else {
        5_000_000_000
    };
    let (pic, id, ledger, payer) = arena_setup_world_fee_clock_payers_balance(
        bytes("B2Z_COST_PROFILE_WASM"),
        population.encode().unwrap(),
        10_000,
        0,
        &[fixture_payer],
        true,
        fixture_balance,
    );
    let compact = PathBuf::from(std::env::var("B2Z_COST_COMPACT_WASM").unwrap());
    compact_cutover(&pic, id, ledger, &compact, &out);
    playability_installed::one_tick(&pic, id);
    let candidate = bytes("B2Z_RULES20_CANDIDATE_WASM");
    upgrade_during_recovery(&pic, id, &candidate).unwrap();
    playability_installed::prepare(&pic, id, "prepare_rules20_transition");
    let mut ready = false;
    for _ in 0..1800 {
        let raw: Vec<u8> = get_query(
            &pic,
            id,
            "rules20_transition_status",
            encode_args(()).unwrap(),
        );
        let view: serde_json::Value = dtr_wire::decode(&raw).unwrap();
        if view["transition"]["phase"] == "ready" && transition_drained(&pic, id) {
            ready = true;
            break;
        }
        advance(&pic, 1000);
    }
    assert!(ready, "high-population source must drain before epoch");
    let (_, before_pub) = capture(&pic, id, &out, 0);
    let _: Vec<u8> = get_result(
        &pic,
        id,
        "commit_rules20_transition",
        candid::encode_one(before_pub.head.manifest_hash).unwrap(),
    );
    let after = arena_world(&pic, id);
    assert_eq!(after.version, 12);
    assert_eq!(b2z_native::economy17::population(&after), target);
    let formula_start =
        b2z_native::playability::elapsed(after.economy_formula_start_ns.as_ref().unwrap()).unwrap();
    let first_boundary = formula_start - b2z_protocol::economy17::DAY_NS;
    let now = pic.get_time().as_nanos_since_unix_epoch();
    assert!(now < first_boundary);
    advance(&pic, (first_boundary + 1_000_000_000 - now) / 1_000_000);
    playability_installed::one_tick(&pic, id);
    let observed = arena_world(&pic, id);
    assert_eq!(
        observed
            .economy
            .as_ref()
            .unwrap()
            .snapshots
            .last()
            .unwrap()
            .population,
        target
    );
    let now = pic.get_time().as_nanos_since_unix_epoch();
    assert!(now < formula_start);
    // Isolate the current formula. A separate grace test must exercise
    // fallback to the previous linear tariff for the same valid payment.
    let block_offset = if grace {
        1_000_000_000
    } else {
        b2z_protocol::economy17::GRACE_NS + 1_000_000_000
    };
    advance(&pic, (formula_start + block_offset - now) / 1_000_000);
    let live_population = b2z_native::economy17::population(&arena_world(&pic, id));
    assert!(
        live_population < target,
        "expired dormant accounts must lower the live population"
    );
    let (_, before_payment) = capture(&pic, id, &out, 1);
    let amount = exact_price.unwrap_or(2_000_000_000);
    let inventory_player = diverter_inventory.then(|| {
        arena_world(&pic, id)
            .playability
            .as_ref()
            .unwrap()
            .players
            .iter()
            .find(|row| row.account == AccountIdentifier::new(&payer, &DEFAULT_SUBACCOUNT).to_hex())
            .unwrap()
            .id
    });
    let first_diverter_site = inventory_player.map(|player| {
        let before = arena_world(&pic, id);
        (0..before.cell_count())
            .find(|&cell| {
                before.player_at(cell) == Some(player)
                    && b2z_native::context_structures::site_reason(
                        &before, player, cell, None, true, true,
                    )
                    .unwrap()
                    .is_none()
            })
            .expect("existing active player's first legal Diverter site")
    });
    let first_memo = first_diverter_site
        .map(|site| format!("DEFLECT {site} N"))
        .unwrap_or_else(|| {
            if target == 1037 {
                let before = arena_world(&pic, id);
                let account = AccountIdentifier::new(&payer, &DEFAULT_SUBACCOUNT).to_hex();
                let player = before
                    .playability
                    .as_ref()
                    .unwrap()
                    .players
                    .iter()
                    .find(|row| row.account == account)
                    .unwrap()
                    .id;
                let site = (0..before.cell_count())
                    .find(|&cell| {
                        before.player_at(cell) == Some(player)
                            && b2z_native::context_structures::site_reason(
                                &before, player, cell, None, false, true,
                            )
                            .unwrap()
                            .is_none()
                    })
                    .expect("existing owner's legal Cannon site for overflow probe");
                format!("NEW 0 1 {site}")
            } else {
                "NEW 0 1".into()
            }
        });
    let index = status(&pic, id).source.index;
    if delayed_index {
        pic.stop_canister(index, Some(controller())).unwrap();
    }
    let position = transfer_text(&pic, ledger, payer, id, amount, first_memo.as_bytes());
    let before_cannons = observed.cannons.len();
    let before_deflectors = observed.deflectors.as_ref().unwrap().len();
    let mut indexed = false;
    if !delayed_index {
        for _ in 0..600 {
            advance(&pic, 1000);
            if status(&pic, id).source.admitted_to_exclusive > position {
                assert_eq!(arena_world(&pic, id).cannons.len(), before_cannons);
                indexed = true;
                break;
            }
        }
    }
    if grace {
        // The original Ledger block time remains within the linear grace
        // window even though execution starts after that window has closed.
        advance(
            &pic,
            (b2z_protocol::economy17::GRACE_NS + 1_000_000_000) / 1_000_000,
        );
        assert!(
            pic.get_time().as_nanos_since_unix_epoch()
                > formula_start + b2z_protocol::economy17::GRACE_NS
        );
    }
    if delayed_index {
        assert!(
            status(&pic, id).source.admitted_to_exclusive <= position,
            "stopped Index cannot admit the new Ledger block"
        );
        pic.start_canister(index, Some(controller())).unwrap();
        for _ in 0..600 {
            advance(&pic, 1000);
            if status(&pic, id).source.admitted_to_exclusive > position {
                assert_eq!(arena_world(&pic, id).cannons.len(), before_cannons);
                indexed = true;
                break;
            }
        }
    }
    assert!(indexed, "paused source must index the genuine payment");
    let before_segments = status(&pic, id).run.completed_segments;
    playability_installed::configuration(&pic, id, 512);
    let mut published = false;
    for _ in 0..600 {
        advance(&pic, 1000);
        let current = arena_world(&pic, id);
        if status(&pic, id).run.completed_segments > before_segments {
            assert!(status(&pic, id).run.last_error.is_none());
            assert_eq!(
                current.cannons.len(),
                before_cannons + usize::from(expect_applied && !diverter_inventory)
            );
            assert_eq!(
                current.deflectors.as_ref().unwrap().len(),
                before_deflectors + usize::from(expect_applied && diverter_inventory)
            );
            published = true;
            break;
        }
    }
    assert!(
        published,
        "authentic high-population Ledger receipt must publish"
    );
    let (_, paid_pub) = capture(&pic, id, &out, 2);
    let paid_events: Value = decode(&std::fs::read(out.join("2-events.bin")).unwrap()).unwrap();
    let receipt = paid_events["receipts"]
        .as_array()
        .unwrap()
        .iter()
        .find(|row| row["position"]["$integer"] == position.to_string())
        .expect("genuine payment receipt");
    assert_eq!(receipt["status"] == "applied", expect_applied);
    if grace {
        let recorded_ns = receipt["ledger_recorded_ns"]["$integer"]
            .as_str()
            .unwrap()
            .parse::<u64>()
            .unwrap();
        assert!(recorded_ns >= formula_start);
        assert!(recorded_ns < formula_start + b2z_protocol::economy17::GRACE_NS);
    }
    assert_eq!(
        receipt["price_tariff"]["formula"],
        if grace { "linear" } else { "exponential" }
    );
    if grace {
        assert_eq!(receipt["price_tariff"]["multiplier"], 1);
    } else {
        assert_eq!(receipt["price_tariff"]["population"], target);
    }
    if expect_applied {
        assert_eq!(receipt["amount_used"]["$integer"], amount.to_string());
        if diverter_inventory {
            assert!(receipt["per_item_prices"].is_null());
        } else {
            assert_eq!(
                receipt["per_item_prices"][0]["$integer"],
                amount.to_string()
            );
        }
    } else {
        assert_eq!(receipt["amount_used"]["$integer"], "0");
        assert_eq!(receipt["remainder"]["$integer"], amount.to_string());
    }
    let expected = BTreeMap::from([(position, ("ACCEPTED".into(), 0, None))]);
    let inputs = super::delegation_installed::official_inputs(&pic, id, &expected)
        .into_iter()
        .map(|(payment, _)| b2z_native::Input {
            position: Int(payment.position.into()),
            payload_hex: hex(&payment.encode().unwrap()),
        })
        .collect::<Vec<_>>();
    std::fs::write(out.join("2-inputs.bin"), dtr_wire::encode(&inputs).unwrap()).unwrap();
    let independent = std::process::Command::new("node")
        .current_dir(Path::new(env!("CARGO_MANIFEST_DIR")).join("../.."))
        .arg("tools/verify_rules20_paid_segment.mjs")
        .arg(&out)
        .output()
        .unwrap();
    assert!(
        independent.status.success(),
        "independent tariff replay: {}{}",
        String::from_utf8_lossy(&independent.stdout),
        String::from_utf8_lossy(&independent.stderr)
    );
    let overflow_batch = if target == 1037 && !grace {
        pause(&pic, id);
        let before = arena_world(&pic, id);
        let account = AccountIdentifier::new(&payer, &DEFAULT_SUBACCOUNT).to_hex();
        let player = before
            .playability
            .as_ref()
            .unwrap()
            .players
            .iter()
            .find(|row| row.account == account)
            .unwrap()
            .id;
        let cannon = before
            .cannons
            .iter()
            .find(|row| row.account == account)
            .unwrap()
            .id;
        let held = before
            .balls
            .iter()
            .filter(|ball| ball.owner == player)
            .count() as u32;
        assert_eq!(held, 2);
        let first = b2z_native::economy20::marginal_price(
            b2z_protocol::economy17::BALL_BASE_E8S,
            target,
            held,
        )
        .unwrap();
        assert_eq!(first, 12_369_505_812_480_000_000);
        assert!(
            b2z_native::economy20::marginal_price(
                b2z_protocol::economy17::BALL_BASE_E8S,
                target,
                held + 1,
            )
            .is_none()
        );
        let position = transfer_text(
            &pic,
            ledger,
            payer,
            id,
            first,
            format!("FIRE {cannon} 0 2").as_bytes(),
        );
        for _ in 0..600 {
            advance(&pic, 1000);
            if status(&pic, id).source.admitted_to_exclusive > position {
                break;
            }
        }
        assert!(status(&pic, id).source.admitted_to_exclusive > position);
        assert_eq!(arena_world(&pic, id), before);
        let (_, prior) = capture(&pic, id, &out, 3);
        let segment = status(&pic, id).run.completed_segments;
        playability_installed::configuration(&pic, id, 512);
        for _ in 0..600 {
            advance(&pic, 1000);
            if status(&pic, id).run.completed_segments > segment {
                break;
            }
        }
        assert_eq!(status(&pic, id).run.completed_segments, segment + 1);
        let (_, publication) = capture(&pic, id, &out, 4);
        assert_eq!(
            publication.head.segment_id.as_ref().unwrap(),
            &Int(&prior.head.segment_id.as_ref().unwrap().0 + 1u32)
        );
        let events: Value = decode(&std::fs::read(out.join("4-events.bin")).unwrap()).unwrap();
        let receipt = events["receipts"]
            .as_array()
            .unwrap()
            .iter()
            .find(|row| row["position"]["$integer"] == position.to_string())
            .unwrap();
        assert_eq!(receipt["status"], "partially_applied");
        assert_eq!(receipt["actual_quantity"], 1);
        assert_eq!(receipt["requested_quantity"], 2);
        assert_eq!(receipt["amount_used"]["$integer"], first.to_string());
        assert_eq!(receipt["per_item_prices"][0]["$integer"], first.to_string());
        assert_eq!(receipt["price_tariff"]["population"], target);
        let expected = BTreeMap::from([(position, ("ACCEPTED".into(), 0, None))]);
        let inputs = super::delegation_installed::official_inputs(&pic, id, &expected)
            .into_iter()
            .map(|(payment, _)| b2z_native::Input {
                position: Int(payment.position.into()),
                payload_hex: hex(&payment.encode().unwrap()),
            })
            .collect::<Vec<_>>();
        std::fs::write(out.join("4-inputs.bin"), dtr_wire::encode(&inputs).unwrap()).unwrap();
        let independent = std::process::Command::new("node")
            .current_dir(Path::new(env!("CARGO_MANIFEST_DIR")).join("../.."))
            .arg("tools/verify_rules20_paid_batch.mjs")
            .arg(&out)
            .arg("overflow")
            .output()
            .unwrap();
        assert!(
            independent.status.success(),
            "independent overflow batch: {}{}",
            String::from_utf8_lossy(&independent.stdout),
            String::from_utf8_lossy(&independent.stderr)
        );
        json!({"position":position,"held_before":held,"first_price_e8s":first,
            "actual_quantity":1,"requested_quantity":2,"independent_quote_and_replay":true})
    } else {
        Value::Null
    };
    let partial_batch = if target == 1000 && !grace {
        pause(&pic, id);
        let before_batch = arena_world(&pic, id);
        let payer_account = AccountIdentifier::new(&payer, &DEFAULT_SUBACCOUNT).to_hex();
        let player = before_batch
            .playability
            .as_ref()
            .unwrap()
            .players
            .iter()
            .find(|row| row.account == payer_account)
            .unwrap()
            .id;
        let cannon = before_batch
            .cannons
            .iter()
            .find(|row| row.account == payer_account)
            .unwrap()
            .id;
        let held = before_batch
            .balls
            .iter()
            .filter(|ball| ball.owner == player)
            .count() as u32;
        let prices = (0..3)
            .map(|n| {
                b2z_native::economy20::marginal_price(
                    b2z_protocol::economy17::BALL_BASE_E8S,
                    target,
                    held + n,
                )
                .unwrap()
            })
            .collect::<Vec<_>>();
        let amount = prices[0] + prices[1];
        assert!(amount < prices.iter().sum::<u64>());
        let memo = format!("FIRE {cannon} 0 3");
        let position = transfer_text(&pic, ledger, payer, id, amount, memo.as_bytes());
        for _ in 0..600 {
            advance(&pic, 1000);
            if status(&pic, id).source.admitted_to_exclusive > position {
                break;
            }
        }
        assert!(status(&pic, id).source.admitted_to_exclusive > position);
        let (_, prior_batch) = capture(&pic, id, &out, 3);
        let before_segments = status(&pic, id).run.completed_segments;
        if interrupted_purchase {
            let probe = bytes("B2Z_RULES20_PROTECTION_PROBE_WASM");
            upgrade_during_recovery(&pic, id, &probe).unwrap();
            let revision = status(&pic, id).revision;
            let _: Status = get_result(
                &pic,
                id,
                "test_apply",
                encode_args((
                    revision,
                    dtr_wire::encode(&Action::Seal {
                        logical_end: Int(&prior_batch.head.logical_end.0 + 1u32),
                    })
                    .unwrap(),
                ))
                .unwrap(),
            );
            let sealed: Option<(String, u16, u16)> =
                get_query(&pic, id, "test_purchase_progress", encode_args(()).unwrap());
            assert_eq!(
                sealed.as_ref().map(|row| row.2),
                Some(1),
                "sealed stage must retain the genuine Ball payment"
            );
            let mut priced_one = false;
            let mut last_progress = None;
            for step in 0..600 {
                let revision = status(&pic, id).revision;
                let _: Status = get_result(
                    &pic,
                    id,
                    "test_apply",
                    encode_args((
                        revision,
                        dtr_wire::encode(&Action::Step { budget: 1 }).unwrap(),
                    ))
                    .unwrap(),
                );
                let progress: Option<(String, u16, u16)> =
                    get_query(&pic, id, "test_purchase_progress", encode_args(()).unwrap());
                if step % 50 == 0
                    || progress
                        .as_ref()
                        .is_some_and(|(phase, _, _)| phase == "v6_purchase")
                {
                    eprintln!("purchase stage step {step}: {progress:?}");
                }
                if progress
                    .as_ref()
                    .is_some_and(|(phase, n, _)| phase == "v6_purchase" && *n == 1)
                {
                    priced_one = true;
                    break;
                }
                last_progress = progress;
            }
            assert!(
                priced_one,
                "durable cursor must contain exactly one priced Ball, last={last_progress:?}"
            );
            assert_eq!(
                observe(&pic, id).0.publication,
                std::fs::read(out.join("3-publication.bin")).unwrap()
            );
            upgrade_during_recovery(&pic, id, &candidate).unwrap();
            assert_eq!(arena_world(&pic, id), before_batch);
            assert_eq!(
                observe(&pic, id).0.publication,
                std::fs::read(out.join("3-publication.bin")).unwrap()
            );
        }
        playability_installed::configuration(&pic, id, 512);
        for _ in 0..600 {
            advance(&pic, 1000);
            if status(&pic, id).run.completed_segments > before_segments {
                break;
            }
        }
        assert_eq!(status(&pic, id).run.completed_segments, before_segments + 1);
        let (_, batch_pub) = capture(&pic, id, &out, 4);
        assert_eq!(
            batch_pub.head.segment_id.as_ref().unwrap(),
            &Int(&prior_batch.head.segment_id.as_ref().unwrap().0 + 1u32)
        );
        let event_log: Value = decode(&std::fs::read(out.join("4-events.bin")).unwrap()).unwrap();
        let receipt = event_log["receipts"]
            .as_array()
            .unwrap()
            .iter()
            .find(|row| row["position"]["$integer"] == position.to_string())
            .unwrap();
        assert_eq!(receipt["status"], "partially_applied");
        assert_eq!(receipt["actual_quantity"], 2);
        assert_eq!(receipt["requested_quantity"], 3);
        assert_eq!(receipt["amount_used"]["$integer"], amount.to_string());
        assert_eq!(receipt["price_tariff"]["formula"], "exponential");
        assert_eq!(receipt["price_tariff"]["population"], 1000);
        assert_eq!(
            receipt["per_item_prices"][0]["$integer"],
            prices[0].to_string()
        );
        assert_eq!(
            receipt["per_item_prices"][1]["$integer"],
            prices[1].to_string()
        );
        let expected = BTreeMap::from([(position, ("ACCEPTED".into(), 0, None))]);
        let inputs = super::delegation_installed::official_inputs(&pic, id, &expected)
            .into_iter()
            .map(|(payment, _)| b2z_native::Input {
                position: Int(payment.position.into()),
                payload_hex: hex(&payment.encode().unwrap()),
            })
            .collect::<Vec<_>>();
        std::fs::write(out.join("4-inputs.bin"), dtr_wire::encode(&inputs).unwrap()).unwrap();
        let independent = std::process::Command::new("node")
            .current_dir(Path::new(env!("CARGO_MANIFEST_DIR")).join("../.."))
            .arg("tools/verify_rules20_paid_batch.mjs")
            .arg(&out)
            .output()
            .unwrap();
        assert!(
            independent.status.success(),
            "independent paid batch: {}",
            String::from_utf8_lossy(&independent.stderr)
        );
        json!({"position":position,"held_before":held,"prices":prices,"paid_e8s":amount,
            "actual_quantity":2,"requested_quantity":3,"independent_quote_and_replay":true})
    } else {
        Value::Null
    };
    let personal_cannon = if target == 1000 && !grace {
        pause(&pic, id);
        let before = arena_world(&pic, id);
        let account = AccountIdentifier::new(&payer, &DEFAULT_SUBACCOUNT).to_hex();
        let player = before
            .playability
            .as_ref()
            .unwrap()
            .players
            .iter()
            .find(|row| row.account == account)
            .unwrap()
            .id;
        let held = before
            .cannons
            .iter()
            .filter(|row| row.account == account)
            .count();
        assert_eq!(held, 1);
        let site = (0..before.cell_count())
            .find(|&cell| {
                before.player_at(cell) == Some(player)
                    && b2z_native::context_structures::site_reason(
                        &before, player, cell, None, false, true,
                    )
                    .unwrap()
                    .is_none()
            })
            .expect("active player's legal explicit additional Cannon site");
        let price = b2z_native::economy20::marginal_price(
            b2z_protocol::economy17::CANNON_BASE_E8S,
            target,
            held as u32,
        )
        .unwrap();
        assert_eq!(price, 4_000_000_000);
        // The fixture payer began with 50 valueless test ICP. Replenish it
        // from another fixture account after the first Cannon and Ball batch.
        // This ordinary Ledger transfer does not target B2Z and must not
        // appear as a gameplay input at the next sparse source position.
        let unrelated = transfer_text(
            &pic,
            ledger,
            Principal::self_authenticating([99; 32]),
            payer,
            200_000_000,
            b"FIXTURE FUNDING",
        );
        let position = transfer_text(
            &pic,
            ledger,
            payer,
            id,
            price,
            format!("NEW 0 1 {site}").as_bytes(),
        );
        assert!(position > unrelated);
        for _ in 0..600 {
            advance(&pic, 1000);
            if status(&pic, id).source.admitted_to_exclusive > position {
                break;
            }
        }
        assert!(status(&pic, id).source.admitted_to_exclusive > position);
        assert_eq!(arena_world(&pic, id), before);
        let previous: Publication =
            decode(&std::fs::read(out.join("4-publication.bin")).unwrap()).unwrap();
        let before_segments = status(&pic, id).run.completed_segments;
        playability_installed::configuration(&pic, id, 512);
        for _ in 0..600 {
            advance(&pic, 1000);
            if status(&pic, id).run.completed_segments > before_segments {
                break;
            }
        }
        assert_eq!(status(&pic, id).run.completed_segments, before_segments + 1);
        let (_, publication) = capture(&pic, id, &out, 5);
        assert_eq!(
            publication.head.segment_id.as_ref().unwrap(),
            &Int(&previous.head.segment_id.as_ref().unwrap().0 + 1u32)
        );
        let events: Value = decode(&std::fs::read(out.join("5-events.bin")).unwrap()).unwrap();
        let receipt = events["receipts"]
            .as_array()
            .unwrap()
            .iter()
            .find(|row| row["position"]["$integer"] == position.to_string())
            .unwrap();
        assert_eq!(receipt["status"], "applied");
        assert_eq!(receipt["amount_used"]["$integer"], price.to_string());
        assert_eq!(receipt["per_item_prices"][0]["$integer"], price.to_string());
        assert_eq!(receipt["price_tariff"]["formula"], "exponential");
        assert_eq!(receipt["price_tariff"]["population"], target);
        assert_eq!(
            arena_world(&pic, id)
                .cannons
                .iter()
                .filter(|row| row.account == account)
                .count(),
            2
        );
        let expected = BTreeMap::from([(position, ("ACCEPTED".into(), 0, None))]);
        let inputs = super::delegation_installed::official_inputs(&pic, id, &expected)
            .into_iter()
            .map(|(payment, _)| b2z_native::Input {
                position: Int(payment.position.into()),
                payload_hex: hex(&payment.encode().unwrap()),
            })
            .collect::<Vec<_>>();
        std::fs::write(out.join("5-inputs.bin"), dtr_wire::encode(&inputs).unwrap()).unwrap();
        let independent = std::process::Command::new("node")
            .current_dir(Path::new(env!("CARGO_MANIFEST_DIR")).join("../.."))
            .arg("tools/verify_rules20_paid_segment.mjs")
            .arg(&out)
            .arg("5")
            .output()
            .unwrap();
        assert!(
            independent.status.success(),
            "independent second Cannon quote and replay: {}{}",
            String::from_utf8_lossy(&independent.stdout),
            String::from_utf8_lossy(&independent.stderr)
        );
        json!({"ledger_position":position,"held_before":held,"site":site,
            "price_e8s":price,"independent_quote_and_replay":true})
    } else {
        Value::Null
    };
    let personal_diverters = if diverter_inventory {
        let account = AccountIdentifier::new(&payer, &DEFAULT_SUBACCOUNT).to_hex();
        let mut purchased = Vec::new();
        for held in 1..2u32 {
            pause(&pic, id);
            let before = arena_world(&pic, id);
            let player = before
                .playability
                .as_ref()
                .unwrap()
                .players
                .iter()
                .find(|row| row.account == account)
                .unwrap()
                .id;
            assert_eq!(
                before
                    .deflectors
                    .iter()
                    .flatten()
                    .filter(|row| row.owner == player)
                    .count(),
                held as usize
            );
            let site = (0..before.cell_count())
                .find(|&cell| {
                    before.player_at(cell) == Some(player)
                        && b2z_native::context_structures::site_reason(
                            &before, player, cell, None, true, true,
                        )
                        .unwrap()
                        .is_none()
                })
                .expect("active player's legal Diverter site");
            let price = b2z_native::economy20::marginal_price(
                b2z_protocol::economy17::DIVERTER_BASE_E8S,
                target,
                held,
            )
            .unwrap();
            assert_eq!(price, if held == 0 { 200_000_000 } else { 800_000_000 });
            let position = transfer_text(
                &pic,
                ledger,
                payer,
                id,
                price,
                format!("DEFLECT {site} N").as_bytes(),
            );
            for _ in 0..600 {
                advance(&pic, 1000);
                if status(&pic, id).source.admitted_to_exclusive > position {
                    break;
                }
            }
            assert!(status(&pic, id).source.admitted_to_exclusive > position);
            assert_eq!(arena_world(&pic, id), before);
            let ordinal = held + 2;
            let previous: Publication = decode(
                &std::fs::read(out.join(format!("{}-publication.bin", ordinal - 1))).unwrap(),
            )
            .unwrap();
            let before_segments = status(&pic, id).run.completed_segments;
            playability_installed::configuration(&pic, id, 512);
            for _ in 0..600 {
                advance(&pic, 1000);
                if status(&pic, id).run.completed_segments > before_segments {
                    break;
                }
            }
            assert_eq!(status(&pic, id).run.completed_segments, before_segments + 1);
            let (_, publication) = capture(&pic, id, &out, u64::from(ordinal));
            assert_eq!(
                publication.head.segment_id.as_ref().unwrap(),
                &Int(&previous.head.segment_id.as_ref().unwrap().0 + 1u32)
            );
            let events: Value =
                decode(&std::fs::read(out.join(format!("{ordinal}-events.bin"))).unwrap()).unwrap();
            let receipt = events["receipts"]
                .as_array()
                .unwrap()
                .iter()
                .find(|row| row["position"]["$integer"] == position.to_string())
                .unwrap();
            assert_eq!(receipt["status"], "applied");
            assert_eq!(receipt["amount_used"]["$integer"], price.to_string());
            assert!(receipt["per_item_prices"].is_null());
            assert_eq!(receipt["price_tariff"]["formula"], "exponential");
            assert_eq!(receipt["price_tariff"]["population"], target);
            assert_eq!(
                arena_world(&pic, id)
                    .deflectors
                    .iter()
                    .flatten()
                    .filter(|row| row.owner == player)
                    .count(),
                held as usize + 1
            );
            let expected = BTreeMap::from([(position, ("ACCEPTED".into(), 0, None))]);
            let inputs = super::delegation_installed::official_inputs(&pic, id, &expected)
                .into_iter()
                .map(|(payment, _)| b2z_native::Input {
                    position: Int(payment.position.into()),
                    payload_hex: hex(&payment.encode().unwrap()),
                })
                .collect::<Vec<_>>();
            std::fs::write(
                out.join(format!("{ordinal}-inputs.bin")),
                dtr_wire::encode(&inputs).unwrap(),
            )
            .unwrap();
            let independent = std::process::Command::new("node")
                .current_dir(Path::new(env!("CARGO_MANIFEST_DIR")).join("../.."))
                .arg("tools/verify_rules20_paid_segment.mjs")
                .arg(&out)
                .arg(ordinal.to_string())
                .output()
                .unwrap();
            assert!(
                independent.status.success(),
                "independent personal Diverter quote and replay: {}{}",
                String::from_utf8_lossy(&independent.stdout),
                String::from_utf8_lossy(&independent.stderr)
            );
            purchased.push(json!({"position":position,"held_before":held,"site":site,
                "price_e8s":price,"independent_quote_and_replay":true}));
        }
        json!(purchased)
    } else {
        Value::Null
    };
    std::fs::write(
        out.join("results.json"),
        serde_json::to_vec_pretty(&json!({
            "status":"PASS", "population":target, "live_population_at_payment":live_population, "payment_e8s":amount,
            "ledger_position":position, "candidate_sha256":dtr_wire::hash(&candidate),
            "formula_start_ns":formula_start, "publication":paid_pub.head.segment_id,
            "predecessor_publication":before_payment.head.segment_id,
            "receipt_tariff":if grace { "linear" } else { "exponential" },
            "grace_block_time_before_execution_after_window":grace,
            "receipt_reason":receipt["reason"],
            "applied":expect_applied, "independent_replay":true,"partial_batch":partial_batch,
            "personal_cannon":personal_cannon,"personal_diverters":personal_diverters,
            "overflow_batch":overflow_batch,
            "diverter_inventory":diverter_inventory,
            "delayed_index":delayed_index,
        }))
        .unwrap(),
    )
    .unwrap();
}

#[test]
#[ignore = "disposable exact Rules19 to Rules20 paid construction over Balls"]
fn rules20_paid_construction_over_existing_balls() {
    run_rules20_paid_construction_over_existing_balls(false, false);
}

#[test]
#[ignore = "disposable installed passage exception survives same-ID restart"]
fn rules20_paid_passage_restart() {
    run_rules20_paid_construction_over_existing_balls(true, false);
}

#[test]
#[ignore = "disposable installed paid construction gives each overlapping Ball its own passage row"]
fn rules20_paid_multiple_overlapping_balls() {
    run_rules20_paid_construction_over_existing_balls(false, true);
}

#[test]
#[ignore = "disposable installed paid structure and Ball destruction by corridor capture annihilation"]
fn rules20_paid_passage_topology_destruction() {
    let out = PathBuf::from(std::env::var("S14_DEPLOYMENT_OUTPUT").unwrap())
        .join("rules20-passage-topology-destruction");
    std::fs::create_dir_all(&out).unwrap();
    let payer = Principal::self_authenticating([9; 32]);
    let payer_account = AccountIdentifier::new(&payer, &DEFAULT_SUBACCOUNT).to_hex();
    let foreign_account = "02".repeat(32);
    let mut initial = seed("two_ball");
    let time = initial.time.0.to_integer();
    let width = initial.width;
    let cell = |x: usize, y: usize| y * width + x;
    let site = cell(500, 500);
    initial.ownership =
        Some(world::ScaledOwnership::from_32x32(vec![0; 1024], width, initial.height).unwrap());
    initial.deflectors.as_mut().unwrap().clear();
    for y in 490..=500 {
        initial.set_owner(cell(500, y), 1).unwrap();
    }
    for y in 492..=495 {
        for x in 496..=499 {
            initial.set_owner(cell(x, y), 2).unwrap();
        }
    }
    initial.cannons[0].cell = cell(500, 490);
    initial.cannons[0].account = payer_account.clone();
    initial.cannons[1].cell = cell(496, 492);
    initial.cannons[1].account = foreign_account.clone();
    let play = initial.playability.as_mut().unwrap();
    play.players[0].account = payer_account;
    play.players.push(playability::Player {
        id: 2,
        account: foreign_account,
    });
    play.territories.push(Territory { id: 2, player: 2 });
    play.next_player_id = 3;
    play.next_territory_id = 3;
    play.lifecycle[1].player = 2;
    let defender = &mut initial.balls[0];
    defender.cell = site;
    defender.vx = 1;
    defender.vy = 0;
    defender.den = Some(Int(1.into()));
    defender.x0 = Int(Int((500 * 1024 + 512).into()).0 - &time);
    defender.y0 = Int((500 * 1024 + 512).into());
    let attacker = &mut initial.balls[1];
    attacker.owner = 2;
    attacker.cell = cell(496, 495);
    attacker.vx = 256;
    attacker.vy = 0;
    attacker.den = Some(Int(1.into()));
    attacker.x0 = Int(Int((496 * 1024 + 512).into()).0 - &time * 256u32);
    attacker.y0 = Int((495 * 1024 + 512).into());
    initial.validate().unwrap();

    let (pic, id, ledger, actual_payer) = arena_setup_world_fee_clock_payers_options(
        bytes("B2Z_COST_PROFILE_WASM"),
        initial.encode().unwrap(),
        10_000,
        0,
        &[],
        true,
    );
    assert_eq!(actual_payer, payer);
    let compact = PathBuf::from(std::env::var("B2Z_COST_COMPACT_WASM").unwrap());
    compact_cutover(&pic, id, ledger, &compact, &out);
    playability_installed::one_tick(&pic, id);
    let installed = bytes("B2Z_RULES20_INSTALLED_WASM");
    let candidate = bytes("B2Z_RULES20_CANDIDATE_WASM");
    upgrade_during_recovery(&pic, id, &installed).unwrap();
    upgrade_during_recovery(&pic, id, &candidate).unwrap();
    playability_installed::prepare(&pic, id, "prepare_rules20_transition");
    let mut ready = false;
    for _ in 0..1800 {
        let raw: Vec<u8> = get_query(
            &pic,
            id,
            "rules20_transition_status",
            encode_args(()).unwrap(),
        );
        let view: Value = dtr_wire::decode(&raw).unwrap();
        if view["transition"]["phase"] == "ready" && transition_drained(&pic, id) {
            ready = true;
            break;
        }
        advance(&pic, 1000);
    }
    assert!(ready);
    let (_, predecessor) = capture(&pic, id, &out, 0);
    let _: Vec<u8> = get_result(
        &pic,
        id,
        "commit_rules20_transition",
        candid::encode_one(predecessor.head.manifest_hash).unwrap(),
    );
    assert_eq!(arena_world(&pic, id).version, 12);
    let (_, epoch) = capture(&pic, id, &out, 1);
    pause(&pic, id);
    let payment = transfer_text(
        &pic,
        ledger,
        payer,
        id,
        10_000_000,
        format!("DEFLECT {site} N").as_bytes(),
    );
    for _ in 0..300 {
        advance(&pic, 1000);
        if status(&pic, id).source.admitted_to_exclusive > payment {
            break;
        }
    }
    assert!(status(&pic, id).source.admitted_to_exclusive > payment);
    playability_installed::configuration(&pic, id, 512);
    let mut built = false;
    for _ in 0..300 {
        advance(&pic, 1000);
        let w = arena_world(&pic, id);
        if w.deflectors.iter().flatten().any(|d| d.cell == site) {
            built = true;
            break;
        }
    }
    assert!(
        built,
        "genuine Diverter payment must build on the existing Ball"
    );
    let after_build = arena_world(&pic, id);
    assert!(
        after_build
            .passage_exceptions
            .iter()
            .any(|row| row.ball == 1 && row.cell == site)
    );
    let (_, built_publication) = capture(&pic, id, &out, 2);
    assert_eq!(
        built_publication.head.segment_id.as_ref().unwrap().0,
        &epoch.head.segment_id.as_ref().unwrap().0 + 1u32
    );
    let expected = BTreeMap::from([(payment, ("ACCEPTED".into(), 0, None))]);
    let inputs = super::delegation_installed::official_inputs(&pic, id, &expected)
        .into_iter()
        .map(|(payment, _)| b2z_native::Input {
            position: Int(payment.position.into()),
            payload_hex: hex(&payment.encode().unwrap()),
        })
        .collect::<Vec<_>>();
    std::fs::write(out.join("2-inputs.bin"), dtr_wire::encode(&inputs).unwrap()).unwrap();
    let mut ordinal = 2u64;
    let mut previous = status(&pic, id).run.completed_segments;
    let mut destroyed = false;
    for _ in 0..100 {
        advance(&pic, 100_000);
        let run = status(&pic, id).run;
        assert!(run.last_error.is_none(), "{:?}", run.last_error);
        if run.completed_segments > previous {
            assert_eq!(run.completed_segments, previous + 1);
            previous = run.completed_segments;
            ordinal += 1;
            capture(&pic, id, &out, ordinal);
            std::fs::write(
                out.join(format!("{ordinal}-inputs.bin")),
                dtr_wire::encode(&Vec::<b2z_native::Input>::new()).unwrap(),
            )
            .unwrap();
            let w = arena_world(&pic, id);
            if !w.balls.iter().any(|b| b.id == 1)
                && !w.deflectors.iter().flatten().any(|d| d.cell == site)
            {
                assert!(
                    !w.passage_exceptions
                        .iter()
                        .any(|row| row.ball == 1 || row.cell == site)
                );
                destroyed = true;
                break;
            }
        }
    }
    assert!(
        destroyed,
        "corridor capture must remove the paid Diverter and original Ball"
    );
    let final_events: Value =
        dtr_wire::decode(&std::fs::read(out.join(format!("{ordinal}-events.bin"))).unwrap())
            .unwrap();
    let annihilation = final_events["events"]
        .as_array()
        .unwrap()
        .iter()
        .find(|event| event["kind"] == "capture_annihilation")
        .expect("final publication must report capture annihilation");
    assert_eq!(annihilation["target"], cell(500, 495));
    assert_eq!(annihilation["attacker"], 2);
    assert!(
        annihilation["pairs"]
            .as_array()
            .unwrap()
            .iter()
            .any(|pair| pair["balls"] == json!([2, 1]) || pair["balls"] == json!([1, 2]))
    );
    assert!(
        annihilation["removed_deflectors"]
            .as_array()
            .unwrap()
            .iter()
            .any(|row| row["cell"] == site)
    );
    let independent = std::process::Command::new("node")
        .current_dir(Path::new(env!("CARGO_MANIFEST_DIR")).join("../.."))
        .arg("tools/verify_rules20_installed_replay.mjs")
        .arg(&out)
        .arg(ordinal.to_string())
        .output()
        .unwrap();
    assert!(
        independent.status.success(),
        "independent destruction replay: {}{}",
        String::from_utf8_lossy(&independent.stdout),
        String::from_utf8_lossy(&independent.stderr)
    );
    std::fs::write(
        out.join("results.json"),
        serde_json::to_vec_pretty(&json!({
            "status":"PASS","installed_sha256":dtr_wire::hash(&installed),
            "candidate_sha256":dtr_wire::hash(&candidate),"payment_position":payment,
            "paid_structure_cell":site,"final_capture_ordinal":ordinal,
            "destroyed_original_ball":true,"destroyed_paid_structure":true,
            "retired_passage_exception":true,"destruction_kind":"capture_annihilation",
            "independent_replay":true,
        }))
        .unwrap(),
    )
    .unwrap();
}

#[test]
#[ignore = "installed mixed-owner Rules20 corner survives interrupted checkpoint and same-ID restart"]
fn rules20_installed_corner_restart() {
    run_rules20_installed_corner_restart(false, false);
}

#[test]
#[ignore = "installed genuine foreign Cannon corner survives interrupted checkpoint and same-ID restart"]
fn rules20_installed_cannon_corner_restart() {
    run_rules20_installed_corner_restart(true, false);
}

#[test]
#[ignore = "installed genuine foreign Diverter corner survives interrupted checkpoint and same-ID restart"]
fn rules20_installed_diverter_corner_restart() {
    run_rules20_installed_corner_restart(false, true);
}

fn run_rules20_installed_corner_restart(cannon_corner: bool, diverter_corner: bool) {
    assert!(!(cannon_corner && diverter_corner));
    let out =
        PathBuf::from(std::env::var("S14_DEPLOYMENT_OUTPUT").unwrap()).join(if cannon_corner {
            "rules20-cannon-corner-restart"
        } else if diverter_corner {
            "rules20-diverter-corner-restart"
        } else {
            "rules20-corner-restart"
        });
    std::fs::create_dir_all(&out).unwrap();
    let mut initial = seed("two_ball");
    let time = initial.time.0.to_integer();
    let foreign_account = "02".repeat(32);
    initial.cannons[1].account = foreign_account.clone();
    if cannon_corner {
        initial.cannons[1].cell = 98007;
    }
    if diverter_corner {
        let deflector = &mut initial.deflectors.as_mut().unwrap()[0];
        deflector.cell = 98007;
        deflector.owner = 2;
        deflector.orientation = "NE".to_owned();
    }
    let play = initial.playability.as_mut().unwrap();
    play.players.push(playability::Player {
        id: 2,
        account: foreign_account,
    });
    play.territories.push(Territory { id: 2, player: 2 });
    play.next_player_id = 3;
    play.next_territory_id = 3;
    play.lifecycle
        .iter_mut()
        .find(|row| row.cannon == 2)
        .unwrap()
        .player = 2;
    let foreign = &mut initial.balls[1];
    foreign.owner = 2;
    foreign.cell = 5;
    foreign.vx = 1;
    foreign.vy = 0;
    foreign.den = Some(Int(1.into()));
    foreign.x0 = Int(Int((5 * 1024 + 512).into()).0 - &time);
    foreign.y0 = Int(512.into());
    let attacker = &mut initial.balls[0];
    attacker.cell = 99009;
    attacker.vx = -600;
    attacker.vy = -600;
    attacker.den = Some(Int(1.into()));
    attacker.x0 = Int(Int(9692.into()).0 + &time * 600u32);
    attacker.y0 = Int(Int((98 * 1024 + 1500).into()).0 + &time * 600u32);
    for (cell, owner) in [
        (4, 2),
        (5, 2),
        (99009, 1),
        (99008, 1),
        (98009, 1),
        (98008, 1),
        (
            98007,
            if cannon_corner || diverter_corner {
                2
            } else {
                0
            },
        ),
        (97008, 2),
        (97007, 1),
    ] {
        initial.set_owner(cell, owner).unwrap();
    }
    initial.validate().unwrap();
    let (pic, id, ledger, _) =
        arena_setup_world(bytes("B2Z_COST_PROFILE_WASM"), initial.encode().unwrap());
    let compact = PathBuf::from(std::env::var("B2Z_COST_COMPACT_WASM").unwrap());
    compact_cutover(&pic, id, ledger, &compact, &out);
    playability_installed::one_tick(&pic, id);
    let installed = bytes("B2Z_RULES20_INSTALLED_WASM");
    assert_eq!(
        dtr_wire::hash(&installed),
        "b19e4ba3a11339b71dc20134bcfac525f63530461f11a593d7d880eb86b5bc90"
    );
    let candidate = bytes("B2Z_RULES20_CANDIDATE_WASM");
    upgrade_during_recovery(&pic, id, &installed).unwrap();
    upgrade_during_recovery(&pic, id, &candidate).unwrap();
    playability_installed::prepare(&pic, id, "prepare_rules20_transition");
    let mut ready = false;
    for _ in 0..1800 {
        let raw: Vec<u8> = get_query(
            &pic,
            id,
            "rules20_transition_status",
            encode_args(()).unwrap(),
        );
        let view: serde_json::Value = dtr_wire::decode(&raw).unwrap();
        if view["transition"]["phase"] == "ready" && transition_drained(&pic, id) {
            ready = true;
            break;
        }
        advance(&pic, 1000);
    }
    assert!(ready);
    let (_, predecessor) = capture(&pic, id, &out, 0);
    let _: Vec<u8> = get_result(
        &pic,
        id,
        "commit_rules20_transition",
        candid::encode_one(predecessor.head.manifest_hash).unwrap(),
    );
    let migrated = arena_world(&pic, id);
    assert_eq!(migrated.version, 12);
    assert_eq!(
        (
            migrated.balls[0].cell,
            migrated.balls[0].vx,
            migrated.balls[0].vy
        ),
        (98008, -600, -600)
    );
    let (before_obs, before) = capture(&pic, id, &out, 1);
    pause(&pic, id);
    upgrade_during_recovery(&pic, id, &bytes("B2Z_COST_PROFILE_WASM")).unwrap();
    let revision = status(&pic, id).revision;
    let _: Status = get_result(
        &pic,
        id,
        "test_apply",
        encode_args((
            revision,
            dtr_wire::encode(&Action::Seal {
                logical_end: Int(&before.head.logical_end.0 + 1u32),
            })
            .unwrap(),
        ))
        .unwrap(),
    );
    let revision = status(&pic, id).revision;
    let _: Status = get_result(
        &pic,
        id,
        "test_apply",
        encode_args((
            revision,
            dtr_wire::encode(&Action::Step { budget: 1 }).unwrap(),
        ))
        .unwrap(),
    );
    upgrade_during_recovery(&pic, id, &candidate).unwrap();
    assert_eq!(observe(&pic, id).0.publication, before_obs.publication);
    assert_eq!(arena_world(&pic, id), migrated);
    let next = status(&pic, id).run.completed_segments + 1;
    playability_installed::configuration(&pic, id, 512);
    for _ in 0..300 {
        advance(&pic, 1000);
        let run = status(&pic, id).run;
        assert!(run.last_error.is_none(), "{:?}", run.last_error);
        if run.completed_segments >= next {
            break;
        }
    }
    pause(&pic, id);
    assert_eq!(status(&pic, id).run.completed_segments, next);
    let (_, published) = capture(&pic, id, &out, 2);
    assert_eq!(
        published.head.segment_id.as_ref().unwrap().0,
        &before.head.segment_id.as_ref().unwrap().0 + 1u32
    );
    let events: Value = decode(&std::fs::read(out.join("2-events.bin")).unwrap()).unwrap();
    let captures = events["events"]
        .as_array()
        .unwrap()
        .iter()
        .filter(|row| row["kind"] == "capture")
        .map(|row| row["target"].as_u64().unwrap())
        .collect::<Vec<_>>();
    if cannon_corner || diverter_corner {
        assert!(
            captures.is_empty(),
            "the genuine structure must obstruct territory capture"
        );
        let current = arena_world(&pic, id);
        assert!(
            current.balls[0].vx > 0 && current.balls[0].vy > 0,
            "the attacking Ball must reflect at the structure corner"
        );
    } else {
        assert_eq!(captures, [98007]);
    }
    std::fs::write(
        out.join("2-inputs.bin"),
        dtr_wire::encode(&Vec::<b2z_native::Input>::new()).unwrap(),
    )
    .unwrap();
    let independent = std::process::Command::new("node")
        .current_dir(Path::new(env!("CARGO_MANIFEST_DIR")).join("../.."))
        .arg("tools/verify_rules20_installed_replay.mjs")
        .arg(&out)
        .arg("2")
        .output()
        .unwrap();
    assert!(
        independent.status.success(),
        "independent corner replay: {}{}",
        String::from_utf8_lossy(&independent.stdout),
        String::from_utf8_lossy(&independent.stderr)
    );
    std::fs::write(
        out.join("results.json"),
        serde_json::to_vec_pretty(&json!({
            "status":"PASS","installed_sha256":dtr_wire::hash(&installed),
            "candidate_sha256":dtr_wire::hash(&candidate),
            "captured_tile":if cannon_corner || diverter_corner {None} else {Some(98007)},
            "genuine_cannon_corner":cannon_corner,
            "genuine_diverter_corner":diverter_corner,
            "interrupted_checkpoint":true,"same_id_restart":true,
            "replayed_public_state_events_scores":true
        }))
        .unwrap(),
    )
    .unwrap();
}

fn run_rules20_paid_construction_over_existing_balls(slow_passage: bool, multiple_overlap: bool) {
    assert!(!(slow_passage && multiple_overlap));
    let out =
        PathBuf::from(std::env::var("S14_DEPLOYMENT_OUTPUT").unwrap()).join(if multiple_overlap {
            "rules20-multiple-overlapping-balls"
        } else if slow_passage {
            "rules20-passage-restart"
        } else {
            "rules20-construction"
        });
    std::fs::create_dir_all(&out).unwrap();
    let payer = Principal::self_authenticating([9; 32]);
    let account = AccountIdentifier::new(&payer, &DEFAULT_SUBACCOUNT).to_hex();
    let mut initial = seed("two_ball");
    let old_account = initial.cannons[0].account.clone();
    for cannon in &mut initial.cannons {
        assert_eq!(cannon.account, old_account);
        cannon.account = account.clone();
    }
    for player in &mut initial.playability.as_mut().unwrap().players {
        if player.account == old_account {
            player.account = account.clone();
        }
    }
    if slow_passage || multiple_overlap {
        let time = initial.time.0.to_integer();
        for ball in &mut initial.balls {
            let x = ball.cell % initial.width;
            let y = ball.cell / initial.width;
            ball.den = Some(Int(1.into()));
            ball.x0 = Int(Int((x * 1024 + 512).into()).0 - &time);
            ball.y0 = Int((y * 1024 + 512).into());
            ball.vx = 1;
            ball.vy = 0;
        }
        if multiple_overlap {
            let mut third = initial.balls[0].clone();
            third.id = initial.next_ball_id;
            initial.next_ball_id += 1;
            initial.balls.push(third);
        }
        initial.validate().unwrap();
    }
    let (pic, id, ledger, actual_payer) = arena_setup_world_fee_clock_payers_options(
        bytes("B2Z_COST_PROFILE_WASM"),
        initial.encode().unwrap(),
        10_000,
        0,
        &[],
        true,
    );
    assert_eq!(actual_payer, payer);
    let compact = PathBuf::from(std::env::var("B2Z_COST_COMPACT_WASM").unwrap());
    compact_cutover(&pic, id, ledger, &compact, &out);
    playability_installed::one_tick(&pic, id);
    let installed = bytes("B2Z_RULES20_INSTALLED_WASM");
    assert_eq!(
        dtr_wire::hash(&installed),
        "b19e4ba3a11339b71dc20134bcfac525f63530461f11a593d7d880eb86b5bc90"
    );
    let candidate = bytes("B2Z_RULES20_CANDIDATE_WASM");
    upgrade_during_recovery(&pic, id, &installed).unwrap();
    upgrade_during_recovery(&pic, id, &candidate).unwrap();
    playability_installed::prepare(&pic, id, "prepare_rules20_transition");
    let mut ready = false;
    for _ in 0..1800 {
        let raw: Vec<u8> = get_query(
            &pic,
            id,
            "rules20_transition_status",
            encode_args(()).unwrap(),
        );
        let view: serde_json::Value = dtr_wire::decode(&raw).unwrap();
        if view["transition"]["phase"] == "ready" && transition_drained(&pic, id) {
            ready = true;
            break;
        }
        advance(&pic, 1000);
    }
    assert!(ready);
    let (_, prior) = capture(&pic, id, &out, 0);
    let _: Vec<u8> = get_result(
        &pic,
        id,
        "commit_rules20_transition",
        candid::encode_one(prior.head.manifest_hash).unwrap(),
    );
    let migrated = arena_world(&pic, id);
    assert_eq!(migrated.version, 12);
    pause(&pic, id);
    let ball_sites = migrated
        .balls
        .iter()
        .map(|ball| {
            assert_eq!(ball.owner, 1);
            assert_eq!(
                b2z_native::context_structures::site_reason(
                    &migrated, ball.owner, ball.cell, None, false, true
                )
                .unwrap(),
                None,
                "Rules20 must allow explicit construction on the existing Ball's cell"
            );
            (ball.id, ball.cell)
        })
        .collect::<Vec<_>>();
    assert_eq!(ball_sites.len(), if multiple_overlap { 3 } else { 2 });
    assert_ne!(ball_sites[0].1, ball_sites[1].1);
    if multiple_overlap {
        assert_eq!(ball_sites[0].1, ball_sites[2].1);
    }
    let buy = format!("NEW 0 1 {}", ball_sites[0].1);
    let diverter = format!("DEFLECT {} N", ball_sites[1].1);
    let first = transfer_text(&pic, ledger, payer, id, 100_000_000, buy.as_bytes());
    let second = transfer_text(&pic, ledger, payer, id, 10_000_000, diverter.as_bytes());
    let mut staged = false;
    for _ in 0..300 {
        advance(&pic, 1000);
        if status(&pic, id).source.admitted_to_exclusive > second {
            staged = true;
            break;
        }
    }
    assert!(
        staged,
        "both genuine Ledger/Index inputs must be admitted while paused"
    );
    let held = arena_world(&pic, id);
    assert_eq!(
        held.balls
            .iter()
            .map(|ball| (ball.id, ball.cell))
            .collect::<Vec<_>>(),
        ball_sites
    );
    assert!(!held.cannons.iter().any(|c| c.cell == ball_sites[0].1));
    assert!(
        !held
            .deflectors
            .iter()
            .flatten()
            .any(|d| d.cell == ball_sites[1].1)
    );
    let (_, staged_publication) = capture(&pic, id, &out, 1);
    playability_installed::configuration(&pic, id, 512);
    let mut applied = false;
    for _ in 0..300 {
        advance(&pic, 1000);
        let current = arena_world(&pic, id);
        if current.cannons.iter().any(|c| c.cell == ball_sites[0].1)
            && current
                .deflectors
                .iter()
                .flatten()
                .any(|d| d.cell == ball_sites[1].1)
        {
            applied = true;
            break;
        }
    }
    assert!(
        applied,
        "both paid structures must be built over existing Ball sites"
    );
    let final_world = arena_world(&pic, id);
    assert_eq!(
        final_world.received_e8s.0,
        &migrated.received_e8s.0 + 110_000_000u64
    );
    let (_, final_publication) = capture(&pic, id, &out, 2);
    assert_eq!(
        final_publication.head.segment_id.as_ref().unwrap().0,
        &staged_publication.head.segment_id.as_ref().unwrap().0 + 1u32,
        "the paid construction capture must contain complete consecutive history"
    );
    let expected = BTreeMap::from([
        (first, ("ACCEPTED".into(), 0, None)),
        (second, ("ACCEPTED".into(), 0, None)),
    ]);
    let mut official = super::delegation_installed::official_inputs(&pic, id, &expected);
    official.sort_by_key(|(payment, _)| payment.position);
    let inputs = official
        .into_iter()
        .map(|(payment, _)| b2z_native::Input {
            position: Int(payment.position.into()),
            payload_hex: hex(&payment.encode().unwrap()),
        })
        .collect::<Vec<_>>();
    std::fs::write(out.join("2-inputs.bin"), dtr_wire::encode(&inputs).unwrap()).unwrap();
    let independent = std::process::Command::new("node")
        .current_dir(Path::new(env!("CARGO_MANIFEST_DIR")).join("../.."))
        .arg("tools/verify_rules20_installed_replay.mjs")
        .arg(&out)
        .arg("2")
        .output()
        .unwrap();
    assert!(
        independent.status.success(),
        "independent paid construction replay: {}{}",
        String::from_utf8_lossy(&independent.stdout),
        String::from_utf8_lossy(&independent.stderr)
    );
    if multiple_overlap {
        assert_eq!(final_world.passage_exceptions.len(), 3);
        assert_eq!(
            final_world
                .passage_exceptions
                .iter()
                .map(|row| (row.ball, row.cell))
                .collect::<Vec<_>>(),
            ball_sites,
            "each existing overlapping Ball must retain its own exception"
        );
        let before = &migrated.balls;
        let after = &final_world.balls;
        assert_eq!(
            after.len(),
            before.len() + 1,
            "the paid Cannon also creates its requested new Ball"
        );
        for (a, b) in after.iter().take(before.len()).zip(before) {
            assert_eq!(
                (a.id, a.cell, a.vx, a.vy, &a.x0, &a.y0),
                (b.id, b.cell, b.vx, b.vy, &b.x0, &b.y0)
            );
        }
    }
    if slow_passage {
        assert_eq!(final_world.passage_exceptions.len(), 2);
        assert_eq!(
            final_world
                .passage_exceptions
                .iter()
                .map(|row| (row.ball, row.cell))
                .collect::<Vec<_>>(),
            ball_sites
        );
        pause(&pic, id);
        // Persist a normal sealed, partially stepped checkpoint while both
        // first-passage rows are active. The disposable test-hook executable
        // may choose coordinator actions but cannot admit payment inputs.
        upgrade_during_recovery(&pic, id, &bytes("B2Z_COST_PROFILE_WASM")).unwrap();
        let revision = status(&pic, id).revision;
        let _: Status = get_result(
            &pic,
            id,
            "test_apply",
            encode_args((
                revision,
                dtr_wire::encode(&Action::Seal {
                    logical_end: Int(&final_publication.head.logical_end.0 + 1u32),
                })
                .unwrap(),
            ))
            .unwrap(),
        );
        let revision = status(&pic, id).revision;
        let _: Status = get_result(
            &pic,
            id,
            "test_apply",
            encode_args((
                revision,
                dtr_wire::encode(&Action::Step { budget: 1 }).unwrap(),
            ))
            .unwrap(),
        );
        let pending: playability_installed::BoundaryWork =
            get_query(&pic, id, "controller_work", encode_args(()).unwrap());
        assert_eq!(pending.phase.as_deref(), Some("running"));
        assert_eq!(
            observe(&pic, id).0.publication,
            std::fs::read(out.join("2-publication.bin")).unwrap()
        );
        eprintln!("passage interrupted stage persisted");
        upgrade_during_recovery(&pic, id, &candidate).unwrap();
        eprintln!("passage normal executable restored");
        assert_eq!(arena_world(&pic, id), final_world);
        assert_eq!(
            observe(&pic, id).0.publication,
            std::fs::read(out.join("2-publication.bin")).unwrap()
        );
        let next = status(&pic, id).run.completed_segments + 1;
        playability_installed::configuration(&pic, id, 512);
        for attempt in 0..300 {
            advance(&pic, 1000);
            let current = status(&pic, id);
            assert!(
                current.run.last_error.is_none(),
                "{:?}",
                current.run.last_error
            );
            if current.run.completed_segments == next {
                break;
            }
            if attempt % 50 == 0 {
                eprintln!(
                    "passage resume attempt {attempt}: completed {}",
                    current.run.completed_segments
                );
            }
        }
        pause(&pic, id);
        assert_eq!(status(&pic, id).run.completed_segments, next);
        let after_restart = arena_world(&pic, id);
        assert_eq!(
            after_restart.passage_exceptions,
            final_world.passage_exceptions
        );
        assert_eq!(
            after_restart
                .balls
                .iter()
                .filter(|ball| ball_sites.iter().any(|(id, _)| *id == ball.id))
                .map(|ball| (ball.id, ball.cell, ball.vx, ball.vy))
                .collect::<Vec<_>>(),
            final_world
                .balls
                .iter()
                .filter(|ball| ball_sites.iter().any(|(id, _)| *id == ball.id))
                .map(|ball| (ball.id, ball.cell, ball.vx, ball.vy))
                .collect::<Vec<_>>()
        );
        let (_, restarted_publication) = capture(&pic, id, &out, 3);
        assert_eq!(
            restarted_publication.head.segment_id.as_ref().unwrap().0,
            &final_publication.head.segment_id.as_ref().unwrap().0 + 1u32
        );
        std::fs::write(
            out.join("3-inputs.bin"),
            dtr_wire::encode(&Vec::<b2z_native::Input>::new()).unwrap(),
        )
        .unwrap();
        let independent = std::process::Command::new("node")
            .current_dir(Path::new(env!("CARGO_MANIFEST_DIR")).join("../.."))
            .arg("tools/verify_rules20_installed_replay.mjs")
            .arg(&out)
            .arg("3")
            .output()
            .unwrap();
        assert!(
            independent.status.success(),
            "independent restarted passage replay: {}{}",
            String::from_utf8_lossy(&independent.stdout),
            String::from_utf8_lossy(&independent.stderr)
        );
        // Two genuine fixed-price relocation payments remove the structures
        // while their original overlapping Balls still hold passage rows.
        // The same authoritative segment must retire both stale rows.
        let cannon = final_world
            .passage_exceptions
            .iter()
            .find(|row| row.kind == b2z_native::passage_v20::Kind::Cannon)
            .unwrap()
            .structure;
        let deflector = final_world
            .passage_exceptions
            .iter()
            .find(|row| row.kind == b2z_native::passage_v20::Kind::Deflector)
            .unwrap()
            .structure;
        let move_cannon = transfer_text(
            &pic,
            ledger,
            payer,
            id,
            10_000,
            format!("MOVE {cannon} 8").as_bytes(),
        );
        let move_deflector = transfer_text(
            &pic,
            ledger,
            payer,
            id,
            10_000,
            format!("DMOVE {deflector} 20").as_bytes(),
        );
        for _ in 0..300 {
            advance(&pic, 1000);
            if status(&pic, id).source.admitted_to_exclusive > move_deflector {
                break;
            }
        }
        assert!(status(&pic, id).source.admitted_to_exclusive > move_deflector);
        let before_moves = status(&pic, id).run.completed_segments;
        playability_installed::configuration(&pic, id, 512);
        for _ in 0..300 {
            advance(&pic, 1000);
            if status(&pic, id).run.completed_segments > before_moves {
                break;
            }
        }
        assert_eq!(status(&pic, id).run.completed_segments, before_moves + 1);
        let moved = arena_world(&pic, id);
        assert_eq!(
            moved
                .cannons
                .iter()
                .find(|row| row.id == cannon)
                .unwrap()
                .cell,
            8
        );
        assert_eq!(
            moved
                .deflectors
                .iter()
                .flatten()
                .find(|row| row.id == deflector)
                .unwrap()
                .cell,
            20
        );
        assert!(moved.passage_exceptions.is_empty());
        let (_, moved_publication) = capture(&pic, id, &out, 4);
        assert_eq!(
            moved_publication.head.segment_id.as_ref().unwrap().0,
            &restarted_publication.head.segment_id.as_ref().unwrap().0 + 1u32
        );
        let expected = BTreeMap::from([
            (move_cannon, ("ACCEPTED".into(), 10_000, None)),
            (move_deflector, ("ACCEPTED".into(), 10_000, None)),
        ]);
        let mut official = super::delegation_installed::official_inputs(&pic, id, &expected);
        official.sort_by_key(|(payment, _)| payment.position);
        let inputs = official
            .into_iter()
            .map(|(payment, _)| b2z_native::Input {
                position: Int(payment.position.into()),
                payload_hex: hex(&payment.encode().unwrap()),
            })
            .collect::<Vec<_>>();
        std::fs::write(out.join("4-inputs.bin"), dtr_wire::encode(&inputs).unwrap()).unwrap();
        let independent = std::process::Command::new("node")
            .current_dir(Path::new(env!("CARGO_MANIFEST_DIR")).join("../.."))
            .arg("tools/verify_rules20_installed_replay.mjs")
            .arg(&out)
            .arg("4")
            .output()
            .unwrap();
        assert!(
            independent.status.success(),
            "independent paid relocation replay: {}{}",
            String::from_utf8_lossy(&independent.stdout),
            String::from_utf8_lossy(&independent.stderr)
        );
    }
    std::fs::write(
        out.join("results.json"),
        serde_json::to_vec_pretty(&json!({
            "status":"PASS", "installed_wasm_sha256":dtr_wire::hash(&installed),
            "candidate_wasm_sha256":dtr_wire::hash(&candidate),
            "ball_sites":ball_sites,"cannon_payment_position":first,
            "diverter_payment_position":second,
            "final_publication":final_publication.head.segment_id,
            "passage_restart":slow_passage,
            "multiple_overlap":multiple_overlap,
        }))
        .unwrap(),
    )
    .unwrap();
}

// Enter the successor epoch through the real Ledger/Index fence before measuring it.
fn activate_rules20_for_burn(pic: &PocketIc, id: Principal) {
    pause(pic, id);
    playability_installed::prepare(pic, id, "prepare_rules20_transition");
    for _ in 0..1800 {
        let raw: Vec<u8> = get_query(
            pic,
            id,
            "rules20_transition_status",
            encode_args(()).unwrap(),
        );
        let view: Value = dtr_wire::decode(&raw).unwrap();
        if view["transition"]["phase"] == "ready" && transition_drained(pic, id) {
            let predecessor: Publication = decode(&observe(pic, id).0.publication).unwrap();
            let _: Vec<u8> = get_result(
                pic,
                id,
                "commit_rules20_transition",
                candid::encode_one(predecessor.head.manifest_hash).unwrap(),
            );
            assert_eq!(arena_world(pic, id).version, 12);
            return;
        }
        advance(pic, 1000);
    }
    panic!("Rules20 telemetry fixture did not reach its authenticated cutoff");
}

#[test]
#[ignore = "explicit same-ID PocketIC operational certification rehearsal"]
fn certified_operational_burn_roundtrip() {
    #[derive(CandidType, Deserialize)]
    struct CertifiedObservation {
        publication: Vec<u8>,
        certificate: Option<Vec<u8>>,
        operational_burn: Option<Vec<u8>>,
    }
    let out = PathBuf::from(std::env::var("S14_DEPLOYMENT_OUTPUT").unwrap());
    std::fs::create_dir_all(&out).unwrap();
    let dormant_world = std::env::var_os("B2Z_BURN_DORMANT_WORLD_PROBE").is_some();
    let empty_world = std::env::var_os("B2Z_BURN_EMPTY_WORLD_PROBE").is_some();
    assert!(!(dormant_world && empty_world));
    let (pic, id, ledger, payer) = arena_setup_world(
        bytes("B2Z_COST_PROFILE_WASM"),
        seed(if empty_world {
            "empty"
        } else if dormant_world {
            "idle"
        } else {
            "two_ball"
        })
        .encode()
        .unwrap(),
    );
    let compact = PathBuf::from(std::env::var("B2Z_COST_COMPACT_WASM").unwrap());
    compact_cutover(&pic, id, ledger, &compact, &out);
    if dormant_world || empty_world {
        // An input aimed at a nonexistent Cannon lets the idle predecessor
        // publish an interval without introducing game work for measurement.
        let position = transfer_text(&pic, ledger, payer, id, 1_000_000, b"FIRE 999999 0 1");
        for _ in 0..180 {
            if status(&pic, id).source.admitted_to_exclusive > position {
                break;
            }
            advance(&pic, 1000);
        }
        assert!(status(&pic, id).source.admitted_to_exclusive > position);
    }
    playability_installed::one_tick(&pic, id);
    if dormant_world || empty_world {
        assert!(arena_world(&pic, id).balls.is_empty());
    }
    upgrade_during_recovery(&pic, id, &bytes("B2Z_BURN_PRIOR_WASM")).unwrap();
    let witness = |name: &str| {
        let reply = pic
            .query_call(
                id,
                Principal::anonymous(),
                "observation",
                encode_args(()).unwrap(),
            )
            .unwrap();
        let observation = decode_one::<Result<CertifiedObservation, String>>(&reply)
            .unwrap()
            .unwrap();
        let path = out.join(format!("{name}.json"));
        let fixture = json!({
            "id": id.to_text(),
            "at": pic.get_time().as_nanos_since_unix_epoch().to_string(),
            "root_key": hex(&pic.root_key().unwrap()),
            "publication": hex(&observation.publication),
            "certificate": hex(&observation.certificate.expect("certified query evidence")),
            "record": observation.operational_burn.as_ref().map(|bytes| hex(bytes)),
        });
        std::fs::write(&path, serde_json::to_vec(&fixture).unwrap()).unwrap();
        let verified = std::process::Command::new("node")
            .current_dir(Path::new(env!("CARGO_MANIFEST_DIR")).join("../.."))
            .arg("tools/verify_operational_burn_fixture.mjs")
            .arg(path)
            .output()
            .unwrap();
        assert!(
            verified.status.success(),
            "{}",
            String::from_utf8_lossy(&verified.stderr)
        );
        serde_json::from_slice::<Value>(&verified.stdout).unwrap()
    };
    let prior = witness("prior");
    assert!(prior["burn"].is_null());
    let paid_world = arena_world(&pic, id);
    // Shift the Index timer relative to the candidate's five-minute
    // self-status timer. The default is the historical zero-offset fixture.
    let index_phase_ms = std::env::var("B2Z_BURN_INDEX_PHASE_MS")
        .ok()
        .map(|value| value.parse::<u64>().unwrap())
        .unwrap_or(0);
    assert!(index_phase_ms < 60_000);
    if index_phase_ms > 0 {
        advance(&pic, index_phase_ms);
    }
    let candidate = bytes("B2Z_BURN_CANDIDATE_WASM");
    upgrade_during_recovery(&pic, id, &candidate).unwrap();
    assert_eq!(arena_world(&pic, id), paid_world);
    let first = witness("initial");
    assert_eq!(first["publication"], prior["publication"]);
    assert!(first["burn"].is_null());
    for _ in 0..18 {
        advance(&pic, 60_000);
    }
    let partial = witness("partial");
    assert_eq!(partial["burn"]["quality"], "preliminary");
    assert_eq!(partial["publication"], prior["publication"]);
    for _ in 0..60 {
        advance(&pic, 60_000);
    }
    let full = witness("full");
    assert_eq!(full["burn"]["quality"], "established");
    assert_eq!(full["publication"], prior["publication"]);
    pic.add_cycles(id, 100_000_000_000);
    for _ in 0..6 {
        advance(&pic, 60_000);
    }
    let stale = witness("top-up");
    assert_eq!(stale["burn"]["quality"], "stale");
    assert_eq!(stale["burn"]["cyclesPerDay"], full["burn"]["cyclesPerDay"]);
    assert_eq!(stale["publication"], prior["publication"]);
    upgrade_during_recovery(&pic, id, &candidate).unwrap();
    assert_eq!(witness("restart")["burn"]["quality"], "stale");
    upgrade_during_recovery(&pic, id, &bytes("B2Z_BURN_PRIOR_WASM")).unwrap();
    assert_eq!(witness("recovery"), prior);
    assert_eq!(arena_world(&pic, id), paid_world);
    // Sampling is independent of a browser session and of the game
    // publication cadence. The prelaunch profile caps the effective ordinary
    // cadence to 100 seconds while the unchanged public RunConfig remains
    // within its 1–60 second validation range. Exercise that active window,
    // including the 60-second source fallback, after the paused
    // certification and recovery checks above.
    upgrade_during_recovery(&pic, id, &candidate).unwrap();
    activate_rules20_for_burn(&pic, id);
    let _: Status = get_result(
        &pic,
        id,
        "start_autonomous",
        candid::encode_one(RunConfig {
            segment_ticks: 1,
            pacing_seconds: 1,
            work_budget: 512,
        })
        .unwrap(),
    );
    let mut active_samples = Vec::new();
    let slow_index = std::env::var_os("B2Z_BURN_SLOW_INDEX_PROBE").is_some();
    let full_speed_probe = std::env::var_os("B2Z_BURN_FULL_SPEED_PROBE").is_some();
    let mut full_speed_start = None;
    let mut full_speed_end = None;
    let mut source_trace = Vec::new();
    let index = status(&pic, id).source.index;
    for minute in 1..=65 {
        if slow_index && minute == 20 {
            pic.stop_canister(index, Some(controller())).unwrap();
        }
        if slow_index && minute == 30 {
            pic.start_canister(index, Some(controller())).unwrap();
        }
        if full_speed_probe && minute == 20 {
            let operator = Principal::self_authenticating([27; 32]);
            super::dev_speed_installed::bind(&pic, id, Some(operator));
            let speed =
                super::dev_speed_installed::switch(&pic, id, operator, true, Some(120u16)).unwrap();
            assert_eq!(speed.mode, "Full Speed");
            full_speed_start = Some(status(&pic, id).run.completed_segments);
        }
        if full_speed_probe && (minute == 20 || minute == 21) {
            for _ in 0..60 {
                advance(&pic, 1_000);
            }
        } else {
            advance(&pic, 60_000);
        }
        if full_speed_probe && minute == 22 {
            let speed: super::dev_speed_installed::DevSpeed =
                get_query(&pic, id, "dev_simulation_speed", encode_args(()).unwrap());
            assert_eq!(speed.mode, "Adaptive");
            full_speed_end = Some(status(&pic, id).run.completed_segments);
        }
        if slow_index {
            let run = status(&pic, id);
            source_trace.push(json!({"minute":minute,"index_calls":run.source.index_calls,
                "in_flight":run.source.scan_in_flight,"pending":run.source.pending_records,
                "error":run.source.last_error}));
        }
        if minute % 5 == 0 {
            let verified = witness(&format!("active-{minute:02}"));
            let cycles = pic.canister_status(id, Some(controller())).unwrap().cycles;
            let run = status(&pic, id);
            active_samples.push(json!({
                "minute":minute,
                "cycles":cycles.to_string(),
                "treasury_credits":funding_tests::full_finance(&pic, id)["total_cycles_reported"],
                "source_in_flight":run.source.scan_in_flight,
                "source_pending":run.source.pending_records,
                "verified":verified,
            }));
        }
    }
    let active = witness(if full_speed_probe {
        "active-full-speed-burst"
    } else {
        "active-trickle"
    });
    let full_speed = if full_speed_probe {
        let delta = full_speed_end.unwrap() - full_speed_start.unwrap();
        assert!(delta >= 5, "Full Speed must publish multiple checkpoints");
        json!({"duration_seconds":120,"publication_delta":delta})
    } else {
        Value::Null
    };
    std::fs::write(
        out.join("active-samples.json"),
        serde_json::to_vec_pretty(&active_samples).unwrap(),
    )
    .unwrap();
    if slow_index {
        std::fs::write(
            out.join("slow-index-source-trace.json"),
            serde_json::to_vec_pretty(&source_trace).unwrap(),
        )
        .unwrap();
    }
    if dormant_world || empty_world {
        assert!(arena_world(&pic, id).balls.is_empty());
        if empty_world {
            assert!(arena_world(&pic, id).cannons.is_empty());
            assert!(
                arena_world(&pic, id)
                    .playability
                    .as_ref()
                    .unwrap()
                    .players
                    .is_empty()
            );
        }
    } else {
        assert_ne!(active["publication"], prior["publication"]);
    }
    assert_eq!(active["burn"]["quality"], "established");
    let certified = active["burn"]["cyclesPerDay"]
        .as_str()
        .unwrap()
        .parse::<u128>()
        .unwrap();
    let management_cycles = |index: usize| {
        active_samples[index]["cycles"]
            .as_str()
            .unwrap()
            .replace('_', "")
            .parse::<u128>()
            .unwrap()
    };
    let start_ns = active["burn"]["startNs"].as_str().unwrap();
    let end_ns = active["burn"]["endNs"].as_str().unwrap();
    let first_index = active_samples
        .iter()
        .position(|row| row["verified"]["burn"]["endNs"].as_str() == Some(start_ns))
        .expect("settled management sample at certified rolling-window start");
    let final_index = active_samples
        .iter()
        .position(|row| row["verified"]["burn"]["endNs"].as_str() == Some(end_ns))
        .expect("settled management sample at certified rolling-window end");
    let first = management_cycles(first_index);
    let final_balance = management_cycles(final_index);
    assert!(first > final_balance && certified > 0);
    assert!(
        active_samples
            .iter()
            .all(|row| row["source_pending"] == 0 && row["treasury_credits"] == "0")
    );
    if full_speed_probe {
        assert_eq!(active_samples.first().unwrap()["source_in_flight"], false);
        assert_eq!(active_samples.last().unwrap()["source_in_flight"], false);
    } else if !slow_index {
        assert!(
            active_samples
                .iter()
                .all(|row| row["source_in_flight"] == false)
        );
    }
    // Compare the exact rolling interval named by the certified record.
    // A mixed workload makes a neighbouring five-minute interval material.
    let span_ns = end_ns.parse::<u128>().unwrap() - start_ns.parse::<u128>().unwrap();
    let external_rate = (first - final_balance) * 86_400_000_000_000u128 / span_ns;
    assert!(
        certified.abs_diff(external_rate) * 100 <= external_rate * 5,
        "certified {certified} versus settled management {external_rate} cycles/day"
    );
    let long_outage = if std::env::var_os("B2Z_BURN_LONG_OUTAGE_PROBE").is_some() {
        assert!(!status(&pic, id).source.scan_in_flight);
        pause(&pic, id);
        let paused_publication = observe(&pic, id).0.publication;
        let old_end = active["burn"]["endNs"].clone();
        let old_rate = active["burn"]["cyclesPerDay"].clone();
        pic.stop_canister(id, Some(controller())).unwrap();
        advance(&pic, 70 * 60_000);
        pic.start_canister(id, Some(controller())).unwrap();
        let resumed = witness("long-outage-resumed");
        assert_eq!(resumed["burn"]["quality"], "stale");
        assert_eq!(resumed["burn"]["endNs"], old_end);
        assert_eq!(resumed["burn"]["cyclesPerDay"], old_rate);
        let mut samples = Vec::new();
        for minute in 1..=70 {
            advance(&pic, 60_000);
            if minute % 5 == 0 {
                let verified = witness(&format!("long-outage-{minute:02}"));
                samples.push(json!({"minute":minute,
                    "cycles":pic.canister_status(id, Some(controller())).unwrap().cycles.to_string(),
                    "verified":verified}));
            }
        }
        let recovered = witness("long-outage-reestablished");
        assert_eq!(recovered["burn"]["quality"], "established");
        assert_ne!(recovered["burn"]["endNs"], old_end);
        let start = recovered["burn"]["startNs"].as_str().unwrap();
        let end = recovered["burn"]["endNs"].as_str().unwrap();
        let balance_at = |endpoint: &str| {
            samples
                .iter()
                .find(|row| row["verified"]["burn"]["endNs"].as_str() == Some(endpoint))
                .expect("matched resumed rolling-window management endpoint")["cycles"]
                .as_str()
                .unwrap()
                .replace('_', "")
                .parse::<u128>()
                .unwrap()
        };
        let span = end.parse::<u128>().unwrap() - start.parse::<u128>().unwrap();
        let settled = (balance_at(start) - balance_at(end)) * 86_400_000_000_000u128 / span;
        let reported = recovered["burn"]["cyclesPerDay"]
            .as_str()
            .unwrap()
            .parse::<u128>()
            .unwrap();
        assert!(
            reported.abs_diff(settled) * 100 <= settled * 5,
            "resumed certified {reported} versus settled management {settled} cycles/day"
        );
        assert_eq!(resumed["publication"], dtr_wire::hash(&paused_publication));
        assert_eq!(recovered["publication"], resumed["publication"]);
        std::fs::write(
            out.join("long-outage-samples.json"),
            serde_json::to_vec_pretty(&samples).unwrap(),
        )
        .unwrap();
        json!({"stale_after_70_minute_stop":resumed["burn"],
            "reestablished":recovered["burn"],
            "external_settled_cycles_per_day":settled.to_string()})
    } else {
        Value::Null
    };
    let held_index = if std::env::var_os("B2Z_BURN_HELD_INDEX_PROBE").is_some() {
        assert!(
            !slow_index,
            "held and stopped Index use separate disposable fixtures"
        );
        let source_before = status(&pic, id).source.admitted_to_exclusive;
        let history_query = candid::encode_one(source::HistoryArgs {
            account_identifier: source::receiving_account(id, 0).to_hex(),
            start: None,
            max_results: 64,
        })
        .unwrap();
        let original_reply = pic
            .query_call(
                index,
                Principal::anonymous(),
                "get_account_identifier_transactions",
                history_query,
            )
            .unwrap();
        let _: source::HistoryResult = decode_one(&original_reply).unwrap();
        // The first certified rolling endpoint during this hold is reserved.
        // Keep the independent management bracket outside the reservation.
        let start_cycles = pic.canister_status(id, Some(controller())).unwrap().cycles;
        pic.reinstall_canister(
            index,
            bytes("S14_SLOW_INDEX_WASM"),
            encode_args((ledger, 1u32, original_reply.clone())).unwrap(),
            Some(controller()),
        )
        .unwrap();
        pic.start_canister(index, Some(controller())).unwrap();
        let mut held_trace = Vec::new();
        let mut held_request = None;
        for minute in 1..=60 {
            advance(&pic, 60_000);
            if minute <= 10 {
                let requests = pic.get_canister_http();
                if !requests.is_empty() {
                    assert_eq!(requests.len(), 1);
                    held_request = Some((requests[0].subnet_id, requests[0].request_id));
                }
            }
            if minute % 5 == 0 {
                let verified = witness(&format!("held-index-{minute:02}"));
                let cycles = pic.canister_status(id, Some(controller())).unwrap().cycles;
                let source = status(&pic, id).source;
                held_trace.push(json!({"minute":minute,"cycles":cycles.to_string(),
                    "burn":verified["burn"],"in_flight":source.scan_in_flight,
                    "cursor":source.admitted_to_exclusive}));
            }
            if minute == 10 {
                let (subnet_id, request_id) = held_request.expect("real held Index HTTP await");
                assert!(
                    status(&pic, id).source.scan_in_flight,
                    "source call must remain reserved during held response"
                );
                pic.mock_canister_http_response(
                    pocket_ic::common::rest::MockCanisterHttpResponse {
                        subnet_id,
                        request_id,
                        response: pocket_ic::common::rest::CanisterHttpResponse::CanisterHttpReply(
                            pocket_ic::common::rest::CanisterHttpReply {
                                status: 200,
                                headers: vec![],
                                body: vec![],
                            },
                        ),
                        additional_responses: vec![],
                    },
                );
                pic.update_call(
                    index,
                    controller(),
                    "set_reply",
                    encode_args((0u32, original_reply.clone())).unwrap(),
                )
                .unwrap();
            }
        }
        assert_eq!(status(&pic, id).source.admitted_to_exclusive, source_before);
        assert!(!status(&pic, id).source.scan_in_flight);
        let end_cycles = pic.canister_status(id, Some(controller())).unwrap().cycles;
        let final_burn = witness("held-index-final");
        assert_eq!(final_burn["burn"]["quality"], "established");
        let reported = final_burn["burn"]["cyclesPerDay"]
            .as_str()
            .unwrap()
            .parse::<u128>()
            .unwrap();
        let settled = (start_cycles - end_cycles)
            .0
            .to_string()
            .parse::<u128>()
            .unwrap()
            * 24;
        assert_eq!(held_trace[0]["in_flight"], true);
        assert_eq!(held_trace[1]["in_flight"], true);
        assert_eq!(held_trace[2]["in_flight"], false);
        let balance_at = |n: usize| {
            held_trace[n]["cycles"]
                .as_str()
                .unwrap()
                .replace('_', "")
                .parse::<u128>()
                .unwrap()
        };
        let reservation_refund = balance_at(2)
            .checked_sub(balance_at(1))
            .expect("released Index reservation must rebound in settled balance");
        assert!(
            reservation_refund > 40_000_000_000,
            "held Index must expose a material reservation/refund offset"
        );
        for sample in &held_trace[..2] {
            assert_eq!(sample["burn"]["quality"], "established");
            let during = sample["burn"]["cyclesPerDay"]
                .as_str()
                .unwrap()
                .parse::<u128>()
                .unwrap();
            assert!(
                during.abs_diff(settled) * 100 <= settled * 5,
                "certified rate during held reservation {during} versus settled {settled}"
            );
        }
        assert!(
            reported.abs_diff(settled) * 100 <= settled * 5,
            "held Index certified {reported} versus management {settled} cycles/day"
        );
        std::fs::write(
            out.join("held-index-trace.json"),
            serde_json::to_vec_pretty(&held_trace).unwrap(),
        )
        .unwrap();
        json!({"certified_cycles_per_day":reported.to_string(),
            "external_settled_cycles_per_day":settled.to_string(),
            "held_samples":held_trace,"source_cursor_preserved":source_before,
            "observed_reservation_refund_cycles":reservation_refund.to_string()})
    } else {
        Value::Null
    };
    let protected = if std::env::var_os("B2Z_BURN_PROTECTION_PROBE").is_some() {
        let target = 100_000_000_000u64;
        let _: Status = get_result(
            &pic,
            id,
            "test_liquid_budget",
            candid::encode_one(target).unwrap(),
        );
        for _ in 0..15 {
            advance(&pic, 60_000);
        }
        let stale = witness("reserve-protection");
        assert_eq!(stale["publication"], active["publication"]);
        assert_eq!(stale["burn"]["quality"], "stale");
        assert_eq!(stale["burn"]["endNs"], active["burn"]["endNs"]);
        assert_eq!(
            stale["burn"]["cyclesPerDay"],
            active["burn"]["cyclesPerDay"]
        );
        stale
    } else {
        Value::Null
    };
    let treasury_credit = if std::env::var_os("B2Z_BURN_TREASURY_CREDIT_PROBE").is_some() {
        assert!(
            protected.is_null(),
            "credit and protection use separate disposable cases"
        );
        // A genuine Ledger transfer and local CMC notification create an
        // identified treasury credit. The meter must invalidate the old
        // established window instead of treating that credit as negative burn.
        let cmc = Principal::from_text("rkp4c-7iaaa-aaaaa-aaaca-cai").unwrap();
        pic.create_canister_with_id(
            Some(controller()),
            Some(CanisterSettings {
                controllers: Some(vec![controller()]),
                ..Default::default()
            }),
            cmc,
        )
        .unwrap();
        pic.install_canister(
            cmc,
            bytes("B2Z_CMC_MOCK_WASM"),
            encode_args((id, ledger)).unwrap(),
            Some(controller()),
        );
        playability_installed::funding_paused(&pic, id, false);
        super::operation_cost::prepare_notify_pending(&pic, id, ledger, payer);
        let world_before_credit = arena_world(&pic, id);
        let publication_before_credit = observe(&pic, id).0.publication;
        pic.start_canister(cmc, Some(controller())).unwrap();
        for _ in 0..3 {
            advance(&pic, 300_000);
            if funding_tests::full_finance(&pic, id)["phase"] == "Idle" {
                break;
            }
        }
        assert_eq!(funding_tests::full_finance(&pic, id)["phase"], "Idle");
        assert_eq!(
            funding_tests::full_finance(&pic, id)["total_cycles_reported"],
            "1000000000000"
        );
        assert_eq!(arena_world(&pic, id), world_before_credit);
        assert_eq!(observe(&pic, id).0.publication, publication_before_credit);
        let mut after = witness("treasury-credit-0");
        for minute in 1..=5 {
            if after["burn"]["quality"] == "stale" {
                break;
            }
            advance(&pic, 60_000);
            after = witness(&format!("treasury-credit-{minute}"));
        }
        assert_eq!(after["burn"]["quality"], "stale");
        assert_eq!(
            after["burn"]["cyclesPerDay"],
            active["burn"]["cyclesPerDay"]
        );
        assert_eq!(after["burn"]["endNs"], active["burn"]["endNs"]);
        after
    } else {
        Value::Null
    };
    std::fs::write(out.join("result.json"), serde_json::to_vec_pretty(&json!({
        "status":"PASS","index_phase_ms":index_phase_ms,"slow_index":slow_index,
        "dormant_world":dormant_world,"empty_world":empty_world,
        "long_outage":long_outage,
        "partial":partial,"full":full,"stale":stale,"active":active,
        "external_settled_cycles_per_day":external_rate.to_string(),"reserve_protection":protected,
        "treasury_credit":treasury_credit,"held_index":held_index,"full_speed":full_speed,
        "scope":"disposable Rules19 same-ID certificate, recovery and capped ordinary checkpoints"
    })).unwrap()).unwrap();
}

#[test]
#[ignore = "live read-only browser and maintained agent against a disposable certified burn canister"]
fn certified_operational_burn_live_consumers() {
    #[derive(CandidType, Deserialize)]
    struct CertifiedObservation {
        publication: Vec<u8>,
        certificate: Option<Vec<u8>>,
        operational_burn: Option<Vec<u8>>,
    }
    let out = PathBuf::from(std::env::var("S14_DEPLOYMENT_OUTPUT").unwrap());
    std::fs::create_dir_all(&out).unwrap();
    let (pic, id, ledger, payer) = arena_setup_world(
        bytes("B2Z_COST_PROFILE_WASM"),
        seed("two_ball").encode().unwrap(),
    );
    let compact = PathBuf::from(std::env::var("B2Z_COST_COMPACT_WASM").unwrap());
    compact_cutover(&pic, id, ledger, &compact, &out);
    playability_installed::one_tick(&pic, id);
    let prior = bytes("B2Z_BURN_PRIOR_WASM");
    upgrade_during_recovery(&pic, id, &prior).unwrap();
    let candidate = bytes("B2Z_BURN_CANDIDATE_WASM");
    upgrade_during_recovery(&pic, id, &candidate).unwrap();
    activate_rules20_for_burn(&pic, id);
    let _: Status = get_result(
        &pic,
        id,
        "start_autonomous",
        candid::encode_one(RunConfig {
            segment_ticks: 1,
            pacing_seconds: 1,
            work_budget: 512,
        })
        .unwrap(),
    );
    for _ in 0..65 {
        advance(&pic, 60_000);
    }
    let received_before = arena_world(&pic, id).received_e8s;
    let payment = transfer_text(&pic, ledger, payer, id, 100_000_000, b"NEW 0 1");
    for _ in 0..6 {
        advance(&pic, 60_000);
        if status(&pic, id).source.admitted_to_exclusive > payment && transition_drained(&pic, id) {
            break;
        }
    }
    assert!(status(&pic, id).source.admitted_to_exclusive > payment);
    assert!(transition_drained(&pic, id));
    assert_eq!(
        arena_world(&pic, id).received_e8s.0,
        &received_before.0 + 100_000_000u64
    );
    let observation = |pic: &PocketIc| {
        let reply = pic
            .query_call(
                id,
                Principal::anonymous(),
                "observation",
                encode_args(()).unwrap(),
            )
            .unwrap();
        decode_one::<Result<CertifiedObservation, String>>(&reply)
            .unwrap()
            .unwrap()
    };
    assert!(observation(&pic).operational_burn.is_some());
    let wall = pocket_ic::Time::from(std::time::SystemTime::now());
    if wall > pic.get_time() {
        pic.set_time(wall);
        for _ in 0..4 {
            pic.tick();
        }
    }
    let root_key = pic.root_key().unwrap();
    std::fs::write(out.join("root-key.der"), &root_key).unwrap();
    std::fs::write(out.join("metadata.json"), b"{}").unwrap();
    let repo = Path::new(env!("CARGO_MANIFEST_DIR")).join("../..");
    let run_live = |pic: &PocketIc, label: &str, expect_burn: bool| {
        let mut live =
            PocketIc::new_from_existing_instance(pic.get_server_url(), pic.instance_id(), None);
        let gateway = live.make_live(None);
        let configuration = out.join("configuration.json");
        std::fs::write(
            &configuration,
            serde_json::to_vec(&json!({
                "network":"pocketic-local","host":gateway.as_str(),"canister_id":id.to_text(),
                "ledger":ledger.to_text(),"index":status(pic,id).source.index.to_text(),
                "recipient":source::receiving_account(id,0).to_hex(),
                "listening_account":AccountIdentifier::new(&payer, &DEFAULT_SUBACCOUNT).to_hex(),
                "receipt_position":payment,
                "root_key_hex":hex(&root_key),
            }))
            .unwrap(),
        )
        .unwrap();
        let mut command = std::process::Command::new(
            std::env::var_os("B2Z_BURN_BROWSER_PYTHON").unwrap_or_else(|| "python3.11".into()),
        );
        command
            .current_dir(&repo)
            .args([
                "-B",
                "tools/verify_certified_burn_live.py",
                "--configuration",
            ])
            .arg(&configuration)
            .arg("--output")
            .arg(out.join(label));
        if expect_burn {
            command.arg("--expect-burn");
        }
        if std::env::var_os("B2Z_BURN_AGENT_ONLY").is_some() {
            command.arg("--agent-only");
        }
        let output = command.output().unwrap();
        std::fs::write(
            out.join(format!("{label}.log")),
            [&output.stdout[..], &output.stderr[..]].concat(),
        )
        .unwrap();
        live.stop_live();
        assert!(
            output.status.success(),
            "live consumer {label}: {}",
            String::from_utf8_lossy(&output.stderr)
        );
    };
    run_live(&pic, "composed", true);
    let committed = observation(&pic).publication;
    upgrade_during_recovery(&pic, id, &bytes("B2Z_BURN_DIRECT_WASM")).unwrap();
    assert_eq!(observation(&pic).publication, committed);
    assert!(observation(&pic).operational_burn.is_none());
    run_live(&pic, "direct", false);
}

#[test]
#[ignore = "matched disposable active-Trickle cost of the optional certified operational meter"]
fn certified_operational_burn_matched_cost() {
    let out = PathBuf::from(std::env::var("S14_DEPLOYMENT_OUTPUT").unwrap());
    std::fs::create_dir_all(&out).unwrap();
    let compact = PathBuf::from(std::env::var("B2Z_COST_COMPACT_WASM").unwrap());
    let run = |label: &str, module: &[u8]| {
        let case_out = out.join(label);
        std::fs::create_dir_all(&case_out).unwrap();
        let (pic, id, ledger, _) = arena_setup_world(
            bytes("B2Z_COST_PROFILE_WASM"),
            seed("two_ball").encode().unwrap(),
        );
        compact_cutover(&pic, id, ledger, &compact, &case_out);
        playability_installed::one_tick(&pic, id);
        upgrade_during_recovery(&pic, id, module).unwrap();
        activate_rules20_for_burn(&pic, id);
        let _: Status = get_result(
            &pic,
            id,
            "start_autonomous",
            candid::encode_one(RunConfig {
                segment_ticks: 1,
                pacing_seconds: 1,
                work_budget: 512,
            })
            .unwrap(),
        );
        let mut first = None;
        let mut last = None;
        for minute in 1..=65 {
            advance(&pic, 60_000);
            if minute == 5 || minute == 65 {
                let management = pic.canister_status(id, Some(controller())).unwrap();
                let runtime = status(&pic, id);
                let row = json!({
                    "minute":minute,
                    "cycles":management.cycles.to_string(),
                    "memory_bytes":management.memory_size.0.to_string(),
                    "publications":runtime.run.completed_segments,
                    "callbacks":runtime.run.callback_count,
                    "index_calls":runtime.source.index_calls,
                    "treasury_credits":funding_tests::full_finance(&pic,id)["total_cycles_reported"],
                });
                if minute == 5 {
                    first = Some(row);
                } else {
                    last = Some(row);
                }
            }
        }
        let first = first.unwrap();
        let last = last.unwrap();
        assert_eq!(first["treasury_credits"], "0");
        assert_eq!(last["treasury_credits"], "0");
        let before = first["cycles"]
            .as_str()
            .unwrap()
            .replace('_', "")
            .parse::<u128>()
            .unwrap();
        let after = last["cycles"]
            .as_str()
            .unwrap()
            .replace('_', "")
            .parse::<u128>()
            .unwrap();
        assert!(before > after);
        let publication_delta =
            last["publications"].as_u64().unwrap() - first["publications"].as_u64().unwrap();
        let index_delta =
            last["index_calls"].as_u64().unwrap() - first["index_calls"].as_u64().unwrap();
        let callback_delta =
            last["callbacks"].as_u64().unwrap() - first["callbacks"].as_u64().unwrap();
        let query_before = pic.canister_status(id, Some(controller())).unwrap().cycles;
        for _ in 0..100 {
            let _ = pic
                .query_call(
                    id,
                    Principal::anonymous(),
                    "observation",
                    encode_args(()).unwrap(),
                )
                .unwrap();
        }
        let query_after = pic.canister_status(id, Some(controller())).unwrap().cycles;
        assert!(query_before >= query_after);
        json!({"module_sha256":dtr_wire::hash(module),"first":first,"last":last,
            "settled_cycles_per_day":(before-after)*24,
            "publications":publication_delta,"game_callbacks":callback_delta,"index_calls":index_delta,
            "one_hundred_observation_queries_cycles":query_before-query_after})
    };
    let prior = run("prior", &bytes("B2Z_BURN_DIRECT_WASM"));
    let candidate = run("candidate", &bytes("B2Z_BURN_CANDIDATE_WASM"));
    assert_eq!(prior["publications"], candidate["publications"]);
    assert_eq!(prior["index_calls"], candidate["index_calls"]);
    let prior_rate = prior["settled_cycles_per_day"].as_u64().unwrap() as i128;
    let candidate_rate = candidate["settled_cycles_per_day"].as_u64().unwrap() as i128;
    let report = json!({"status":"PASS","prior":prior,"candidate":candidate,
        "incremental_cycles_per_day":candidate_rate-prior_rate,
        "scope":"matched 60-minute active Trickle; raw settled balance movement includes all feature costs"});
    std::fs::write(
        out.join("matched-cost.json"),
        serde_json::to_vec_pretty(&report).unwrap(),
    )
    .unwrap();
}

#[test]
#[ignore = "disposable exact Rules20 callback-time re-entry and source reconciliation"]
fn rules20_exact_reserve_reentry() {
    #[derive(CandidType, Deserialize)]
    struct Balance {
        liquid_cycles: candid::Nat,
        total_cycles: candid::Nat,
    }

    let out = PathBuf::from(std::env::var_os("S14_DEPLOYMENT_OUTPUT").unwrap());
    std::fs::create_dir_all(&out).unwrap();
    let exact = bytes("B2Z_RULES20_CANDIDATE_WASM");
    let pin = "e81268c53bb0937e4e3adc99f36b34da10cd5762419e2e61f48fb8595359ce1d";
    assert_eq!(dtr_wire::hash(&exact), pin);
    let (pic, id, ledger, _) = arena_setup_world(
        bytes("B2Z_COST_PROFILE_WASM"),
        seed("two_ball").encode().unwrap(),
    );
    let compact = PathBuf::from(std::env::var_os("B2Z_COST_COMPACT_WASM").unwrap());
    compact_cutover(&pic, id, ledger, &compact, &out);
    playability_installed::one_tick(&pic, id);
    // A separate test-hook binary sets up the reduced starting balance.
    // From the following exact-byte upgrade onward all pace changes are
    // driven by unmodified timer/source code and disposable cycle credits.
    upgrade_during_recovery(&pic, id, &bytes("B2Z_RULES20_PROTECTION_PROBE_WASM")).unwrap();
    activate_rules20_for_burn(&pic, id);
    get_result::<Status>(
        &pic,
        id,
        "start_autonomous",
        candid::encode_one(RunConfig {
            segment_ticks: 1,
            pacing_seconds: 1,
            work_budget: 512,
        })
        .unwrap(),
    );
    get_result::<Status>(
        &pic,
        id,
        "test_liquid_budget",
        candid::encode_one(1_170_000_000_000u64).unwrap(),
    );
    upgrade_during_recovery(&pic, id, &exact).unwrap();
    let installed = pic.canister_status(id, Some(controller())).unwrap();
    assert_eq!(hex(&installed.module_hash.unwrap()), pin);
    let read = || -> (u128, u128) {
        let value: Balance = get_query(&pic, id, "controller_runtime", encode_args(()).unwrap());
        (
            value.liquid_cycles.0.to_string().parse().unwrap(),
            value.total_cycles.0.to_string().parse().unwrap(),
        )
    };
    let freezing = {
        let (liquid, total) = read();
        total - liquid
    };
    let initial = status(&pic, id);
    assert_eq!(initial.run.pace.as_ref().unwrap().mode, "ReserveProtection");
    assert!(initial.run.running && initial.source.binding_checked);
    assert!(!initial.run.pace.as_ref().unwrap().admission_open);
    let initial_world = arena_world(&pic, id);
    assert_eq!(initial_world.version, 12);
    assert!(!initial_world.balls.is_empty());
    let initial_publication = observe(&pic, id).0.publication;
    let phase: u64 = std::env::var("B2Z_REENTRY_PHASE_MS").map_or(0, |v| v.parse().unwrap());
    if phase != 0 {
        advance(&pic, phase);
    }
    let mut rows = vec![];
    let mut passed = false;
    for target in [
        1_263_000_000_000u128,
        1_290_000_000_000,
        1_300_000_000_000,
        1_328_000_000_000,
        1_330_000_000_000,
        1_330_250_000_000,
        1_330_500_000_000,
        1_330_750_000_000,
        1_331_000_000_000,
        1_332_000_000_000,
        1_333_000_000_000,
        1_335_000_000_000,
        1_340_000_000_000,
        1_380_000_000_000,
    ] {
        // Take the settled balance before credit. No management update reads
        // advance the fixture during the measurement loop.
        for _ in 0..20 {
            let (_, total) = read();
            if total == pic.cycle_balance(id) && !status(&pic, id).source.scan_in_flight {
                break;
            }
            advance(&pic, 250);
        }
        let (liquid, total) = read();
        assert_eq!(total - liquid, freezing);
        assert!(!status(&pic, id).source.scan_in_flight);
        pic.add_cycles(id, target.checked_sub(liquid).unwrap());
        let (balance, start_total) = read();
        assert_eq!(balance, target);
        let before = status(&pic, id);
        assert_eq!(before.run.pace.as_ref().unwrap().mode, "ReserveProtection");
        let mut opened = None;
        let mut minimum_total = start_total;
        let mut trace = vec![];
        let seconds = 145;
        for second in 1..=seconds {
            // Tick each consensus round so an outstanding Index await and
            // the following refund remain distinct observations.
            pic.advance_time(Duration::from_secs(1));
            pic.tick();
            let now = status(&pic, id);
            let (liquid, current_total) = read();
            minimum_total = minimum_total.min(current_total);
            if now.run.pace.as_ref().unwrap().admission_open && opened.is_none() {
                assert_eq!(now.run.pace.as_ref().unwrap().mode, "Trickle");
                assert_eq!(now.run.pace.as_ref().unwrap().supported_milli, 10);
                opened = Some(second);
            }
            if now.source.scan_in_flight || second % 10 == 0 || opened == Some(second) {
                trace.push(json!({"second":second,"liquid_cycles":liquid.to_string(),"total_cycles":current_total.to_string(),
                    "index_calls":now.source.index_calls,"index_in_flight":now.source.scan_in_flight,
                    "open":now.run.pace.as_ref().unwrap().admission_open,"completed_segments":now.run.completed_segments}));
            }
        }
        let after = status(&pic, id);
        let (ending_liquid, ending_total) = read();
        let row = json!({"starting_settled_liquid_cycles":target.to_string(),
            "ending_query_liquid_cycles":ending_liquid.to_string(),
            "net_balance_movement_cycles":(start_total as i128-ending_total as i128).to_string(),
            "peak_balance_drop_cycles":(start_total-minimum_total).to_string(),
            "ending_source_in_flight":after.source.scan_in_flight,"index_calls":after.source.index_calls-before.source.index_calls,
            "source_cursor":after.source.admitted_to_exclusive,
            "open_second":opened,"seconds":seconds,"publication_delta":after.run.completed_segments-before.run.completed_segments,
            "trace":trace});
        println!("REENTRY {}", serde_json::to_string(&row).unwrap());
        rows.push(row);
        if opened.is_some() {
            assert_eq!(after.run.pace.as_ref().unwrap().mode, "Trickle");
            assert!(after.run.pace.as_ref().unwrap().admission_open);
            for _ in 0..310 {
                if status(&pic, id).run.completed_segments >= before.run.completed_segments + 2 {
                    break;
                }
                advance(&pic, 1000);
            }
            let accepted = status(&pic, id);
            assert!(accepted.run.completed_segments >= before.run.completed_segments + 2);
            assert!(
                accepted.source.index_calls > initial.source.index_calls
                    && accepted.source.binding_checked
            );
            assert!(accepted.source.last_error.is_none() && accepted.run.last_error.is_none());
            assert!(accepted.run.pace.as_ref().unwrap().admission_open);
            assert_eq!(
                accepted.source.admitted_to_exclusive,
                initial.source.admitted_to_exclusive
            );
            let (_, publication) = capture(&pic, id, &out, 1);
            let last: u64 = publication
                .head
                .segment_id
                .as_ref()
                .unwrap()
                .0
                .to_string()
                .parse()
                .unwrap();
            let preceding = capture_retained(&pic, id, &out, last - 1, 0);
            assert!(preceding.head.seal.is_some());
            assert!(publication.head.logical_end.0 > preceding.head.logical_end.0);
            assert_eq!(
                publication.head.source_to_exclusive,
                preceding.head.source_to_exclusive
            );
            assert!(publication.head.seal.is_some());
            assert_ne!(observe(&pic, id).0.publication, initial_publication);
            let (settled_liquid, _) = read();
            std::fs::write(out.join("reentry.json"),serde_json::to_vec_pretty(&json!({
                "backend_sha256":pin,"observations":rows,"freezing_cycles":freezing.to_string(),
                "published_segments":accepted.run.completed_segments-before.run.completed_segments,
                "retained_segment":preceding.head.segment_id,"last_segment":publication.head.segment_id,"publication_state_hash":publication.head.state_hash,
                "settled_liquid_after_publications":settled_liquid.to_string(),
                "source_binding_checked":accepted.source.binding_checked,
                "source_calls":accepted.source.index_calls-initial.source.index_calls,
                "automatic_trickle":accepted.run.pace.as_ref().unwrap().admission_open,
            })).unwrap()).unwrap();
            passed = true;
            break;
        }
        assert_eq!(after.run.completed_segments, before.run.completed_segments);
    }
    assert!(
        passed,
        "exact Rules20 failed to re-enter over the tested balances"
    );
}

#[test]
#[ignore = "exact Rules20 to Rules21 cutover with disposable official Ledger and Index"]
fn rules21_reservoir_epoch() {
    use b2z_native::{purchases_v6::Plan, reservoirs};
    let out = PathBuf::from(std::env::var_os("S14_DEPLOYMENT_OUTPUT").unwrap()).join("rules21");
    std::fs::create_dir_all(&out).unwrap();
    let incumbent = bytes("B2Z_RULES20_CANDIDATE_WASM");
    assert_eq!(
        dtr_wire::hash(&incumbent),
        "e81268c53bb0937e4e3adc99f36b34da10cd5762419e2e61f48fb8595359ce1d"
    );
    let candidate = bytes("B2Z_RULES21_CANDIDATE_WASM");
    let recovery = bytes("B2Z_RULES21_RECOVERY_WASM");
    assert_ne!(dtr_wire::hash(&recovery), dtr_wire::hash(&candidate));
    let payer = Principal::self_authenticating([9; 32]);
    let account = AccountIdentifier::new(&payer, &DEFAULT_SUBACCOUNT).to_hex();
    // Bind the disposable fixture's broad active island to its funded test principal.
    let mut initial = seed("two_ball");
    let old_account = initial.cannons[0].account.clone();
    for cannon in &mut initial.cannons {
        assert_eq!(cannon.account, old_account);
        cannon.account = account.clone();
    }
    for player in &mut initial.playability.as_mut().unwrap().players {
        if player.account == old_account {
            player.account = account.clone();
        }
    }
    let (pic, id, ledger, actual_payer) = arena_setup_world_fee_clock_payers_options(
        bytes("B2Z_COST_PROFILE_WASM"),
        initial.encode().unwrap(),
        10_000,
        0,
        &[],
        true,
    );
    assert_eq!(actual_payer, payer);
    let installed = || {
        hex(&pic
            .canister_status(id, Some(controller()))
            .unwrap()
            .module_hash
            .unwrap())
    };
    let recover = || {
        let prior = observe(&pic, id).0.publication;
        let state = arena_world(&pic, id);
        let retained = retained_bytes(&pic, id);
        let balance = pic.cycle_balance(id);
        upgrade_during_recovery(&pic, id, &recovery).unwrap();
        let debit = balance - pic.cycle_balance(id);
        assert_eq!(installed(), dtr_wire::hash(&recovery));
        assert_eq!(observe(&pic, id).0.publication, prior);
        assert_eq!(arena_world(&pic, id), state);
        assert_eq!(retained_bytes(&pic, id), retained);
        assert!(transition_drained(&pic, id));
        assert!(!status(&pic, id).run.running);
        debit
    };
    let compact = PathBuf::from(std::env::var_os("B2Z_COST_COMPACT_WASM").unwrap());
    compact_cutover(&pic, id, ledger, &compact, &out);
    playability_installed::one_tick(&pic, id);
    upgrade_during_recovery(&pic, id, &incumbent).unwrap();
    activate_rules20_for_burn(&pic, id);
    let pre = arena_world(&pic, id);
    let cell = (0..1_000_000)
        .find(|&cell| {
            matches!(
                reservoirs::prepare(&pre, &account, 10_000_000, cell).unwrap(),
                Plan::Reservoir { .. }
            )
        })
        .expect("legal active Reservoir site");
    let memo = format!("RESERVOIR {cell}");
    let send = |amount| transfer_text(&pic, ledger, payer, id, amount, memo.as_bytes());
    let admit = |last| {
        for _ in 0..300 {
            advance(&pic, 1000);
            let s = status(&pic, id);
            assert!(s.run.last_error.is_none(), "{:?}", s.run.last_error);
            if s.source.admitted_to_exclusive > last {
                return;
            }
        }
        panic!("Index did not admit payment through position {last}");
    };
    let prior = send(10_000);
    admit(prior);
    playability_installed::one_tick(&pic, id);
    let (original, _) = capture(&pic, id, &out, 0);
    let audit =
        |n| decode::<Value>(&std::fs::read(out.join(format!("{n}-events.bin"))).unwrap()).unwrap();
    assert_eq!(audit(0)["receipts"][0]["reason"], "UNDERFUNDED");
    let before = arena_world(&pic, id);
    assert!(!reservoirs::has(&before, cell));
    let upgrade_start = pic.cycle_balance(id);
    upgrade_during_recovery(&pic, id, &candidate).unwrap();
    let upgrade_end = pic.cycle_balance(id);
    assert_eq!(observe(&pic, id).0.publication, original.publication);
    upgrade_during_recovery(&pic, id, &incumbent).unwrap();
    assert_eq!(observe(&pic, id).0.publication, original.publication);
    upgrade_during_recovery(&pic, id, &candidate).unwrap();
    playability_installed::prepare(&pic, id, "prepare_rules21_transition");
    for _ in 0..1800 {
        let raw: Vec<u8> = get_query(
            &pic,
            id,
            "rules21_transition_status",
            encode_args(()).unwrap(),
        );
        let view: Value = dtr_wire::decode(&raw).unwrap();
        if view["transition"]["phase"] == "ready" && transition_drained(&pic, id) {
            break;
        }
        advance(&pic, 1000);
    }
    assert!(transition_drained(&pic, id));
    let (old, predecessor) = capture(&pic, id, &out, 0);
    assert_eq!(old.publication, original.publication);
    let prepared_recovery_debit = recover();
    let raw: Vec<u8> = get_query(
        &pic,
        id,
        "rules21_transition_status",
        encode_args(()).unwrap(),
    );
    assert_eq!(
        decode::<Value>(&raw).unwrap()["transition"]["phase"],
        "ready"
    );
    let denied = pic
        .update_call(
            id,
            payer,
            "commit_rules21_transition",
            candid::encode_one(predecessor.head.manifest_hash.clone()).unwrap(),
        )
        .unwrap();
    assert_eq!(
        decode_one::<Result<Vec<u8>, String>>(&denied)
            .unwrap()
            .unwrap_err(),
        "controller only"
    );
    let wrong = pic
        .update_call(
            id,
            controller(),
            "commit_rules21_transition",
            candid::encode_one("00".repeat(32)).unwrap(),
        )
        .unwrap();
    assert!(
        decode_one::<Result<Vec<u8>, String>>(&wrong)
            .unwrap()
            .is_err()
    );
    upgrade_during_recovery(&pic, id, &candidate).unwrap();
    assert_eq!(observe(&pic, id).0.publication, old.publication);
    let commit = || {
        get_result::<Vec<u8>>(
            &pic,
            id,
            "commit_rules21_transition",
            candid::encode_one(predecessor.head.manifest_hash.clone()).unwrap(),
        )
    };
    let commit_start = pic.cycle_balance(id);
    commit();
    let commit_end = pic.cycle_balance(id);
    let (new, successor) = capture(&pic, id, &out, 1);
    let migrated = arena_world(&pic, id);
    let mut expected = before.clone();
    expected.version = 13;
    assert_eq!(migrated, expected);
    assert_eq!(successor.head.logical_end, predecessor.head.logical_end);
    assert_eq!(
        successor.head.source_to_exclusive,
        predecessor.head.source_to_exclusive
    );
    commit();
    assert_eq!(observe(&pic, id).0.publication, new.publication);
    let rejected = upgrade_during_recovery(&pic, id, &incumbent).unwrap_err();
    assert!(
        rejected.reject_message.contains("rules21_transition"),
        "{rejected:?}"
    );
    assert_eq!(installed(), dtr_wire::hash(&candidate));
    assert_eq!(observe(&pic, id).0.publication, new.publication);
    upgrade_during_recovery(&pic, id, &candidate).unwrap();
    assert_eq!(observe(&pic, id).0.publication, new.publication);
    let positions = [send(9_999), send(10_000), send(10_000)];
    admit(positions[2]);
    playability_installed::one_tick(&pic, id);
    capture(&pic, id, &out, 2);
    let paid = arena_world(&pic, id);
    assert!(reservoirs::has(&paid, cell));
    assert_eq!(paid.received_e8s.0, &migrated.received_e8s.0 + 29_999u64);
    let events = audit(2);
    let receipts = events["receipts"].as_array().unwrap();
    assert_eq!(receipts.len(), 3);
    for (receipt, reason) in receipts
        .iter()
        .zip(["UNDERFUNDED", "ACCEPTED", "SITE_OCCUPIED"])
    {
        assert_eq!(receipt["reason"], reason);
    }
    let wanted = positions
        .into_iter()
        .map(|p| (p, ("ACCEPTED".into(), 0, None)))
        .collect();
    let mut official = super::delegation_installed::official_inputs(&pic, id, &wanted);
    official.sort_by_key(|(payment, _)| payment.position);
    let inputs = official
        .into_iter()
        .map(|(payment, _)| b2z_native::Input {
            position: Int(payment.position.into()),
            payload_hex: hex(&payment.encode().unwrap()),
        })
        .collect::<Vec<_>>();
    std::fs::write(out.join("2-inputs.bin"), dtr_wire::encode(&inputs).unwrap()).unwrap();
    let replay = std::process::Command::new("node")
        .current_dir(Path::new(env!("CARGO_MANIFEST_DIR")).join("../.."))
        .arg("tools/verify_rules20_installed_replay.mjs")
        .arg(&out)
        .arg("2")
        .output()
        .unwrap();
    assert!(
        replay.status.success(),
        "{}",
        String::from_utf8_lossy(&replay.stderr)
    );
    let paid_recovery_debit = recover();
    commit();
    assert_eq!(arena_world(&pic, id), paid);
    upgrade_during_recovery(&pic, id, &candidate).unwrap();
    assert_eq!(installed(), dtr_wire::hash(&candidate));
    assert_eq!(arena_world(&pic, id), paid);
    assert!(transition_drained(&pic, id));
    std::fs::write(out.join("cutover-result.json"),serde_json::to_vec_pretty(&json!({
        "candidate":dtr_wire::hash(&candidate),"incumbent":dtr_wire::hash(&incumbent),
        "recovery":dtr_wire::hash(&recovery),"prepared_recovery_debit":prepared_recovery_debit.to_string(),
        "paid_recovery_debit":paid_recovery_debit.to_string(),"downgrade_rejection":rejected.reject_message,
        "cell":cell,"prior":prior,"positions":positions,"receipt_reasons":receipts.iter().map(|r|&r["reason"]).collect::<Vec<_>>(),
        "upgrade_cycles_before":upgrade_start.to_string(),"upgrade_cycles_after":upgrade_end.to_string(),
        "commit_cycles_before":commit_start.to_string(),"commit_cycles_after":commit_end.to_string()
    })).unwrap()).unwrap();
    if std::env::var("B2Z_COMPETITION_REHEARSAL").as_deref() == Ok("1") {
        competition_rehearsal(&pic, id, ledger, payer, &out);
    } else if std::env::var("B2Z_COMPETITION_PROFILE").as_deref() == Ok("1") {
        profile_competition(&pic, id, &out);
    }
}

// Extend only the explicit disposable rehearsal, after the epoch and replay checks.
// Identities live in the SDK child. Only its public distribution principal crosses here.
fn competition_rehearsal(
    pic: &PocketIc,
    id: Principal,
    ledger: Principal,
    payer: Principal,
    out: &Path,
) {
    let repo = Path::new(env!("CARGO_MANIFEST_DIR")).join("../..");
    let log = std::fs::File::create(out.join("competition.log")).unwrap();
    let mut worker = std::process::Command::new("node")
        .current_dir(&repo)
        .arg("tools/test_b2z_competition_installed.mjs")
        .arg(out)
        .stdout(log.try_clone().unwrap())
        .stderr(log)
        .spawn()
        .unwrap();
    let principal = out.join("distribution.principal");
    for _ in 0..300 {
        if principal.exists() || worker.try_wait().unwrap().is_some() {
            break;
        }
        std::thread::sleep(Duration::from_millis(100));
    }
    let distributor = Principal::from_text(std::fs::read_to_string(principal).unwrap()).unwrap();
    assert_ne!(distributor, payer);
    let now = pocket_ic::Time::from(std::time::SystemTime::now());
    assert!(pic.get_time() < now);
    pic.set_time(now);
    let funding = transfer(
        pic,
        ledger,
        payer,
        AccountIdentifier::new(&distributor, &DEFAULT_SUBACCOUNT),
        100_000_000,
        [0; 8],
    );
    for _ in 0..20 {
        pic.tick();
    }
    playability_installed::configuration(pic, id, 512);
    let mut live =
        PocketIc::new_from_existing_instance(pic.get_server_url(), pic.instance_id(), None);
    let gateway = live.make_live(None);
    let root = pic.root_key().unwrap();
    let config = json!({
        "network":"pocketic-local", "host":gateway.as_str(), "canister_id":id.to_text(),
        "ledger":ledger.to_text(), "index":status(pic,id).source.index.to_text(),
        "recipient":AccountIdentifier::new(&id,&DEFAULT_SUBACCOUNT).to_hex(),
        "root_key_hex":hex(&root), "fixture_funding":funding,
        "controlled_fixture_accounts":arena_world(pic,id).cannons.iter().map(|c|c.account.clone()).collect::<Vec<_>>()
    });
    std::fs::write(out.join("root-key.der"), root).unwrap();
    std::fs::write(
        out.join("metadata.tmp"),
        serde_json::to_vec_pretty(&config).unwrap(),
    )
    .unwrap();
    std::fs::rename(out.join("metadata.tmp"), out.join("metadata.json")).unwrap();
    assert!(worker.wait().unwrap().success(), "Inspect competition.log");
}

// Profile only after the release module has passed the actual transition and replay.
// This instrumented build is confined to the disposable fixture.
fn profile_competition(pic: &PocketIc, id: Principal, out: &Path) {
    let instrumented = bytes("B2Z_COST_PROFILE_WASM");
    let prior = arena_world(pic, id);
    upgrade_during_recovery(pic, id, &instrumented).unwrap();
    assert_eq!(arena_world(pic, id), prior);
    playability_installed::configuration(pic, id, 512);
    let first = status(pic, id).run.completed_segments;
    let mut rows = Vec::new();
    // Match the retained workload in the earlier compact-state experiment.
    // Samples 3..6 give early costs, 18..21 include steady eviction.
    const CHECKPOINTS: u64 = 21;
    for _ in 0..(CHECKPOINTS * 128) {
        advance(pic, 250);
        let state = status(pic, id);
        assert!(state.run.last_error.is_none(), "{:?}", state.run.last_error);
        let done = state.run.completed_segments - first;
        if done <= rows.len() as u64 {
            continue;
        }
        assert_eq!(done, rows.len() as u64 + 1);
        let (obs, publication) = capture(pic, id, out, done + 2);
        rows.push(json!({
            "head":publication.head.segment_id, "publication":dtr_wire::hash(&obs.publication),
            "artifacts":publication.artifacts, "work":state.run.last_segment_work,
            "callbacks":state.run.callback_count, "cycles":pic.cycle_balance(id).to_string(),
            "time_ns":pic.get_time().as_nanos_since_unix_epoch().to_string(),
            "counters": profile(pic,id,true)
        }));
        if done == CHECKPOINTS {
            break;
        }
    }
    assert_eq!(rows.len() as u64, CHECKPOINTS);
    std::fs::write(
        out.join("checkpoint-profile.json"),
        serde_json::to_vec_pretty(&json!({
            "instrumented_sha256":dtr_wire::hash(&instrumented), "checkpoints":rows
        }))
        .unwrap(),
    )
    .unwrap();

    // The test-hooks module is installed only on this disposable subnet.
    // Exclude the synthetic liquid adjustment from measured background cost.
    get_result::<Status>(
        pic,
        id,
        "test_liquid_budget",
        candid::encode_one(900_000_000_000u64).unwrap(),
    );
    let sample = || {
        let state = status(pic, id);
        let pace = state.run.pace.unwrap();
        assert_eq!(pace.mode, "ReserveProtection");
        assert!(!pace.admission_open);
        assert!(state.run.last_error.is_none() && state.source.last_error.is_none());
        assert_eq!(state.run.completed_segments, first + CHECKPOINTS);
        json!({
            "cycles":pic.cycle_balance(id).to_string(),
            "time_ns":pic.get_time().as_nanos_since_unix_epoch().to_string(),
            "publication":dtr_wire::hash(&observe(pic,id).0.publication),
            "counters":profile(pic,id,true)
        })
    };
    let before = sample();
    for _ in 0..30 {
        advance(pic, 30_000);
    }
    let after = sample();
    assert_eq!(before["publication"], after["publication"]);
    std::fs::write(
        out.join("protected-profile.json"),
        serde_json::to_vec_pretty(&json!({"before":before,"after":after})).unwrap(),
    )
    .unwrap();
}
