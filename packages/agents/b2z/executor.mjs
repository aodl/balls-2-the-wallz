/** One durable restricted game-payment journal; no arbitrary transfers or controller route. */
import { DatabaseSync } from "node:sqlite";
import { acquireRunner } from "./runner-lock.mjs";
import { policyHash, programmeJournal, checkJournalFiles, requireGrant, isTerminal, rollingCap, checkOperatingPreflight, operatingInventory, start, expiry } from "./grant.mjs";
import { mkdirSync, chmodSync } from "node:fs";
import { dirname } from "node:path";
import {
  accountIdentifier,
  canonicalAccount,
} from "../../../apps/b2z-observer/identity.mjs";
import { quoteAction, typedAction, structureAction, interactionIssue } from "./actions.mjs";
import { requireCertified } from "./observer.mjs";
import { check, freeze, parse, stringify, playerAliases, money, integer } from "./common.mjs";
export { policyHash };
// Journal rows are ordered by insertion. An unsigned preparation never starts the interval.
export function nextSubmissionNs(campaign, rows, player) {
  const last = rows.findLast(r => r.player === player && r.submitted_ns);
  return last ? BigInt(last.submitted_ns) + BigInt(campaign.min_action_interval_seconds) * 1000000000n : 0n;
}
const PLAN_LIMIT = 16384;
const chargeable = (r) => !["ledger_rejected", "cancelled"].includes(r.status);
export class GameExecutor {
  constructor({
    campaign,
    approval = null,
    journal,
    observer,
    ledger,
    clock = () => BigInt(Date.now()) * 1000000n,
    localMock = false,
  }) {
    this.sustained = campaign.schema === "b2z-campaign/2";
    const count = campaign.players.length;
    check(
      (this.sustained || campaign.schema === "b2z-campaign/1") &&
        /^[a-z0-9-]{1,64}$/.test(campaign.id),
      "CAMPAIGN_SCHEMA",
    );
    check(this.sustained ? count >= 1 && count <= playerAliases.length : count === 4, "PLAYER_COUNT");
    if (this.sustained) {
      integer(campaign.revision, 1, 10000, "POLICY_REVISION");
      integer(campaign.duration_seconds, 1, 604800, "TRIAL_DURATION");
      integer(campaign.proposal_ttl_seconds, 1, 30, "PROPOSAL_TTL");
      integer(campaign.min_action_interval_seconds, 30, 604800, "ACTION_INTERVAL");
      integer(campaign.max_outstanding, 1, count, "OUTSTANDING_LIMIT");
      check(money(campaign.total_max_e8s) <= (campaign.network==="ic"?rollingCap:100000000n) &&
        money(campaign.per_action_max_e8s) <= 10000000n, "PROGRAMME_CEILING");
      check(campaign.players.some(p=>p.alias===campaign.bootstrap_player), "BOOTSTRAP_PLAYER");
    }
    check(
      campaign.allowed_actions.every((t) =>
        ["Fire", "New", "Move"].includes(t) || (this.sustained && structureAction(t)),
      ) && campaign.max_unresolved_per_player === 1,
      "CAMPAIGN_LIMITS",
    );
    for (const p of campaign.players) {
      check(
        (this.sustained ? playerAliases : playerAliases.slice(0, 4)).includes(p.alias),
        "PLAYER_ALIAS",
      );
      check(
        accountIdentifier(p.principal) ===
          canonicalAccount(p.account_identifier) && p.account_identifier === p.account_identifier.toLowerCase(),
        "PLAYER_ACCOUNT_BINDING",
      );
    }
    check(
      new Set(campaign.players.map((p) => p.alias)).size === count &&
        new Set(campaign.players.map((p) => p.account_identifier)).size === count,
      "DISTINCT_PLAYERS_REQUIRED",
    );
    check(
      !localMock || campaign.network === "mock-local",
      "MOCK_CANNOT_SIGN_MAINNET",
    );
    this.campaign = freeze(structuredClone(campaign));
    this.approval = approval ? freeze(structuredClone(approval)) : null;
    this.hash = policyHash(campaign);
    for (const p of campaign.players) {
      const limit = this.playerLimit(p.alias);
      if (this.sustained) check(limit <= 10000000n, "PLAYER_CEILING");
    }
    this.observer = observer;
    this.ledger = ledger;
    this.clock = clock;
    this.localMock = localMock;
    const live = this.sustained && campaign.network === "ic";
    if (this.sustained && !localMock)
      check(ledger.policy?.network === campaign.network, "LEDGER_NETWORK");
    if (live) {
      check(journal === programmeJournal, "FIXED_PROGRAMME_JOURNAL");
      checkJournalFiles(journal);
      this.releaseRunner = acquireRunner(dirname(journal));
    } else {
      check(journal !== programmeJournal, "RESERVED_PROGRAMME_JOURNAL");
      mkdirSync(dirname(journal), { recursive: true, mode: 0o700 });
    }
    try {
      this.db = new DatabaseSync(journal);
      if (live) requireGrant(this.db, campaign.distribution_account);
      else chmodSync(journal, 0o600);
      this.db.exec(
        "PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL; PRAGMA busy_timeout=5000; CREATE TABLE IF NOT EXISTS campaigns(id TEXT PRIMARY KEY, policy_hash TEXT NOT NULL, stopped INTEGER NOT NULL DEFAULT 0); CREATE TABLE IF NOT EXISTS plans(id TEXT PRIMARY KEY,campaign TEXT NOT NULL,player TEXT NOT NULL,status TEXT NOT NULL,plan TEXT NOT NULL,liability TEXT NOT NULL,block_index TEXT,receipt TEXT,submitted_ns TEXT,error TEXT); CREATE TABLE IF NOT EXISTS bootstrap(campaign TEXT PRIMARY KEY, evidence TEXT NOT NULL); CREATE TABLE IF NOT EXISTS events(seq INTEGER PRIMARY KEY,campaign TEXT NOT NULL,plan_id TEXT,at_ns TEXT NOT NULL,kind TEXT NOT NULL,data TEXT NOT NULL);",
      );
      this.tx(() => {
        this.db.exec(`CREATE TABLE IF NOT EXISTS programme(
          singleton INTEGER PRIMARY KEY CHECK(singleton=1), campaign TEXT NOT NULL,
          limits_hash TEXT NOT NULL, revision INTEGER NOT NULL, last_ns TEXT NOT NULL
        )`);
        if (this.sustained) this.db.exec(`CREATE TABLE IF NOT EXISTS allocations(
          player TEXT PRIMARY KEY, id TEXT NOT NULL UNIQUE, plan TEXT NOT NULL,
          block_index TEXT UNIQUE, evidence TEXT
        )`);
        const row = this.db.prepare("SELECT * FROM campaigns WHERE id=?").get(campaign.id);
        const root = this.db.prepare("SELECT * FROM programme").get();
        if (this.sustained) this.bindProgramme(root, row);
        else {
          check(!root, "PROGRAMME_JOURNAL_RESERVED");
          if (row) check(row.policy_hash === this.hash, "IMMUTABLE_CAMPAIGN_LIMITS");
        }
        if (!row) this.db.prepare("INSERT INTO campaigns(id,policy_hash) VALUES(?,?)").run(campaign.id, this.hash);
        // An interrupted dispatch remains fully reserved against the original player.
        this.db.prepare(
          "UPDATE plans SET status='ambiguous',error='process restart during submission' WHERE campaign=? AND status='submitting'",
        ).run(campaign.id);
      });
    } catch (error) {
      this.close();
      throw error;
    }
  }
  bindProgramme(root, row) {
    const { identity, revision, ...fixed } = this.campaign;
    const a = this.approval;
    check(a && a.campaign === fixed.id && a.limits_hash === this.hash &&
      typeof a.started_ns === "bigint" && typeof a.expires_ns === "bigint" &&
      a.started_ns < a.expires_ns && a.expires_ns - a.started_ns <= BigInt(fixed.duration_seconds)*1000000000n &&
      a.aftermath === "leave_running", "PROGRAMME_APPROVAL");
    const limits = policyHash({fixed, started_ns:a.started_ns, expires_ns:a.expires_ns});
    if (!this.localMock && fixed.network === "ic") {
      const grant=requireGrant(this.db,fixed.distribution_account);
      check(a.started_ns >= start && (grant.rolling ||
        (a.expires_ns <= expiry && money(fixed.total_max_e8s)<=100000000n)), "PROGRAMME_WINDOW");
    }
    if (!root) {
      check(revision === 1 && !this.db.prepare("SELECT 1 FROM campaigns LIMIT 1").get(), "INITIAL_PROGRAMME_REQUIRED");
      this.db.prepare("INSERT INTO programme VALUES(1,?,?,?,?)").run(fixed.id, limits, revision, String(this.clock()));
    } else {
      check(row && root.campaign === fixed.id && root.limits_hash === limits, "IMMUTABLE_PROGRAMME");
      if (row.policy_hash === this.hash) {
        check(root.revision === revision, "POLICY_REVISION");
        return;
      }
      check(revision === root.revision+1 && this.isApproved() && !row.stopped, "POLICY_REVISION");
      check(this.clock() >= BigInt(root.last_ns), "CLOCK_ROLLBACK");
      this.db.prepare("UPDATE programme SET revision=?,last_ns=?").run(revision,String(this.clock()));
      this.db.prepare("UPDATE campaigns SET policy_hash=? WHERE id=?").run(this.hash, fixed.id);
      this.db.prepare("UPDATE plans SET status='cancelled',error='unsubmitted policy superseded' WHERE campaign=? AND status='prepared'").run(fixed.id);
    }
    this.event(null, "policy_bound", {revision, identity, limits, policy_hash:this.hash, approval:a});
  }
  // Called inside the reservation and dispatch transactions. Settlement remains
  // possible after expiry, but an older worker cannot reserve or send again.
  guardProgramme(now) {
    if (!this.sustained) return;
    const root = this.db.prepare("SELECT * FROM programme").get();
    check(root.revision === this.campaign.revision, "POLICY_SUPERSEDED");
    check(now >= BigInt(root.last_ns), "CLOCK_ROLLBACK");
    check(this.isApproved() && !this.stopped(), "PROGRAMME_EXPIRED_OR_STOPPED");
    this.db.prepare("UPDATE programme SET last_ns=?").run(String(now));
  }
  // A restarted worker may recover receipts and expire unsigned proposals
  // while the operator reconciles a conversion. It cannot resume spending.
  #guardSpending(now) {
    this.guardProgramme(now);
    if (!this.sustained || (this.campaign.network!=="ic" &&
        !this.db.prepare("SELECT 1 FROM sqlite_master WHERE name='conversions'").get())) return;
    const wallet=this.campaign.distribution_account;
    const grant=requireGrant(this.db,wallet);
    if(grant.rolling){
      check(now>=BigInt(grant.last_ns),"OPERATOR_CLOCK_ROLLBACK");
      this.db.prepare("UPDATE operator_grant SET last_ns=?").run(String(now));
    }
    const inventory=operatingInventory(this.db,grant,now);
    check(!inventory.pending,"CONVERSION_UNRESOLVED");
    if (grant.rolling) check(inventory.remaining >= 0n, "ROLLING_CEILING");
    return inventory;
  }
  // Trusted broker only. An earmark is immutable even if dispatch is interrupted.
  // Existing player funds and distribution principal are never added to the cap.
  reserveAllocation(player, existing, amount, fee, funds) {
    check(this.sustained, "PROGRAMME_REQUIRED");
    const p = this.campaign.players.find(p=>p.alias===player);
    check(p && typeof existing==="bigint" && typeof amount==="bigint" && typeof fee==="bigint", "ALLOCATION_FIELDS");
    const opening=money(existing), limit=this.playerLimit(player);
    const earmark=opening>limit?limit:opening;
    const full = earmark + money(amount) + money(fee);
    check(full <= this.playerLimit(player) && fee <= money(this.campaign.max_fee_e8s) &&
      (amount > 0n || fee === 0n), "ALLOCATION_LIMIT");
    return this.tx(()=>{
      const now=this.clock();
      const inventory=this.#guardSpending(now);
      let solvency;
      if (inventory && (amount>0n || inventory.allocated!==undefined)) {
        const {remaining}=inventory;
        check(funds?.operatingReserve!==undefined,"OPERATING_PREFLIGHT_REQUIRED");
        const {operatingReserve,observedNs,preflightSha256,walletBalance,walletHead}=funds;
        checkOperatingPreflight(now,observedNs,preflightSha256);
        check(typeof operatingReserve==="bigint" && operatingReserve>=0n && operatingReserve<=remaining,
          "OPERATING_CEILING");
        solvency={operatingReserve,observedNs,preflightSha256,walletBalance:money(walletBalance),walletHead:money(walletHead)};
      }
      if(inventory?.allocated!==undefined)
        check(full+(solvency?.operatingReserve??0n)<=inventory.remaining,"ROLLING_CEILING");
      const current=this.allocations();
      check(!current.has(player), "ALLOCATION_ALREADY_RESERVED");
      check([...current.values()].every(row=>row.settled), "DISTRIBUTION_UNRESOLVED");
      const committed=[...current.values()].reduce((sum,row)=>sum+row.full,0n);
      check(committed+full <= money(this.campaign.total_max_e8s), "CAMPAIGN_BUDGET");
      if(solvency){
        // A pure earmark never draws distribution cash, but still uses rolling headroom.
        const distribution=amount>0n?money(this.campaign.total_max_e8s)-committed-earmark:0n;
        check(solvency.walletBalance>=distribution+solvency.operatingReserve,"DISTRIBUTION_SOLVENCY");
      }
      const plan={campaign:this.campaign.id,ledger:this.campaign.ledger,player,...(solvency?{solvency}:{}),
        from:this.campaign.distribution_account,to:p.account_identifier,existing,earmark,amount,fee,created_at_time_ns:now};
      check(canonicalAccount(plan.from)===plan.from && plan.from!==plan.to, "DISTRIBUTION_SOURCE");
      const id=policyHash(plan);
      this.db.prepare("INSERT INTO allocations(player,id,plan) VALUES(?,?,?)").run(player,id,stringify(plan,0));
      this.event(null,"allocation_reserved",{id,plan});
      return freeze({id,plan});
    });
  }
  allocations() {
    check(this.sustained, "PROGRAMME_REQUIRED");
    const allocations=new Map();
    for (const row of this.db.prepare("SELECT * FROM allocations").all()) {
      const plan=parse(row.plan);
      check(row.id===policyHash(plan) && row.player===plan.player && plan.campaign===this.campaign.id,
        "ALLOCATION_INTEGRITY");
      allocations.set(row.player,{id:row.id,plan,settled:plan.amount===0n||row.block_index!==null,
        full:(plan.earmark??plan.existing)+plan.amount+plan.fee,
        protected:plan.existing-(plan.earmark??plan.existing),block_index:row.block_index});
    }
    return allocations;
  }
  // The host passes the official Index row after reconciling the original transfer.
  confirmAllocation(id, row) {
    this.tx(()=>{
      const allocation=[...this.allocations().values()].find(a=>a.id===id);
      check(allocation && !allocation.settled, "NO_PENDING_ALLOCATION");
      const {plan}=allocation, tx=row.transaction, transfer=tx.operation.Transfer;
      check(typeof row.id==="bigint" && row.id>=0n && transfer?.from===plan.from && transfer.to===plan.to &&
        transfer.amount.e8s===plan.amount && transfer.fee.e8s===plan.fee && !transfer.spender.length &&
        tx.memo===BigInt("0x"+id.slice(0,16)) && !tx.icrc1_memo.length &&
        tx.created_at_time[0]?.timestamp_nanos===plan.created_at_time_ns, "ALLOCATION_EVIDENCE");
      this.db.prepare("UPDATE allocations SET block_index=?,evidence=? WHERE id=?")
        .run(String(row.id),stringify(row,0),id);
      this.event(null,"allocation_settled",{id,position:row.id});
    });
  }
  tx(fn) {
    this.db.exec("BEGIN IMMEDIATE");
    try {
      const r = fn();
      this.db.exec("COMMIT");
      return r;
    } catch (e) {
      this.db.exec("ROLLBACK");
      throw e;
    }
  }
  event(id, kind, data = {}) {
    this.db
      .prepare(
        "INSERT INTO events(campaign,plan_id,at_ns,kind,data) VALUES(?,?,?,?,?)",
      )
      .run(
        this.campaign.id,
        id,
        String(this.clock()),
        kind,
        stringify(data, 0),
      );
  }
  rows() {
    const rows = this.db
      .prepare("SELECT * FROM plans WHERE campaign=? ORDER BY rowid")
      .all(this.campaign.id);
    check(rows.length <= PLAN_LIMIT, "JOURNAL_PLAN_BOUND");
    for (const r of rows) {
      const p = parse(r.plan);
      check(
        policyHash(p) === r.id &&
          String(p.full_cost_e8s) === r.liability &&
          p.campaign === this.campaign.id,
        "JOURNAL_INTEGRITY",
      );
    }
    return rows;
  }
  row(id) {
    const r = this.db
      .prepare("SELECT * FROM plans WHERE id=? AND campaign=?")
      .get(id, this.campaign.id);
    check(r, "UNKNOWN_PLAN");
    const plan = parse(r.plan);
    check(policyHash(plan) === id, "PLAN_JOURNAL_TAMPERED");
    return { ...r, immutable: plan };
  }
  isApproved() {
    const a = this.approval,
      n = this.clock();
    return !!(
      a &&
      typeof a.started_ns === "bigint" &&
      typeof a.expires_ns === "bigint" &&
      a.campaign === this.campaign.id &&
      a.limits_hash === this.hash &&
      a.started_ns <= n &&
      n < a.expires_ns &&
      a.expires_ns - a.started_ns <=
        BigInt(this.campaign.duration_seconds) * 1000000000n &&
      ["leave_running", "gameplay_pause_authorized"].includes(a.aftermath)
    );
  }
  stopped() {
    return !!this.db
      .prepare("SELECT stopped FROM campaigns WHERE id=?")
      .get(this.campaign.id).stopped;
  }
  bootstrapConfirmed() {
    return !!this.db.prepare("SELECT 1 FROM bootstrap WHERE campaign=?").get(this.campaign.id);
  }
  checkSnapshot(s, { freshMs = 30000 } = {}) {
    if (this.localMock)
      check(
        s.trust === "local-synthetic" && this.campaign.network === "mock-local",
        "MOCK_ONLY",
      );
    else requireCertified(s, { nowNs: this.clock(), freshMs });
    check(
      s.reference.network === this.campaign.network &&
        s.reference.canister === this.campaign.backend &&
        s.source.ledger === this.campaign.ledger &&
        (!this.sustained || s.source.index === this.campaign.index) &&
        s.source.recipient === this.campaign.recipient,
      "VERIFIED_DEPLOYMENT_BINDING",
    );
    for (const k of ["rules_hash", "config_hash", "schema_hash", "epoch"])
      check(
        s.reference[k] === this.campaign.identity[k],
        "CAMPAIGN_RULES_CHANGED",
      );
  }
  checkAdmission(s) {
    if (!this.localMock) check(s.operational, "OPERATIONAL_HEALTH_REQUIRED");
    if (this.sustained && s.operational) {
      const age = this.clock()-BigInt(s.operational_observed_at_ms)*1000000n;
      check(age >= 0n && age < 15000000000n, "STALE_OPERATIONAL_SAMPLE");
      const {source,run}=s.operational;
      check(source.binding_checked && !run.world_transition && run.last_error.length===0 &&
        source.pending_records===0 && source.admitted_to_exclusive===s.reference.source_cursor,
        "AUTHORITY_NOT_SETTLED");
    }
    if (s.operational)
      check(
        s.operational.run.running &&
          s.operational.run.pace?.admission_open &&
          !s.operational.source.last_error.length,
        "GAME_ADMISSION_CLOSED",
      );
  }
  playerLimit(alias) {
    const raw =
      this.campaign.per_player_max_e8s_by_alias?.[alias] ??
      this.campaign.per_player_max_e8s;
    check(
      typeof raw === "string" && /^[0-9]+$/.test(raw),
      "PLAYER_BUDGET_CONFIG",
    );
    return BigInt(raw);
  }
  totals(rows = this.rows()) {
    let total = 0n;
    const by = {};
    for (const r of rows)
      if (chargeable(r)) {
        const n = BigInt(r.liability);
        total += n;
        by[r.player] = (by[r.player] ?? 0n) + n;
      }
    if (!this.sustained) return { total_e8s: total, players: by };
    let distribution=0n, fees=0n, committed=0n;
    for(const [player,{plan,full}] of this.allocations()) {
      distribution+=plan.amount+plan.fee;
      fees+=plan.fee;
      committed+=full;
      by[player]=(by[player]??0n)+plan.fee;
    }
    return { total_e8s:total+fees, players:by, distribution_e8s:distribution,
      distribution_fees_e8s:fees, earmarked_e8s:committed };
  }
  checkPopulation(world, account, action) {
    const type = Object.keys(action)[0],
      quantity = action[type].quantity ?? 1;
    const player = world.playability.players.find(
      (p) => p.account === account,
    )?.id;
    check(quantity <= this.campaign.max_quantity, "QUANTITY_LIMIT");
    check(
      world.cannons.filter((c) => c.account === account).length +
        (type === "New" ? 1 : 0) <=
        this.campaign.max_cannons_per_player,
      "PLAYER_CANNON_LIMIT",
    );
    check(
      world.balls.filter((b) => b.owner === player).length +
        (type === "New" || type === "Fire" ? quantity : 0) <=
        this.campaign.max_balls_per_player,
      "PLAYER_BALL_LIMIT",
    );
  }
  expireUnsubmitted() {
    return this.tx(() => {
      const now=this.clock();
      this.guardProgramme(now);
      return this.#cancelUnsubmitted(now);
    });
  }
  #cancelUnsubmitted(now) {
    const stopped=this.sustained && this.stopped();
    const cancelled=[];
    for (const row of this.rows()) {
      if (row.status!=="prepared" || (!stopped && parse(row.plan).expires_ns>now)) continue;
      const updated=this.db.prepare(
        "UPDATE plans SET status='cancelled',error=? WHERE id=? AND status='prepared' AND submitted_ns IS NULL AND block_index IS NULL AND receipt IS NULL"
      ).run(stopped ? "programme stopped before dispatch" : "unsubmitted proposal expired",row.id);
      check(updated.changes===1,"UNSUBMITTED_PROPOSAL_REQUIRED");
      this.event(row.id,stopped ? "proposal_stopped_before_dispatch" : "proposal_expired_before_dispatch",{});
      cancelled.push(row.id);
    }
    return cancelled;
  }
  async prepare_action(player, action, {expectedRoot}={}) {
    action = typedAction(action);
    const type = Object.keys(action)[0];
    check(this.campaign.allowed_actions.includes(type), "ACTION_NOT_ALLOWED");
    check(!this.stopped(), "EMERGENCY_STOP");
    const payer = this.campaign.players.find((p) => p.alias === player);
    check(
      payer &&
        (!this.campaign.approved_player_aliases ||
          this.campaign.approved_player_aliases.includes(player)),
      "PLAYER_NOT_APPROVED",
    );
    await this.observer.refresh();
    if (this.observer.operational) await this.observer.operational();
    const s = this.observer.current;
    this.checkSnapshot(s);
    this.checkAdmission(s);
    if (expectedRoot!==undefined) check(s.reference.root===expectedRoot,"DECISION_HEAD_CHANGED");
    const q = quoteAction(s, payer.account_identifier, action),
      fee = await this.ledger.fee();
    check(
      typeof fee === "bigint" &&
        fee >= 0n &&
        fee <= BigInt(this.campaign.max_fee_e8s),
      "FEE_LIMIT",
    );
    const amount = q.amount_e8s,
      full = amount + fee,
      n = this.clock();
    check(full <= BigInt(this.campaign.per_action_max_e8s), "ACTION_BUDGET");
    this.checkPopulation(s.world, payer.account_identifier, action);
    const plan = freeze({
      schema: "b2z-action-plan/1",
      campaign: this.campaign.id,
      policy_hash: this.hash,
      player,
      principal: payer.principal,
      account: payer.account_identifier,
      action,
      network: this.campaign.network,
      backend: this.campaign.backend,
      identity: s.reference,
      ledger: s.source.ledger,
      destination: s.source.recipient,
      amount_e8s: amount,
      fee_e8s: fee,
      full_cost_e8s: full,
      ...(q.memo_format ? {memo_format:q.memo_format} : {}),
      memo_hex: q.memo_hex,
      text_memo: q.text_memo,
      maximum_fill: q.maximum_fill,
      requested_quantity: q.requested_quantity,
      created_at_time_ns: n,
      expires_ns: n + BigInt(this.campaign.proposal_ttl_seconds) * 1000000000n,
      non_reservation: true,
      retained_payment_policy: true,
    });
    const id = policyHash(plan);
    this.tx(() => {
      const inventory = this.#guardSpending(n);
      if (expectedRoot!==undefined) check(this.observer.current.reference.root===expectedRoot,"DECISION_HEAD_CHANGED");
      this.#cancelUnsubmitted(n);
      const active = this.rows();
      // Never insert the first row that restart would refuse to reconcile.
      check(active.length < PLAN_LIMIT, "JOURNAL_PLAN_BOUND");
      check(
        !active.some((r) => r.player === player && !isTerminal(r.status)),
        "PLAYER_UNRESOLVED_ACTION",
      );
      check(
        active.filter((r) => !isTerminal(r.status)).length <
          this.campaign.max_outstanding,
        "OUTSTANDING_LIMIT",
      );
      const totals = this.totals(active);
      if (this.sustained) {
        const allocation=this.allocations().get(player);
        check(allocation?.settled, "UNFUNDED_PLAYER");
        check(totals.players[player]+full <= allocation.full, "PLAYER_ALLOCATION");
      }
      check(
        totals.total_e8s + full <= BigInt(this.campaign.total_max_e8s),
        "CAMPAIGN_BUDGET",
      );
      check(
        (totals.players[player] ?? 0n) + full <= this.playerLimit(player),
        "PLAYER_BUDGET",
      );
      check(n >= nextSubmissionNs(this.campaign, active, player), "ACTION_RATE_LIMIT");
      this.db
        .prepare(
          "INSERT INTO plans(id,campaign,player,status,plan,liability) VALUES(?,?,?,?,?,?)",
        )
        .run(
          id,
          this.campaign.id,
          player,
          "prepared",
          stringify(plan, 0),
          String(full),
        );
      // A prepared handoff can bring an aged allocation back into the rolling inventory.
      if (inventory?.allocated !== undefined) this.#guardSpending(n);
      this.event(id, "prepared", { state: s.reference, full_cost_e8s: full });
    });
    return {
      plan_id: id,
      plan,
      approval_required: !this.isApproved(),
      remaining_budget_e8s:
        BigInt(this.campaign.total_max_e8s) - this.totals().total_e8s,
    };
  }
  // The trusted broker derives caller from its player-scoped channel, never request JSON.
  async submit_player_proposal(caller, planId, campaignId) {
    check(this.row(planId).player === caller, "PLAYER_SCOPE");
    return this.submit_action(planId, campaignId);
  }
  async submit_action(planId, campaignId, {dispatchAllowed=()=>true}={}) {
    check(campaignId === this.campaign.id, "CAMPAIGN_ID");
    check(this.isApproved(), "CAMPAIGN_NOT_APPROVED");
    check(!this.stopped(), "EMERGENCY_STOP");
    const row = this.row(planId),
      plan = row.immutable;
    check(plan.policy_hash === this.hash, "PLAN_POLICY_MISMATCH");
    check(row.status === "prepared", "NO_FRESH_TRANSFER_FOR_EXISTING_PLAN");
    check(this.clock() < plan.expires_ns, "PROPOSAL_EXPIRED");
    if (this.sustained && !this.bootstrapConfirmed()) {
      check(plan.action.New && plan.player===this.campaign.bootstrap_player &&
        !this.rows().some(r=>r.submitted_ns && chargeable(r)), "FIRST_JOIN_WITNESS_REQUIRED");
    }
    check(
      plan.player === this.campaign.bootstrap_player ||
        this.db
          .prepare("SELECT evidence FROM bootstrap WHERE campaign=?")
          .get(this.campaign.id),
      "FIRST_PLAYER_CHAIN_AND_PRESENTATION_REQUIRED",
    );
    await this.observer.refresh();
    // A forecast or bootstrap witness can consume most of the passive status TTL.
    if (this.observer.operational) await this.observer.operational({fresh:this.sustained});
    this.checkSnapshot(this.observer.current);
    this.checkAdmission(this.observer.current);
    const current = this.observer.current;
    if (this.sustained) check(plan.identity.root===current.reference.root, "HEAD_CHANGED_REPREPARE");
    this.checkPopulation(current.world, plan.account, plan.action);
    this.checkInteraction(current, plan);
    const quote=quoteAction(current, plan.account, plan.action);
    check(
      quote.amount_e8s === plan.amount_e8s &&
        quote.memo_format === plan.memo_format && quote.memo_hex === plan.memo_hex && quote.text_memo === plan.text_memo,
      "QUOTE_CHANGED_REPREPARE_UNSUBMITTED_ONLY",
    );
    check(
      (await this.ledger.fee()) === plan.fee_e8s,
      "FEE_CHANGED_REPREPARE_UNSUBMITTED_ONLY",
    );
    if (this.sustained) {
      const balance = await this.ledger.balance(plan.account);
      check(!this.stopped(), "EMERGENCY_STOP");
      check(typeof balance==="bigint" && balance>=plan.full_cost_e8s, "INSUFFICIENT_PLAYER_FUNDS");
      const allocation=this.allocations().get(plan.player);
      const debits=this.totals().players[plan.player]-plan.full_cost_e8s;
      check(allocation?.settled && balance===allocation.protected+allocation.full-debits &&
        balance-plan.full_cost_e8s>=allocation.protected, "PLAYER_BALANCE_RECONCILIATION");
      this.checkSnapshot(current);
      this.checkAdmission(current);
    }
    this.tx(() => {
      check(
        !this.stopped() && this.isApproved(),
        "CAMPAIGN_STOPPED_OR_EXPIRED",
      );
      this.#guardSpending(this.clock());
      check(this.clock() < plan.expires_ns, "PROPOSAL_EXPIRED");
      check(this.row(planId).status === "prepared", "ALREADY_SUBMITTED");
      check(dispatchAllowed(), "PILOT_HELD_OR_STOPPING");
      this.db
        .prepare(
          "UPDATE plans SET status='submitting',submitted_ns=? WHERE id=?",
        )
        .run(String(this.clock()), planId);
      this.event(planId, "submitting", {
        created_at_time_ns: plan.created_at_time_ns,
      });
    });
    // Permit at most one handoff. Only our own pre-signing denial
    // exception can prove cancellation. A signer error with the same text
    // or a lost reply after permission remains ambiguous.
    let checked = false, denied, result;
    const canDispatch = () => {
      check(!checked, "DISPATCH_ALREADY_CHECKED");
      checked = true;
      if (!this.sustained) return this.isApproved() && !this.stopped() &&
        this.clock() < plan.expires_ns && dispatchAllowed();
      this.tx(() => {
        try {
          this.#guardSpending(this.clock());
          this.checkSnapshot(this.observer.current);
          this.checkAdmission(this.observer.current);
          check(this.observer.current.reference.root === plan.identity.root, "HEAD_CHANGED_REPREPARE");
        } catch (error) {
          if (["STALE_SNAPSHOT","STALE_OPERATIONAL_SAMPLE","AUTHORITY_NOT_SETTLED",
              "GAME_ADMISSION_CLOSED","HEAD_CHANGED_REPREPARE",
              "PROGRAMME_EXPIRED_OR_STOPPED","CONVERSION_UNRESOLVED","ROLLING_CEILING"].includes(error.message)) denied = error;
          throw error;
        }
        check(this.row(planId).status === "submitting", "DISPATCH_STATE_CHANGED");
      });
      // A false return is reported by the signer as a Ledger rejection.
      // Keep local refusals distinct without trusting any signer-provided text.
      if (!this.isApproved() || this.stopped()) denied = new Error("PROGRAMME_EXPIRED_OR_STOPPED");
      else if (this.clock() >= plan.expires_ns) denied = new Error("PROPOSAL_EXPIRED");
      else if (!dispatchAllowed()) denied = new Error("PILOT_HELD_OR_STOPPING");
      if (denied) throw denied;
      return true;
    };
    try {
      result = await this.ledger.submit(plan, {canDispatch});
    } catch (error) {
      if (denied && error === denied) {
        this.tx(() => {
          const change = this.db.prepare(
            "UPDATE plans SET status='cancelled',error=? WHERE id=? AND status='submitting' AND block_index IS NULL"
          ).run(denied.message, planId);
          check(change.changes === 1, "DISPATCH_STATE_CHANGED");
          this.event(planId, "dispatch_denied", {
            reason: denied.message,
            certificate_ns: this.observer.current.observed_ns,
            operational_ms: this.observer.current.operational_observed_at_ms,
          });
        });
        return this.action_status(planId);
      }
      result = {
        status: "ambiguous",
        reason: "Submission threw; original transaction identity retained",
      };
    }
    this.tx(() => {
      if (result.status === "accepted") {
        this.db
          .prepare(
            "UPDATE plans SET status='ledger_accepted',block_index=? WHERE id=?",
          )
          .run(String(result.block_index), planId);
        this.event(planId, "ledger_accepted", result);
      } else if (result.status === "rejected") {
        this.db
          .prepare(
            "UPDATE plans SET status='ledger_rejected',error=? WHERE id=?",
          )
          .run(stringify(result.error, 0), planId);
        this.event(planId, "ledger_rejected", result);
      } else {
        this.db
          .prepare("UPDATE plans SET status='ambiguous',error=? WHERE id=?")
          .run(result.reason ?? "ambiguous", planId);
        this.event(planId, "ambiguous", result);
      }
    });
    return this.action_status(planId);
  }
  async reconcile(planId) {
    let row = this.row(planId);
    if (["submitting", "ambiguous"].includes(row.status)) {
      const result = await this.ledger.find(row.immutable);
      if (result.status === "found") {
        this.tx(() => {
          this.db
            .prepare(
              "UPDATE plans SET status='ledger_accepted',block_index=? WHERE id=?",
            )
            .run(String(result.block_index), planId);
          this.event(planId, "ledger_reconciled", result);
        });
        row = this.row(planId);
      } else return this.action_status(planId);
    }
    if (
      ["ledger_accepted", "awaiting_game", "outcome_unavailable"].includes(
        row.status,
      )
    ) {
      await this.observer.refresh();
      this.checkSnapshot(this.observer.current, { freshMs: 300000 });
      const block = BigInt(row.block_index),
        receipt = this.observer.receipts.find(
          (r) =>
            r.receipt.position === block &&
            r.receipt.account === row.immutable.account,
        );
      if (receipt) {
        // Even an unambiguous Ledger reply needs a matching official Index row.
        let history;
        if (this.sustained) {
          history = await this.ledger.find(row.immutable);
          if (history.status !== "found") return this.action_status(planId);
          check(history.record?.id === block && history.block_index === block, "INDEX_TRANSFER_MISMATCH");
        }
        const rr = receipt.receipt,
          status =
            rr.reason === "DUPLICATE"
              ? "duplicate"
              : rr.status === "rejected"
                ? "game_rejected"
                : rr.status === "partially_applied"
                  ? "partially_applied"
                  : rr.status === "applied" || rr.reason === "ACCEPTED"
                    ? "applied"
                    : null;
        check(status, "UNKNOWN_RECEIPT_STATUS");
        if (this.sustained) {
          const plan=row.immutable,t=rr.transfer;
          check(block < this.observer.current.reference.source_cursor &&
            rr.amount===plan.amount_e8s && t?.to===plan.destination && t.spender===null &&
            t.fee===plan.fee_e8s && t.created_at_ns===plan.created_at_time_ns &&
            (plan.memo_format==="icrc1-text" ? t.memo===plan.memo_hex && t.legacy_memo===0n :
              t.memo===null && t.legacy_memo===BigInt("0x"+plan.memo_hex)),
            "RECEIPT_TRANSFER_MISMATCH");
        }
        this.tx(() => {
          this.db
            .prepare("UPDATE plans SET status=?,receipt=? WHERE id=?")
            .run(status, stringify(receipt, 0), planId);
          this.event(planId, status, { receipt, index:history?.record });
        });
      } else {
        const status =
          this.observer.current.reference.source_cursor > block
            ? "outcome_unavailable"
            : "awaiting_game";
        this.db
          .prepare("UPDATE plans SET status=? WHERE id=?")
          .run(status, planId);
      }
    }
    return this.action_status(planId);
  }
  action_status(id) {
    const r = this.row(id);
    return {
      plan_id: id,
      campaign: r.campaign,
      player: r.player,
      status: r.status,
      block_index: r.block_index === null ? null : BigInt(r.block_index),
      reserved_or_spent_e8s: chargeable(r) ? BigInt(r.liability) : 0n,
      receipt: r.receipt ? parse(r.receipt) : null,
      error: r.error,
      transaction_identity: r.immutable,
      notice:
        "Missing game receipt is not proof of Ledger failure. Ambiguous/unavailable outcomes keep the liability and block this player. Rejected gameplay payments and fees remain spent.",
    };
  }
  checkInteraction(s, plan) {
    const accounts = this.campaign.players.map((p) => p.account_identifier);
    if (this.campaign.network === "pocketic-local")
      accounts.push(...(this.campaign.controlled_fixture_accounts ?? []));
    const issue = interactionIssue(s.world, accounts, plan.action);
    check(!issue, issue);
  }

  // Trusted host-only completion hook; deliberately absent from the player JSON interface.
  confirm_bootstrap_presentation(id, evidence) {
    const r = this.row(id);
    check(
      r.player === this.campaign.bootstrap_player &&
        r.immutable.action.New &&
        ["applied", "partially_applied"].includes(r.status),
      "BOOTSTRAP_PAYMENT_NOT_APPLIED",
    );
    const s = this.observer.current;
    this.checkSnapshot(s);
    const receipt = parse(r.receipt),
      cannon = receipt.receipt.cannon;
    check(
      String(evidence.head) === String(s.reference.head) &&
        evidence.root === s.reference.root &&
        evidence.navigations_after_initial === 0 &&
        evidence.rendered_logical_time >=
          Number(receipt.reference.logical_time) &&
        evidence.visible_cannon_ids.includes(cannon) &&
        s.world.cannons.some(
          (c) => c.id === cannon && c.account === r.immutable.account,
        ),
      "BOOTSTRAP_PRESENTATION_NOT_VERIFIED",
    );
    this.db
      .prepare(
        "INSERT OR REPLACE INTO bootstrap(campaign,evidence) VALUES(?,?)",
      )
      .run(this.campaign.id, stringify(evidence, 0));
    this.event(
      id,
      "bootstrap_receipt_world_and_presentation_complete",
      evidence,
    );
    return { bootstrap_complete: true };
  }
  emergency_stop() {
    this.db
      .prepare("UPDATE campaigns SET stopped=1 WHERE id=?")
      .run(this.campaign.id);
    this.event(null, "emergency_stop");
    // Persist the stop first. A journal inconsistency during closeout must
    // never roll back the signing fence or release an uncertain transfer.
    if (this.sustained) this.tx(() => this.#cancelUnsubmitted(this.clock()));
    return { stopped: true, liabilities: this.totals() };
  }
  close() {
    this.db?.close();
    this.releaseRunner?.();
    this.releaseRunner = null;
  }
}

/** Trusted launcher supplies the caller binding, never a field chosen by an LLM.
 * This capability deliberately has no submit, reconciliation, stop or raw executor reference.
 */
export function playerProposalInterface(executor, player) {
  check(
    executor.campaign.players.some((p) => p.alias === player),
    "PLAYER_NOT_APPROVED",
  );
  return Object.freeze({
    async prepare_action(request) {
      check(
        request &&
          Object.keys(request).every((k) => ["action", "player"].includes(k)),
        "REQUEST_FIELDS",
      );
      check(
        request.player === undefined || request.player === player,
        "PLAYER_SCOPE",
      );
      return executor.prepare_action(player, request.action);
    },
    action_status(planId) {
      const row = executor.row(planId);
      check(row.player === player, "PLAYER_SCOPE");
      return executor.action_status(planId);
    },
  });
}
