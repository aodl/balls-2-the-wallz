//! B2Z wall-clock scheduling only. Never changes logical velocities, scores or seals.
use candid::CandidType;
use serde::Deserialize;

// Liquid API already accounts for freezing/resource and current message/call reserves.
// Extra headroom below is application policy, not another subtraction of those reserves.
pub const INDEX_FLOOR: u128 = 150_000_000_000;
pub const TRICKLE_EXIT: u128 = 1_000_000_000_000;
pub const TRICKLE_ENTER: u128 = 1_250_000_000_000;
pub const LIFELINE_EXIT: u128 = 2_000_000_000_000;
pub const LIFELINE_ENTER: u128 = 3_000_000_000_000;
pub const SURVIVAL_EXIT: u128 = 4_000_000_000_000;
pub const SURVIVAL_ENTER: u128 = 5_000_000_000_000;
pub const CONSERVE_EXIT: u128 = 8_000_000_000_000;
pub const CONSERVE_ENTER: u128 = 10_000_000_000_000;
pub const STEADY_EXIT: u128 = 12_000_000_000_000;
pub const STEADY_ENTER: u128 = 15_000_000_000_000;
pub const ECONOMY_EXIT: u128 = 16_000_000_000_000;
pub const ECONOMY_ENTER: u128 = 20_000_000_000_000;
pub const CRUISE_EXIT: u128 = 24_000_000_000_000;
pub const CRUISE_ENTER: u128 = 30_000_000_000_000;
pub const NORMAL_EXIT: u128 = 30_000_000_000_000;
pub const NORMAL_ENTER: u128 = 40_000_000_000_000;
pub const MAX_ACTIONS: usize = 8;
pub const MAX_WORK: u64 = 2048;
pub const INSTRUCTION_YIELD: u64 = 600_000_000;

const MIN_PERFORMANCE_MILLI: u32 = 10;
const PERFORMANCE_SAMPLE_COUNT: u8 = 3;
const RECOVERY_SAMPLE_COUNT: u8 = 5;

#[derive(Clone, Copy, Debug, PartialEq, Eq, Default)]
pub enum Mode {
    Normal,
    Cruise,
    Economy,
    Steady,
    Conserve,
    Survival,
    Lifeline,
    Trickle,
    #[default]
    ReserveProtection,
}

impl Mode {
    pub fn name(self) -> String {
        format!("{self:?}")
    }

    pub fn milli(self) -> u32 {
        match self {
            Self::Normal => 1000,
            Self::Cruise => 750,
            Self::Economy => 500,
            Self::Steady => 300,
            Self::Conserve => 200,
            Self::Survival => 100,
            Self::Lifeline => 50,
            Self::Trickle => 10,
            Self::ReserveProtection => 0,
        }
    }

    pub fn rank(self) -> u8 {
        match self {
            Self::Normal => 8,
            Self::Cruise => 7,
            Self::Economy => 6,
            Self::Steady => 5,
            Self::Conserve => 4,
            Self::Survival => 3,
            Self::Lifeline => 2,
            Self::Trickle => 1,
            Self::ReserveProtection => 0,
        }
    }

    fn exit(self) -> u128 {
        match self {
            Self::Normal => NORMAL_EXIT,
            Self::Cruise => CRUISE_EXIT,
            Self::Economy => ECONOMY_EXIT,
            Self::Steady => STEADY_EXIT,
            Self::Conserve => CONSERVE_EXIT,
            Self::Survival => SURVIVAL_EXIT,
            Self::Lifeline => LIFELINE_EXIT,
            Self::Trickle => TRICKLE_EXIT,
            Self::ReserveProtection => 0,
        }
    }
}

const ACTIVE_MODES: [Mode; 8] = [
    Mode::Normal,
    Mode::Cruise,
    Mode::Economy,
    Mode::Steady,
    Mode::Conserve,
    Mode::Survival,
    Mode::Lifeline,
    Mode::Trickle,
];

fn entry(mode: Mode) -> u128 {
    match mode {
        Mode::Normal => NORMAL_ENTER,
        Mode::Cruise => CRUISE_ENTER,
        Mode::Economy => ECONOMY_ENTER,
        Mode::Steady => STEADY_ENTER,
        Mode::Conserve => CONSERVE_ENTER,
        Mode::Survival => SURVIVAL_ENTER,
        Mode::Lifeline => LIFELINE_ENTER,
        Mode::Trickle => TRICKLE_ENTER,
        Mode::ReserveProtection => u128::MAX,
    }
}

fn enterable(balance: u128) -> Mode {
    ACTIVE_MODES
        .into_iter()
        .find(|mode| balance >= entry(*mode))
        .unwrap_or(Mode::ReserveProtection)
}

pub fn select(current: Mode, liquid: u128) -> Mode {
    if liquid < TRICKLE_EXIT {
        return Mode::ReserveProtection;
    }
    let fastest = enterable(liquid);
    if fastest.rank() > current.rank() {
        return fastest;
    }
    if current != Mode::ReserveProtection && liquid >= current.exit() {
        return current;
    }
    ACTIVE_MODES
        .into_iter()
        .find(|mode| mode.rank() < current.rank() && liquid >= mode.exit())
        .unwrap_or(fastest)
}

#[derive(Clone, CandidType, Deserialize)]
pub struct Hint {
    pub mode: String,
    /// Funding-selected gameplay target. This is never reduced because of world size.
    pub nominal_milli: u32,
    /// Actual scheduler target after the independently measured performance envelope.
    pub supported_milli: u32,
    pub performance_limited: bool,
    pub admission_open: bool,
}

// TEMPORARY DEVELOPMENT ONLY — REMOVE BEFORE PUBLIC LAUNCH
#[cfg(feature = "developer-speed")]
pub const DEV_DEFAULT_SECONDS: u16 = 120;
#[cfg(feature = "developer-speed")]
const DEV_MAX_SECONDS: u16 = 300;
#[cfg(feature = "developer-speed")]
pub const DEV_RECOVERY_RESERVE: u128 = TRICKLE_ENTER + 100_000_000_000;
#[cfg(feature = "developer-speed")]
const DEV_TICK_ALLOWANCE: u128 = 6_000_000_000;
// Mainnet Rules18 seals took about 656M instructions in the measured world.
// Permit the first bounded step beside such a seal without increasing its work.
#[cfg(feature = "developer-speed")]
pub const DEV_SEAL_STEP_LIMIT: u64 = 1_250_000_000;

pub struct Clock {
    #[cfg(feature = "developer-speed")]
    pub dev_until_ns: Option<u64>,
    #[cfg(feature = "developer-speed")]
    pub dev_last_stop: Option<&'static str>,
    #[cfg(feature = "developer-speed")]
    dev_published: bool,
    pub mode: Mode,
    pub due: u64,
    pub batch_started: u64,
    pub performance_milli: u32,
    pub overrun: u8,
    pub healthy: u8,
    pub last_published: u64,
    pub rest_since_publication: u64,
}

impl Default for Clock {
    fn default() -> Self {
        Self {
            mode: Mode::ReserveProtection,
            #[cfg(feature = "developer-speed")]
            dev_until_ns: None,
            #[cfg(feature = "developer-speed")]
            dev_last_stop: None,
            #[cfg(feature = "developer-speed")]
            dev_published: false,
            due: 0,
            batch_started: 0,
            performance_milli: 1000,
            overrun: 0,
            healthy: 0,
            last_published: 0,
            rest_since_publication: 0,
        }
    }
}

impl Clock {
    pub fn refresh(&mut self, liquid: u128) {
        let mode = select(self.mode, liquid);
        let previous = std::mem::replace(&mut self.mode, mode);
        if ordinary_mode(mode) != ordinary_mode(previous) {
            #[cfg(feature = "developer-speed")]
            if self.dev_until_ns.is_some() {
                return;
            }
            self.due = if cfg!(feature = "prelaunch-trickle") && self.last_published != 0 {
                self.last_published.saturating_add(self.period(1))
            } else {
                0
            };
            self.overrun = 0;
            self.healthy = 0;
        }
    }

    fn nominal_milli(&self) -> u32 {
        #[cfg(feature = "developer-speed")]
        if self.dev_until_ns.is_some() && self.mode != Mode::ReserveProtection {
            return Mode::Normal.milli();
        }
        ordinary_mode(self.mode).milli()
    }
    fn supported_milli(&self) -> u32 {
        self.nominal_milli().min(self.performance_milli)
    }

    // TEMPORARY DEVELOPMENT ONLY — REMOVE BEFORE PUBLIC LAUNCH
    #[cfg(feature = "developer-speed")]
    pub fn start_dev_speed(&mut self, now: u64, duration: u16, liquid: u128) -> Result<(), String> {
        if !(1..=DEV_MAX_SECONDS).contains(&duration) {
            return Err("Full Speed requires 1–300 seconds".into());
        }
        self.refresh_dev_speed(now, liquid, true);
        if self.dev_until_ns.is_some() {
            return Err("Deactivate the existing Full Speed window before starting another".into());
        }
        if !self.can_start_dev_speed(liquid, duration) {
            return Err(
                "Full Speed requires healthy execution and enough liquid recovery reserve".into(),
            );
        }
        self.dev_until_ns = Some(
            now.checked_add(u64::from(duration) * 1_000_000_000)
                .ok_or("Full Speed deadline overflow")?,
        );
        self.dev_last_stop = None;
        self.dev_published = false;
        self.due = self.last_published.saturating_add(self.period(1)).max(now);
        self.rest_since_publication = now.saturating_sub(self.last_published);
        self.overrun = 0;
        self.healthy = 0;
        Ok(())
    }

    #[cfg(feature = "developer-speed")]
    pub fn can_start_dev_speed(&self, liquid: u128, duration: u16) -> bool {
        self.mode != Mode::ReserveProtection
            && self.dev_resources_safe(liquid)
            && liquid >= DEV_RECOVERY_RESERVE + DEV_TICK_ALLOWANCE * u128::from(duration)
    }

    #[cfg(feature = "developer-speed")]
    pub fn dev_resources_safe(&self, liquid: u128) -> bool {
        liquid >= DEV_RECOVERY_RESERVE + DEV_TICK_ALLOWANCE
            && self.performance_milli == Mode::Normal.milli()
    }

    #[cfg(feature = "developer-speed")]
    pub fn refresh_dev_speed(&mut self, now: u64, liquid: u128, running: bool) {
        if let Some(end) = self.dev_until_ns {
            if !running {
                self.end_dev_speed(now, "simulation-stopped");
            } else if now >= end {
                self.end_dev_speed(now, "window-expired");
            } else if self.mode == Mode::ReserveProtection
                || liquid < DEV_RECOVERY_RESERVE + DEV_TICK_ALLOWANCE
            {
                self.end_dev_speed(now, "recovery-reserve");
            } else if !self.dev_resources_safe(liquid) {
                self.end_dev_speed(now, "performance-limit");
            }
        }
    }

    #[cfg(feature = "developer-speed")]
    pub fn end_dev_speed(&mut self, now: u64, reason: &'static str) {
        if self.dev_until_ns.take().is_some() {
            self.dev_last_stop = Some(reason);
            self.due = self.last_published.saturating_add(self.period(1)).max(now);
            self.overrun = 0;
            self.healthy = 0;
        }
    }

    /// Keep very slow publications at a bounded wall-clock cadence. This changes
    /// only segment boundaries; the kernel still advances every logical tick.
    pub fn publication_ticks(&self, configured: u64) -> u64 {
        #[cfg(feature = "developer-speed")]
        if self.dev_until_ns.is_some() {
            return 1;
        }
        if matches!(
            ordinary_mode(self.mode),
            Mode::Survival | Mode::Lifeline | Mode::Trickle
        ) {
            configured.min(1)
        } else {
            configured
        }
    }

    pub fn hint(&self) -> Hint {
        let nominal_milli = self.nominal_milli();
        let supported_milli = self.supported_milli();
        #[cfg(feature = "developer-speed")]
        let full_speed = self.dev_until_ns.is_some() && self.mode != Mode::ReserveProtection;
        #[cfg(not(feature = "developer-speed"))]
        let full_speed = false;
        Hint {
            mode: if full_speed {
                // The ordinary observer already knows this authoritative cadence tier.
                Mode::Normal.name()
            } else {
                ordinary_mode(self.mode).name()
            },
            nominal_milli,
            supported_milli,
            performance_limited: supported_milli < nominal_milli,
            admission_open: self.mode != Mode::ReserveProtection,
        }
    }

    pub fn period(&self, ticks: u64) -> u64 {
        let rate = self.supported_milli();
        if rate == 0 {
            60_000_000_000
        } else {
            ticks.saturating_mul(1_000_000_000_000) / u64::from(rate)
        }
    }

    pub fn wait(&mut self, now: u64, ticks: u64) -> u64 {
        let period = self.period(ticks);
        if cfg!(feature = "prelaunch-trickle") && self.due == 0 {
            self.due = now.saturating_add(period);
        }
        if self.due == 0 || now > self.due.saturating_add(period.saturating_mul(2)) {
            self.due = now;
        }
        self.due.saturating_sub(now)
    }

    pub fn scheduled_wait(&mut self, now: u64, ticks: u64) -> u64 {
        let wait = self.wait(now, ticks);
        self.rest_since_publication = self.rest_since_publication.saturating_add(wait);
        wait
    }

    pub fn published(&mut self, now: u64, ticks: u64, ordinary: bool) {
        let compute = now.saturating_sub(self.batch_started);
        let delivery = if self.last_published == 0 {
            0
        } else {
            now.saturating_sub(self.last_published)
                .saturating_sub(self.rest_since_publication)
        };
        let elapsed = compute.max(delivery);
        self.last_published = now;
        self.rest_since_publication = 0;
        let period = self.period(ticks);
        #[cfg(feature = "developer-speed")]
        if self.dev_until_ns.is_some() {
            if compute > period {
                self.end_dev_speed(now, "checkpoint-compute");
            } else if elapsed > 2 * period {
                self.end_dev_speed(now, "checkpoint-delivery");
            } else {
                // Keep the one-second schedule phase through ordinary IC round
                // jitter. Do not immediately replay a missed checkpoint.
                self.due = if self.dev_published {
                    self.due
                        .saturating_add(period)
                        .max(now.saturating_add(period / 2))
                } else {
                    self.dev_published = true;
                    now.saturating_add(period)
                };
            }
            self.batch_started = 0;
            return;
        }
        if ordinary && elapsed > period {
            self.overrun = self.overrun.saturating_add(1);
            self.healthy = 0;
        } else if ordinary
            && self.performance_milli < self.mode.milli()
            && elapsed <= period.saturating_mul(3) / 4
        {
            self.overrun = 0;
            self.healthy = self.healthy.saturating_add(1);
        } else {
            self.overrun = 0;
            self.healthy = 0;
        }
        if self.overrun >= PERFORMANCE_SAMPLE_COUNT {
            let sustainable = ticks.saturating_mul(800_000_000_000) / elapsed.max(1);
            self.performance_milli = self
                .performance_milli
                .min(sustainable.clamp(u64::from(MIN_PERFORMANCE_MILLI), 1000) as u32);
            self.overrun = 0;
            self.healthy = 0;
        } else if self.healthy >= RECOVERY_SAMPLE_COUNT {
            self.performance_milli = self
                .performance_milli
                .saturating_add(50)
                .max(self.performance_milli.saturating_mul(5) / 4)
                .min(1000);
            self.healthy = 0;
        }
        let period = self.period(ticks);
        if self.due == 0 || now > self.due.saturating_add(period.saturating_mul(2)) {
            self.due = now;
        }
        self.due = if cfg!(feature = "prelaunch-trickle") {
            now.saturating_add(period)
        } else {
            self.due.saturating_add(period)
        };
        self.batch_started = 0;
    }
}

pub(super) fn ordinary_mode(funded: Mode) -> Mode {
    if cfg!(feature = "prelaunch-trickle") && funded != Mode::ReserveProtection {
        Mode::Trickle
    } else {
        funded
    }
}

#[cfg(all(test, feature = "prelaunch-trickle"))]
mod prelaunch_tests {
    use super::*;

    const SECOND: u64 = 1_000_000_000;

    #[test]
    fn cap_preserves_funding_hysteresis_and_deadlines_without_catchup() {
        let mut clock = Clock::default();
        clock.refresh(LIFELINE_ENTER);
        assert_eq!(clock.mode, Mode::Lifeline);
        assert_eq!(clock.hint().mode, "Trickle");
        assert_eq!(clock.hint().supported_milli, 10);
        assert!(clock.hint().admission_open);
        assert_eq!(clock.publication_ticks(8), 1);
        assert_eq!(clock.wait(1000 * SECOND, 1), 100 * SECOND);
        clock.refresh(SURVIVAL_ENTER);
        assert_eq!(clock.mode, Mode::Survival);
        assert_eq!(clock.wait(1010 * SECOND, 1), 90 * SECOND);
        clock.batch_started = 1115 * SECOND;
        clock.published(1115 * SECOND, 1, true);
        assert_eq!(clock.wait(1115 * SECOND, 1), 100 * SECOND);
        clock.refresh(TRICKLE_EXIT - 1);
        assert!(!clock.hint().admission_open);
        assert_eq!(clock.hint().supported_milli, 0);
        clock.refresh(TRICKLE_ENTER - 1);
        assert!(!clock.hint().admission_open);
        clock.refresh(TRICKLE_ENTER);
        assert_eq!(clock.wait(1120 * SECOND, 1), 95 * SECOND);
        assert!(clock.hint().admission_open);
    }

    #[test]
    fn funded_rates_and_short_compute_or_delivery_delays_stay_capped() {
        for balance in [NORMAL_ENTER, ECONOMY_ENTER] {
            let mut c = Clock::default();
            c.refresh(balance);
            assert_eq!(c.wait(SECOND, 1), 100 * SECOND);
            for n in 1..=PERFORMANCE_SAMPLE_COUNT {
                // Four seconds of compute and one second of late delivery
                // exceed the uncapped deadline but fit the Trickle period.
                let start = (1 + u64::from(n) * 105) * SECOND;
                c.batch_started = start - 4 * SECOND;
                c.rest_since_publication = 100 * SECOND;
                c.published(start, 1, true);
                assert_eq!(c.due, start + 100 * SECOND);
                assert_eq!(c.performance_milli, 1000);
            }
            c.performance_milli = 400;
            assert_eq!(c.hint().nominal_milli, 10);
            assert_eq!(c.hint().supported_milli, 10);
            assert!(!c.hint().performance_limited);
        }
    }

    #[test]
    fn override_ends_in_trickle_and_checks_reserve() {
        let mut clock = Clock::default();
        clock.refresh(LIFELINE_ENTER);
        let now = 1000 * SECOND;
        for reason in ["window-expired", "manual", "recovery-reserve"] {
            clock
                .start_dev_speed(now, DEV_DEFAULT_SECONDS, LIFELINE_ENTER)
                .unwrap();
            assert_eq!(clock.hint().supported_milli, 1000);
            match reason {
                "window-expired" => {
                    clock.refresh_dev_speed(now + 120 * SECOND, LIFELINE_ENTER, true)
                }
                "manual" => clock.end_dev_speed(now, reason),
                _ => clock.refresh_dev_speed(now, DEV_RECOVERY_RESERVE, true),
            }
            assert_eq!(clock.dev_last_stop, Some(reason));
            assert_eq!(clock.hint().supported_milli, 10);
            assert_eq!(clock.mode, Mode::Lifeline);
        }
        assert!(clock
            .start_dev_speed(now, DEV_DEFAULT_SECONDS, DEV_RECOVERY_RESERVE)
            .is_err());
        assert!(Clock::default().dev_until_ns.is_none());
    }
}

#[cfg(test)]
mod tests {
    // TEMPORARY DEVELOPMENT ONLY — REMOVE BEFORE PUBLIC LAUNCH
    #[test]
    #[cfg(feature = "developer-speed")]
    fn temporary_full_speed_does_not_change_adaptive_tier_or_replay_missed_ticks() {
        const SECOND: u64 = 1_000_000_000;
        let mut clock = Clock::default();
        let liquid = 2_500_000_000_000;
        clock.refresh(liquid);
        clock.last_published = 10 * SECOND;
        clock
            .start_dev_speed(20 * SECOND, DEV_DEFAULT_SECONDS, liquid)
            .unwrap();
        assert_eq!(clock.mode, Mode::Trickle);
        assert_eq!(clock.publication_ticks(3), 1);
        assert_eq!(clock.hint().supported_milli, 1_000);
        assert!(clock.hint().admission_open);
        assert!(clock.start_dev_speed(21 * SECOND, 120, liquid).is_err());
        assert_eq!(clock.wait(20 * SECOND, 1), 0);
        clock.batch_started = 20 * SECOND;
        clock.published(20 * SECOND, 1, true);
        assert_eq!(clock.wait(20 * SECOND + 1, 1), SECOND - 1);
        clock.wait(23 * SECOND, 1);
        clock.batch_started = 23 * SECOND;
        // A delayed callback terminates the experiment instead of replaying time.
        clock.published(23 * SECOND, 1, true);
        assert_eq!(clock.dev_until_ns, None);
        assert_eq!(clock.dev_last_stop, Some("checkpoint-delivery"));
        assert_eq!(clock.hint().supported_milli, 10);
        assert_eq!(clock.wait(23 * SECOND, 1), 100 * SECOND);
        clock.start_dev_speed(23 * SECOND, 120, liquid).unwrap();
        clock.refresh_dev_speed(143 * SECOND - 1, liquid, true);
        assert!(clock.dev_until_ns.is_some());
        clock.refresh_dev_speed(143 * SECOND, liquid, true);
        assert_eq!(clock.dev_until_ns, None);
        assert_eq!(clock.dev_last_stop, Some("window-expired"));
        assert_eq!(Clock::default().dev_until_ns, None);
    }

    #[test]
    #[cfg(feature = "developer-speed")]
    fn temporary_speed_keeps_phase_through_round_jitter_and_skips_missed_work() {
        const MS: u64 = 1_000_000;
        let liquid = 2_500_000_000_000;
        let mut clock = Clock::default();
        clock.refresh(liquid);
        clock.start_dev_speed(1900 * MS, 120, liquid).unwrap();
        clock.batch_started = 2000 * MS;
        clock.published(2000 * MS, 1, true);
        assert_eq!(clock.scheduled_wait(2000 * MS, 1), 1000 * MS);
        clock.batch_started = 3900 * MS;
        clock.published(3900 * MS, 1, true);
        assert_eq!(clock.scheduled_wait(3900 * MS, 1), 500 * MS);
        clock.batch_started = 4800 * MS;
        clock.published(4800 * MS, 1, true);
        assert_eq!(clock.scheduled_wait(4800 * MS, 1), 600 * MS);
        clock.batch_started = 5400 * MS;
        clock.published(6500 * MS, 1, true);
        assert_eq!(clock.dev_until_ns, None);
        assert_eq!(clock.dev_last_stop, Some("checkpoint-compute"));
    }

    #[test]
    #[cfg(feature = "developer-speed")]
    fn temporary_full_speed_is_fenced_by_resources_execution_and_manual_stop() {
        let mut clock = Clock::default();
        let floor = DEV_RECOVERY_RESERVE + DEV_TICK_ALLOWANCE;
        clock.refresh(floor);
        assert!(clock.start_dev_speed(0, 0, floor).is_err());
        assert!(clock.start_dev_speed(0, 301, floor).is_err());
        assert!(clock.start_dev_speed(0, 2, floor).is_err());
        clock.performance_milli = 999;
        assert!(clock.start_dev_speed(0, 1, floor).is_err());
        clock.performance_milli = 1_000;
        clock.start_dev_speed(0, 1, floor).unwrap();
        clock.end_dev_speed(1, "manual");
        assert_eq!(clock.dev_until_ns, None);
        clock.start_dev_speed(1, 1, floor).unwrap();
        clock.refresh_dev_speed(2, floor - 1, true);
        assert_eq!(clock.dev_until_ns, None);
        clock.refresh(TRICKLE_EXIT - 1);
        assert!(!clock.hint().admission_open);
        assert!(clock.start_dev_speed(3, 1, TRICKLE_EXIT - 1).is_err());
    }

    use super::*;

    const BANDS: [(Mode, u128, u128, u32); 8] = [
        (Mode::Normal, NORMAL_ENTER, NORMAL_EXIT, 1000),
        (Mode::Cruise, CRUISE_ENTER, CRUISE_EXIT, 750),
        (Mode::Economy, ECONOMY_ENTER, ECONOMY_EXIT, 500),
        (Mode::Steady, STEADY_ENTER, STEADY_EXIT, 300),
        (Mode::Conserve, CONSERVE_ENTER, CONSERVE_EXIT, 200),
        (Mode::Survival, SURVIVAL_ENTER, SURVIVAL_EXIT, 100),
        (Mode::Lifeline, LIFELINE_ENTER, LIFELINE_EXIT, 50),
        (Mode::Trickle, TRICKLE_ENTER, TRICKLE_EXIT, 10),
    ];

    #[test]
    fn every_entry_exit_and_one_cycle_below_boundary() {
        for (mode, entry, exit, milli) in BANDS {
            assert!(select(Mode::ReserveProtection, entry - 1).rank() < mode.rank());
            assert_eq!(select(Mode::ReserveProtection, entry), mode);
            assert_eq!(select(mode, exit), mode);
            assert!(select(mode, exit - 1).rank() < mode.rank());
            assert_eq!(mode.milli(), milli);
        }
        assert_eq!(
            select(Mode::ReserveProtection, TRICKLE_EXIT),
            Mode::ReserveProtection
        );
        assert_eq!(
            select(Mode::ReserveProtection, LIFELINE_ENTER),
            Mode::Lifeline
        );
        assert_eq!(select(Mode::Lifeline, LIFELINE_EXIT), Mode::Lifeline);
        assert_eq!(select(Mode::Lifeline, LIFELINE_EXIT - 1), Mode::Trickle);
    }

    #[test]
    fn fresh_trickle_entry_retains_exit_and_recovery_hysteresis() {
        assert_eq!(TRICKLE_ENTER, 1_250_000_000_000);
        assert_eq!(TRICKLE_EXIT, 1_000_000_000_000);
        let mut clock = Clock::default();
        clock.refresh(TRICKLE_ENTER - 1);
        assert!(!clock.hint().admission_open);
        clock.refresh(TRICKLE_ENTER);
        assert_eq!(clock.mode, Mode::Trickle);
        assert_eq!(clock.hint().nominal_milli, 10);
        for liquid in [1_421_000_000_000, TRICKLE_ENTER - 1, TRICKLE_EXIT] {
            clock.refresh(liquid);
            assert_eq!(clock.mode, Mode::Trickle);
            assert!(clock.hint().admission_open);
        }
        clock.refresh(TRICKLE_EXIT - 1);
        assert!(!clock.hint().admission_open);
        clock.refresh(TRICKLE_ENTER - 1);
        assert_eq!(clock.mode, Mode::ReserveProtection);
        clock.refresh(TRICKLE_ENTER);
        assert_eq!(clock.mode, Mode::Trickle);
        clock.refresh(NORMAL_ENTER);
        assert_eq!(clock.mode, Mode::Normal);
    }

    #[test]
    fn conservative_selection_and_descending_steady_do_not_oscillate() {
        assert_eq!(
            select(Mode::ReserveProtection, 10_000_000_000_000),
            Mode::Conserve
        );
        assert_eq!(select(Mode::ReserveProtection, STEADY_EXIT), Mode::Conserve);
        assert_eq!(select(Mode::Steady, STEADY_EXIT), Mode::Steady);
        assert_eq!(select(Mode::Steady, STEADY_EXIT - 1), Mode::Conserve);
        for (mode, entry, exit, _) in BANDS {
            let mut current = select(Mode::ReserveProtection, entry);
            for balance in [entry - 1, exit, entry - 1, exit] {
                current = select(current, balance);
                assert_eq!(current, mode);
            }
        }
    }

    #[test]
    fn sudden_changes_skip_intermediate_modes_in_both_directions() {
        assert_eq!(select(Mode::Normal, SURVIVAL_EXIT), Mode::Survival);
        assert_eq!(select(Mode::Normal, LIFELINE_EXIT), Mode::Lifeline);
        assert_eq!(
            select(Mode::Normal, TRICKLE_EXIT - 1),
            Mode::ReserveProtection
        );
        assert_eq!(select(Mode::ReserveProtection, CRUISE_ENTER), Mode::Cruise);
        assert_eq!(select(Mode::Lifeline, NORMAL_ENTER), Mode::Normal);
    }

    #[cfg(not(feature = "prelaunch-trickle"))]
    #[test]
    fn deadlines_bound_head_and_drop_delayed_catchup() {
        let mut c = Clock::default();
        c.refresh(NORMAL_ENTER);
        assert_eq!(c.wait(1_000_000_000, 2), 0);
        c.batch_started = 1_000_000_000;
        c.published(1_000_000_000, 2, true);
        assert_eq!(c.wait(2_000_000_000, 2), 1_000_000_000);
        assert_eq!(c.wait(100_000_000_000, 2), 0);
        c.batch_started = 100_000_000_000;
        c.published(100_000_000_000, 2, true);
        assert_eq!(c.due, 102_000_000_000);
        c.refresh(ECONOMY_ENTER);
        assert_eq!(c.hint().nominal_milli, 500);
        assert_eq!(c.period(2), 4_000_000_000);
        c.refresh(0);
        assert!(!c.hint().admission_open);
        c.refresh(NORMAL_ENTER);
        assert!(c.hint().admission_open);
    }

    #[cfg(not(feature = "prelaunch-trickle"))]
    #[test]
    fn target_is_dimension_free_and_performance_is_reported_separately() {
        let mut c = Clock::default();
        c.refresh(NORMAL_ENTER);
        assert_eq!(c.hint().nominal_milli, 1000);
        assert_eq!(c.hint().supported_milli, 1000);
        assert!(!c.hint().performance_limited);
        c.performance_milli = 400;
        assert_eq!(c.hint().nominal_milli, 1000);
        assert_eq!(c.hint().supported_milli, 400);
        assert!(c.hint().performance_limited);
        c.refresh(ECONOMY_ENTER);
        assert_eq!(c.hint().nominal_milli, 500);
        assert_eq!(c.hint().supported_milli, 400);
    }

    #[cfg(not(feature = "prelaunch-trickle"))]
    #[test]
    fn persistent_compute_overruns_lower_then_healthy_probes_restore_envelope() {
        let mut c = Clock::default();
        c.refresh(NORMAL_ENTER);
        for n in 1..=3 {
            c.batch_started = (n - 1) * 4_000_000_000 + 1;
            c.published(n * 4_000_000_000 + 1, 2, true);
        }
        assert_eq!(c.hint().nominal_milli, 1000);
        assert_eq!(c.hint().supported_milli, 400);
        assert!(c.hint().performance_limited);

        let mut now = 12_000_000_001;
        for _ in 0..RECOVERY_SAMPLE_COUNT {
            c.batch_started = now;
            now += 1_000_000_000;
            c.published(now, 2, true);
        }
        assert_eq!(c.hint().supported_milli, 500);
    }

    #[cfg(not(feature = "prelaunch-trickle"))]
    #[test]
    fn timer_delivery_cost_also_bounds_the_performance_envelope() {
        let mut c = Clock::default();
        c.refresh(NORMAL_ENTER);
        c.last_published = 1;
        for n in 1..=3 {
            let now = n * 3_000_000_000 + 1;
            c.batch_started = now;
            c.rest_since_publication = 100_000_000;
            c.published(now, 2, true);
        }
        assert_eq!(c.hint().nominal_milli, 1000);
        assert_eq!(c.hint().supported_milli, 551);
        assert!(c.hint().performance_limited);
    }
}
