// transfer-deadlock: thứ Sáu 04/12, cờ group-settle-up lên 100% lúc 12:30 UTC (19:30 giờ VN). SettlementWorker chạy song
// song mọi khoản nợ trong nhóm, nên A→B và B→A tới cùng lúc. TransferService khóa nguồn rồi mới tới đích
// (select ... for update theo thứ tự tham số) → hai transaction khóa cùng hai dòng accounts theo thứ tự ngược nhau →
// Postgres phát hiện deadlock sau deadlock_timeout = 1s, hủy một bên (40P01) → 500. Retry 3 lần của worker che lỗi
// trước 12:40, rồi làm hàng chờ khóa dài thêm. Tắt cờ lúc 13:18 thì hết. DB, pool, GC đều bình thường.
// Dòng code trong stack khớp code/…: TransferController.java:26, TransferService.java:48 (tx.execute) và :52
// (findByIdForUpdate của tài khoản thứ hai), AccountRepository.java:18.
export default function ({ lib }) {
  const r = lib.rng(2418);
  const tl = lib.timeline({ start: "2026-12-04T11:40:00Z", stepSec: 30, points: 240 });
  const flagOn = tl.index("2026-12-04T12:30:00Z");
  const from = tl.index("2026-12-04T12:40:00Z");
  const to = tl.index("2026-12-04T13:18:00Z");
  const k = (i) => lib.window(i, from, to, 3, 2);
  // Settle-up: 0 trước khi bật cờ, nhỏ giọt 12:30–12:40, cao điểm bữa tối, về 0 khi tắt cờ.
  const settle = (i) => (i < flagOn || i > to + 1 ? 0 : lib.lerp(4 + (i - flagOn) * 0.9, 48, k(i)) * r.jitter(0.06));
  const p2p = (i) => (150 + 35 * Math.min(1, i / 100) + 5 * Math.sin(i / 7)) * r.jitter(0.04);
  const settleOn = (i) => i >= flagOn && i <= to + 1;
  const deadlocksPerMin = (i) => (!settleOn(i) ? (r.chance(0.03) ? 1 : 0) : lib.lerp(r.int(0, 3), 540 * r.jitter(0.08), k(i)));

  const metrics = {
    start: tl.start,
    stepSec: tl.stepSec,
    alertAt: "2026-12-04T12:47:00Z",
    incident: { from: "2026-12-04T12:40:00Z", to: "2026-12-04T13:18:00Z" },
    panels: [
      {
        id: "errors",
        title: { vi: "Tỉ lệ 5xx (POST /api/transfers)", en: "5xx rate (POST /api/transfers)" },
        unit: "%",
        threshold: 2,
        series: [lib.series("5xx", "5xx", tl.points, (i) => lib.lerp(0.02 + 0.03 * r.next(), 3.7 * r.jitter(0.1), k(i)), 2)],
      },
      {
        id: "deadlocks",
        title: { vi: "Postgres: deadlock mỗi phút (pg_stat_database, wallet)", en: "Postgres: deadlocks per minute (pg_stat_database, wallet)" },
        unit: "/min",
        series: [lib.series("deadlocks", "deadlocks", tl.points, deadlocksPerMin, 0)],
      },
      {
        id: "lock-wait",
        title: { vi: "Postgres: thời gian chờ khóa dòng (accounts)", en: "Postgres: row lock wait time (accounts)" },
        unit: "ms",
        series: [
          lib.series("p50", "p50", tl.points, (i) => lib.lerp(0.8, 42, k(i)) * r.jitter(0.2), 1),
          lib.series("p99", "p99", tl.points, (i) => lib.lerp(6 + (settleOn(i) ? 30 : 0), 1050, k(i)) * r.jitter(0.05), 0),
        ],
      },
      {
        id: "latency",
        title: { vi: "Độ trễ POST /api/transfers", en: "POST /api/transfers latency" },
        unit: "ms",
        series: [
          lib.series("p50", "p50", tl.points, (i) => lib.lerp(18, 31, k(i)) * r.jitter(0.06), 0),
          lib.series("p99", "p99", tl.points, (i) => lib.lerp(85, 1350, k(i)) * r.jitter(0.07), 0),
        ],
      },
      {
        id: "pg-sessions",
        title: { vi: "Postgres: phiên của wallet-service", en: "Postgres: wallet-service sessions" },
        unit: "sessions",
        series: [
          lib.series("active", "in a transaction", tl.points, (i) => lib.lerp(9, 38, k(i)) * r.jitter(0.12), 0),
          lib.series("lock", "waiting on Lock", tl.points, (i) => lib.lerp(0.3 * r.next(), 26 * r.jitter(0.12), k(i)), 0),
        ],
      },
      {
        id: "traffic",
        title: { vi: "Lưu lượng POST /api/transfers theo nguồn (cả 8 pod)", en: "POST /api/transfers traffic by caller (all 8 pods)" },
        unit: "req/s",
        series: [
          lib.series("app", "app (send money)", tl.points, p2p, 0),
          lib.series("settle-up", "settle-up worker (incl. retries)", tl.points, (i) => settle(i) + 9 * k(i), 0),
        ],
      },
      {
        id: "pool",
        title: { vi: "HikariPool-1 (trung bình mỗi pod)", en: "HikariPool-1 (average per pod)" },
        unit: "connections",
        threshold: 20,
        series: [
          lib.series("active", "active", tl.points, (i) => lib.lerp(4.2, 9, k(i)) * r.jitter(0.1)),
          lib.series("pending", "pending (threads waiting)", tl.points, () => (r.chance(0.04) ? 0.1 : 0)),
        ],
      },
      {
        id: "gc",
        title: { vi: "JVM: GC pause dài nhất (mỗi 30 s)", en: "JVM: longest GC pause (per 30 s)" },
        unit: "ms",
        series: [lib.series("max", "max pause", tl.points, () => r.between(6, 15), 1)],
      },
    ],
  };

  const entries = [];
  const pod = () => `wallet-service-6f8b-${r.pick(["k2x9", "p7qm", "t4zw", "c8hd", "m3vr", "x5nb", "h9ef", "q1la"])}`;
  const thread = () => `http-nio-8080-exec-${r.int(1, 200)}`;
  const trace = () => r.hex(16);
  const account = () => r.int(20000, 98999);
  const amount = () => r.pick([25000, 45000, 60000, 80000, 120000, 150000, 210000, 350000]);
  const add = (ts, level, logger, message, extra = {}) =>
    entries.push({ ts, level, logger, thread: extra.thread ?? thread(), message, traceId: extra.traceId ?? trace(), ...(extra.stack ? { stack: extra.stack } : {}) });
  let transferId = 7_341_200;
  let xid = 99_811;
  let pid = 4_182;

  // Nền: chuyển tiền bình thường, sự kiện Kafka, health, GC, Hikari, query lịch sử chậm (nhiễu).
  for (let i = 0; i < tl.points; i++) {
    const at = tl.iso(i);
    const next = tl.iso(i + 1);
    const incident = k(i) > 0.5;
    for (const ts of lib.timesBetween(r, at, next, 1)) {
      add(ts, "INFO", "c.w.transfer.TransferController", `POST /api/transfers 200 ${incident ? r.int(20, 900) : r.int(9, 70)}ms transfer=${transferId++} from=${account()} to=${account()} amount=${amount()}`);
    }
    if (r.chance(0.2)) {
      for (const ts of lib.timesBetween(r, at, next, 1)) add(ts, "INFO", "c.w.events.TransferEventsPublisher", `Published TransferCompleted transfer=${transferId - 1} topic=wallet.transfers.v1`, { thread: "kafka-producer-network-thread | wallet-1" });
    }
    if (i % 6 === 0) {
      for (const ts of lib.timesBetween(r, at, next, 1)) add(ts, "DEBUG", "o.s.b.a.health.HealthEndpoint", "GET /actuator/health 200 (db: UP, diskSpace: UP, kafka: UP)", { thread: "http-nio-8081-exec-1" });
    }
    if (i % 5 === 2) {
      for (const ts of lib.timesBetween(r, at, next, 1)) {
        const before = r.int(560, 690);
        add(ts, "INFO", "gc", `GC(${3100 + i}) Pause Young (Normal) (G1 Evacuation Pause) ${before}M->${r.int(120, 160)}M(1024M) ${r.between(5, 14).toFixed(1)}ms`, { thread: "GC Thread#0", traceId: "" });
      }
    }
    if (i % 10 === 4) {
      for (const ts of lib.timesBetween(r, at, next, 1)) {
        const active = incident ? r.int(7, 11) : r.int(3, 6);
        add(ts, "DEBUG", "com.zaxxer.hikari.pool.HikariPool", `HikariPool-1 - Pool stats (total=20, active=${active}, idle=${20 - active}, waiting=0)`, { thread: "HikariPool-1 housekeeper", traceId: "" });
      }
    }
    if (i % 37 === 9) {
      for (const ts of lib.timesBetween(r, at, next, 1)) add(ts, "WARN", "c.w.history.StatementQuery", `Slow query (${r.int(250, 340)}ms): select * from transfers where from_account_id = ? or to_account_id = ? order by created_at desc limit 50 (account=${account()}, export=true)`);
    }
  }
  add("2026-12-04T11:52:31.000Z", "INFO", "postgres", "automatic vacuum of table \"wallet.public.transfers\": index scans: 1, pages: 0 removed, 48211 remain; tuples: 18234 removed", { thread: "postgres[3920]", traceId: "" });

  const forUpdate = "select id, owner_id, balance_cents from accounts where id = $1 for update";
  const tuple = () => `(${r.int(12, 1400)},${r.int(1, 60)})`;
  const pgDeadlock = (p1, p2, x1, x2, tup) =>
    [
      `DETAIL:  Process ${p1} waits for ShareLock on transaction ${x2}; blocked by process ${p2}.`,
      `\tProcess ${p2} waits for ShareLock on transaction ${x1}; blocked by process ${p1}.`,
      `\tProcess ${p1}: ${forUpdate}`,
      `\tProcess ${p2}: ${forUpdate}`,
      "HINT:  See server log for query details.",
      `CONTEXT:  while locking tuple ${tup} in relation "accounts"`,
      `STATEMENT:  ${forUpdate}`,
    ].join("\n");
  const driverDetail = (p1, p2, x1, x2, tup) =>
    [
      `  Detail: Process ${p1} waits for ShareLock on transaction ${x2}; blocked by process ${p2}.`,
      `Process ${p2} waits for ShareLock on transaction ${x1}; blocked by process ${p1}.`,
      "  Hint: See server log for query details.",
      `  Where: while locking tuple ${tup} in relation "accounts"`,
    ];
  const appStack = (p1, p2, x1, x2, tup) =>
    [
      "org.springframework.dao.CannotAcquireLockException: PreparedStatementCallback; SQL [select id, owner_id, balance_cents from accounts where id = ? for update]; ERROR: deadlock detected",
      ...driverDetail(p1, p2, x1, x2, tup),
      "\tat org.springframework.jdbc.support.SQLErrorCodeSQLExceptionTranslator.doTranslate(SQLErrorCodeSQLExceptionTranslator.java:256)",
      "\tat org.springframework.jdbc.support.AbstractFallbackSQLExceptionTranslator.translate(AbstractFallbackSQLExceptionTranslator.java:107)",
      "\tat org.springframework.jdbc.core.JdbcTemplate.translateException(JdbcTemplate.java:1556)",
      "\tat org.springframework.jdbc.core.JdbcTemplate.execute(JdbcTemplate.java:677)",
      "\tat org.springframework.jdbc.core.JdbcTemplate.query(JdbcTemplate.java:723)",
      "\tat org.springframework.jdbc.core.JdbcTemplate.query(JdbcTemplate.java:754)",
      "\tat com.wallet.transfer.AccountRepository.findByIdForUpdate(AccountRepository.java:18)",
      "\tat com.wallet.transfer.TransferService.lambda$transfer$0(TransferService.java:52)",
      "\tat org.springframework.transaction.support.TransactionTemplate.execute(TransactionTemplate.java:140)",
      "\tat com.wallet.transfer.TransferService.transfer(TransferService.java:48)",
      "\tat com.wallet.transfer.TransferController.post(TransferController.java:26)",
      "\t... 48 common frames omitted",
      "Caused by: org.postgresql.util.PSQLException: ERROR: deadlock detected",
      ...driverDetail(p1, p2, x1, x2, tup),
      "\tat org.postgresql.core.v3.QueryExecutorImpl.receiveErrorResponse(QueryExecutorImpl.java:2733)",
      "\tat org.postgresql.core.v3.QueryExecutorImpl.processResults(QueryExecutorImpl.java:2420)",
      "\tat org.postgresql.core.v3.QueryExecutorImpl.execute(QueryExecutorImpl.java:372)",
      "\tat org.postgresql.jdbc.PgStatement.executeInternal(PgStatement.java:517)",
      "\tat org.postgresql.jdbc.PgStatement.execute(PgStatement.java:434)",
      "\tat org.postgresql.jdbc.PgPreparedStatement.executeWithFlags(PgPreparedStatement.java:194)",
      "\tat org.postgresql.jdbc.PgPreparedStatement.executeQuery(PgPreparedStatement.java:137)",
      "\tat com.zaxxer.hikari.pool.ProxyPreparedStatement.executeQuery(ProxyPreparedStatement.java:52)",
      "\tat com.zaxxer.hikari.pool.HikariProxyPreparedStatement.executeQuery(HikariProxyPreparedStatement.java)",
      "\tat org.springframework.jdbc.core.JdbcTemplate$1.doInPreparedStatement(JdbcTemplate.java:732)",
      "\tat org.springframework.jdbc.core.JdbcTemplate.execute(JdbcTemplate.java:658)",
      "\t... 12 common frames omitted",
    ].join("\n");

  // Một nhóm settle-up: các khoản nợ hai chiều chạy song song; cặp ngược chiều có thể deadlock.
  const group = (i, at, next, withDeadlock, withStack) => {
    const g = `g_${r.int(88000, 99999)}`;
    const a = account();
    const b = account();
    const c = account();
    const [t0, t1, t2, t3] = lib.timesBetween(r, at, next, 4).sort();
    add(t0, "INFO", "c.w.settlement.SettlementWorker", `Settle-up group=${g}: ${r.int(3, 5)} members, executing ${r.int(3, 6)} transfers in parallel [${a}→${b} ${amount()}, ${b}→${a} ${amount()}, ${c}→${a} ${amount()}]`, { thread: `settle-${r.int(1, 16)}` });
    if (!withDeadlock) return;
    const p1 = pid;
    const p2 = pid + r.int(3, 11);
    const x1 = xid;
    const x2 = xid + r.int(1, 9);
    pid += r.int(17, 40);
    xid += r.int(60, 400);
    const tup = tuple();
    const victimTrace = trace();
    if (withStack || r.chance(0.1)) add(t1, "INFO", "postgres", `${t1.replace("T", " ").replace("Z", "")} UTC [${p1}] wallet_app@wallet LOG:  process ${p1} still waiting for ShareLock on transaction ${x2} after 1000.${r.int(40, 190)} ms`, {
      thread: `postgres[${p1}]`,
      traceId: "",
      stack: [`DETAIL:  Process holding the lock: ${p2}. Wait queue: ${p1}.`, `CONTEXT:  while locking tuple ${tup} in relation "accounts"`, `STATEMENT:  ${forUpdate}`].join("\n"),
    });
    add(t1, "ERROR", "postgres", `${t1.replace("T", " ").replace("Z", "")} UTC [${p1}] wallet_app@wallet ERROR:  deadlock detected`, { thread: `postgres[${p1}]`, traceId: "", stack: pgDeadlock(p1, p2, x1, x2, tup) });
    if (withStack || r.chance(0.5)) add(t2, "ERROR", "o.a.c.c.C.[.[.[/].[dispatcherServlet]", `Servlet.service() for servlet [dispatcherServlet] threw exception [Request processing failed: org.springframework.dao.CannotAcquireLockException: PreparedStatementCallback; SQL [select id, owner_id, balance_cents from accounts where id = ? for update]; ERROR: deadlock detected] with root cause (POST /api/transfers 500 ${r.int(1004, 1090)}ms from=${b} to=${a})`, withStack ? { traceId: victimTrace, stack: appStack(p1, p2, x1, x2, tup) } : { traceId: victimTrace });
    const attempt = r.int(1, 3);
    if (r.chance(0.8) || i < from) {
      add(t3, "WARN", "c.w.settlement.SettlementWorker", `Transfer ${b}→${a} (group=${g}) failed: 500 CannotAcquireLockException, retry ${attempt}/3 in 50ms`, { thread: `settle-${r.int(1, 16)}`, traceId: victimTrace });
    } else {
      add(t3, "ERROR", "c.w.settlement.SettlementWorker", `Settle-up group=${g} partially failed: transfer ${b}→${a} gave up after 3 retries (CannotAcquireLockException); ${a}→${b} done; group marked NEEDS_ATTENTION`, { thread: `settle-${r.int(1, 16)}`, traceId: victimTrace });
    }
  };

  for (let i = flagOn; i <= to + 1; i++) {
    const at = tl.iso(i);
    const next = tl.iso(i + 1);
    const hot = k(i) > 0.3;
    if (!hot) {
      // 12:30–12:40: settle-up nhỏ giọt, thỉnh thoảng một deadlock, retry che đi (chỉ WARN).
      group(i, at, next, r.chance(0.35), false);
      continue;
    }
    group(i, at, next, true, (i - from) % 8 === 0);
    if (r.chance(0.5)) group(i, at, next, false, false);
    if ((i - from) % 6 === 2) {
      for (const ts of lib.timesBetween(r, at, next, 1)) add(ts, "WARN", "ops.pgwatch", ((_total, tx, tuple, deadlocks, cpu) => `wallet-db: ${tx + tuple} sessions waiting on Lock (transactionid: ${tx}, tuple: ${tuple}, relation: 0); deadlocks last 1m: ${deadlocks}; cpu ${cpu}%`)(r.int(22, 31), r.int(19, 27), r.int(2, 5), r.int(470, 560), r.int(24, 29)), { thread: "pgwatch", traceId: "" });
    }
  }

  // Mốc của on-call (khớp timeline trong postmortem).
  const ops = (ts, level, logger, message, stack) => add(ts, level, logger, message, { thread: "ops", traceId: "", ...(stack ? { stack } : {}) });
  ops("2026-12-04T12:30:00.000Z", "INFO", "ops.featureflags", "Flag group-settle-up: rollout 25% → 100% (growth team, release 2026.12.04-2)");
  ops("2026-12-04T12:47:00.000Z", "WARN", "ops.alertmanager", "FIRING TransferHighErrorRate severity=SEV2 5xx=3.7% (threshold 2% for 5m) service=wallet-service");
  ops("2026-12-04T12:50:12.000Z", "INFO", "ops.pagerduty", "Incident INC-2418 acknowledged by on-call (payments team)");
  ops("2026-12-04T12:53:40.000Z", "INFO", "ops.diagnostics", "wallet-service (8 pods): cpu 41%, heap 58%, GC max pause 14ms, HikariPool-1 active 9/20, pending 0, connection timeouts 0");
  ops("2026-12-04T12:58:30.000Z", "INFO", "ops.pgwatch", "wallet-db: cpu 27%, connections 92/300, deadlocks in last 5m: 2391, sessions waiting on Lock: 26 (relation-level locks: 0), seq scans on accounts in last 5m: 0");
  ops("2026-12-04T13:04:15.000Z", "INFO", "ops.diagnostics", "pg_stat_activity snapshot, wallet-db: 26 sessions wait_event_type=Lock, all running the same statement", [
    "  pid  | blocked_by |  wait_event   | xact_age | query",
    `  4703 | {4711}     | transactionid | 00:00.91 | ${forUpdate}`,
    `  4711 | {4703}     | transactionid | 00:00.88 | ${forUpdate}`,
    `  4716 | {4709}     | transactionid | 00:00.64 | ${forUpdate}`,
    `  4709 | {4716}     | transactionid | 00:00.61 | ${forUpdate}`,
    `  4722 | {4703}     | tuple         | 00:00.37 | ${forUpdate}`,
    "  (21 more rows)",
  ].join("\n"));
  ops("2026-12-04T13:09:02.000Z", "INFO", "ops.incident-channel", "on-call: every deadlock pairs two transfers of the same settle-up group in opposite directions (e.g. 20418→20377 and 20377→20418); worker retries since 20/11 hid the 2–5 deadlocks/day we had before");
  ops("2026-12-04T13:18:05.000Z", "INFO", "ops.featureflags", "Flag group-settle-up: 100% → 0% (kill switch, INC-2418)");
  ops("2026-12-04T13:20:30.000Z", "INFO", "ops.pgwatch", "wallet-db: deadlocks last 1m: 0, sessions waiting on Lock: 0");
  ops("2026-12-04T13:26:00.000Z", "INFO", "ops.alertmanager", "RESOLVED TransferHighErrorRate service=wallet-service");

  return { metrics, logs: { entries } };
}
