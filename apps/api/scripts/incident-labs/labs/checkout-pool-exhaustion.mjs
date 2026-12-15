// checkout-pool-exhaustion: PayGate chậm 150 → 600 ms từ 12:01 tới 12:41 (UTC, 19:01 giờ VN, tối Black Friday).
// checkout-service (6 pod × Hikari 10 connection) gọi PayGate bên trong transaction → mỗi checkout giữ connection bằng
// đúng độ trễ của PayGate → pool cạn, request chờ quá 1000 ms → 503. Postgres rảnh; số phiên "idle in transaction" tăng vọt.
// Dòng code trong stack/thread dump khớp code/…/CheckoutService.java (tx.execute dòng 40, payments.charge dòng 46).
export default function ({ lib }) {
  const r = lib.rng(2311);
  const tl = lib.timeline({ start: "2026-11-27T11:00:00Z", stepSec: 30, points: 240 });
  const from = tl.index("2026-11-27T12:01:00Z");
  const to = tl.index("2026-11-27T12:41:00Z");
  const k = (i) => lib.window(i, from, to, 2, 2);
  const traffic = (i) => (140 + 38 * Math.min(1, i / 120) + 6 * Math.sin(i / 9)) * r.jitter(0.04);
  const providerP50 = (i) => lib.lerp(150, 615, k(i)) * r.jitter(0.05);
  const pods = 6;

  const metrics = {
    start: tl.start,
    stepSec: tl.stepSec,
    alertAt: "2026-11-27T12:06:00Z",
    incident: { from: "2026-11-27T12:01:00Z", to: "2026-11-27T12:41:00Z" },
    panels: [
      {
        id: "latency",
        title: { vi: "Độ trễ POST /api/checkout", en: "POST /api/checkout latency" },
        unit: "ms",
        series: [
          lib.series("p50", "p50", tl.points, (i) => lib.lerp(185, 1015, k(i)) * r.jitter(0.06), 0),
          lib.series("p99", "p99", tl.points, (i) => lib.lerp(430, 1890, k(i)) * r.jitter(0.07), 0),
        ],
      },
      {
        id: "errors",
        title: { vi: "Tỉ lệ 5xx (POST /api/checkout)", en: "5xx rate (POST /api/checkout)" },
        unit: "%",
        threshold: 5,
        series: [lib.series("5xx", "5xx", tl.points, (i) => lib.lerp(0.05 + 0.05 * r.next(), 38 * r.jitter(0.08), k(i)), 2)],
      },
      {
        id: "pool",
        title: { vi: "HikariPool-1 (trung bình mỗi pod)", en: "HikariPool-1 (average per pod)" },
        unit: "connections",
        threshold: 10,
        series: [
          lib.series("active", "active", tl.points, (i) => Math.min(10, lib.lerp((traffic(i) / pods) * 0.165, 10, k(i)) * r.jitter(0.04))),
          lib.series("pending", "pending (threads waiting)", tl.points, (i) => lib.lerp(0.1 * r.next(), 21 * r.jitter(0.15), k(i))),
        ],
      },
      {
        id: "provider",
        title: { vi: "PayGate POST /v2/charges (gọi ra ngoài)", en: "PayGate POST /v2/charges (outbound)" },
        unit: "ms",
        series: [
          lib.series("p50", "p50", tl.points, providerP50, 0),
          lib.series("p99", "p99", tl.points, (i) => lib.lerp(310, 905, k(i)) * r.jitter(0.07), 0),
        ],
      },
      {
        id: "db-cpu",
        title: { vi: "Postgres CPU", en: "Postgres CPU" },
        unit: "%",
        series: [lib.series("cpu", "cpu", tl.points, (i) => lib.lerp(17, 12.5, k(i)) * r.jitter(0.08))],
      },
      {
        id: "db-sessions",
        title: { vi: "Postgres: phiên theo trạng thái (app=checkout-service)", en: "Postgres: sessions by state (app=checkout-service)" },
        unit: "sessions",
        series: [
          lib.series("idle-in-tx", "idle in transaction", tl.points, (i) => lib.lerp((traffic(i) * 0.15) * r.jitter(0.1), 59 * r.jitter(0.02), k(i)), 0),
          lib.series("active", "active (running SQL)", tl.points, (i) => lib.lerp(2.5, 1.6, k(i)) * r.jitter(0.3), 0),
        ],
      },
      {
        id: "traffic",
        title: { vi: "Lưu lượng POST /api/checkout (cả 6 pod)", en: "POST /api/checkout traffic (all 6 pods)" },
        unit: "req/s",
        series: [lib.series("rps", "requests/s", tl.points, traffic, 0)],
      },
    ],
  };

  const entries = [];
  const thread = () => `http-nio-8080-exec-${r.int(1, 200)}`;
  const trace = () => r.hex(16);
  const order = () => `ord_${r.int(480000, 499999)}`;
  const add = (ts, level, logger, message, extra = {}) => entries.push({ ts, level, logger, thread: extra.thread ?? thread(), message, traceId: extra.traceId ?? trace(), ...(extra.stack ? { stack: extra.stack } : {}) });

  // Nền: request bình thường, sự kiện, health check, cache sản phẩm (nhiễu).
  for (let i = 0; i < tl.points; i++) {
    const at = tl.iso(i);
    const next = tl.iso(i + 1);
    const incident = k(i) > 0.5;
    for (const ts of lib.timesBetween(r, at, next, incident ? 1 : 2)) {
      const ms = Math.round(incident ? r.between(1300, 1850) : r.between(140, 420));
      add(ts, "INFO", "c.s.checkout.CheckoutController", `POST /api/checkout 200 ${ms}ms order=${order()}`);
    }
    if (r.chance(0.5)) {
      for (const ts of lib.timesBetween(r, at, next, 1)) add(ts, "INFO", "c.s.checkout.OrderEventsPublisher", `Published OrderPaid order=${order()} topic=orders.v1`, { thread: "kafka-producer-network-thread | checkout-1" });
    }
    if (i % 4 === 0) {
      for (const ts of lib.timesBetween(r, at, next, 1)) add(ts, "DEBUG", "o.s.b.a.health.HealthEndpoint", "GET /actuator/health 200 (db: UP, diskSpace: UP)", { thread: "http-nio-8081-exec-1" });
    }
    if (i % 20 === 7) {
      for (const ts of lib.timesBetween(r, at, next, 1)) add(ts, "INFO", "c.s.catalog.ProductCache", `Refreshed product cache: ${r.int(1180, 1240)} products in ${r.int(40, 90)}ms`, { thread: "scheduling-1" });
    }
    if (i % 31 === 11) {
      for (const ts of lib.timesBetween(r, at, next, 1)) add(ts, "WARN", "c.s.catalog.RecommendationClient", `Recommendations timed out after 300ms, serving fallback list (product=${r.int(1000, 1999)})`);
    }
  }

  // Sự cố: PayGate chậm (WARN), pool cạn (ERROR + stack), thống kê pool, giám sát Postgres.
  const stackFor = (waiting) => [
    "org.springframework.transaction.CannotCreateTransactionException: Could not open JDBC Connection for transaction",
    "\tat org.springframework.jdbc.datasource.DataSourceTransactionManager.doBegin(DataSourceTransactionManager.java:308)",
    "\tat org.springframework.transaction.support.TransactionTemplate.execute(TransactionTemplate.java:137)",
    "\tat com.shop.checkout.CheckoutService.checkout(CheckoutService.java:40)",
    "\tat com.shop.checkout.CheckoutController.post(CheckoutController.java:25)",
    `Caused by: java.sql.SQLTransientConnectionException: HikariPool-1 - Connection is not available, request timed out after 1000ms (total=10, active=10, idle=0, waiting=${waiting})`,
    "\tat com.zaxxer.hikari.pool.HikariPool.createTimeoutException(HikariPool.java:686)",
    "\tat com.zaxxer.hikari.pool.HikariPool.getConnection(HikariPool.java:179)",
    "\t... 58 common frames omitted",
  ].join("\n");
  // The client only logs a slow call above its 500 ms threshold (the ramp-up and recovery minutes sit below it).
  const slowMs = (ms) => (ms > 500 ? ms : 501 + (ms % 40));
  for (let i = from; i <= to + 1; i++) {
    const at = tl.iso(i);
    const next = tl.iso(i + 1);
    for (const ts of lib.timesBetween(r, at, next, 2)) {
      add(ts, "WARN", "c.s.infra.payment.PayGateClient", `Slow call POST https://api.paygate.example/v2/charges took ${slowMs(Math.round(providerP50(i) * r.jitter(0.12)))}ms (threshold 500ms) order=${order()}`);
    }
    if (i > from) {
      lib.timesBetween(r, at, next, 3).forEach((ts, n) => {
        const waiting = r.int(14, 26);
        // Logback in ra stack đầy đủ; giữ stack ở một dòng mỗi 30 s để file nhẹ.
        add(ts, "ERROR", "c.s.checkout.CheckoutController", `POST /api/checkout 503 ${r.int(1001, 1012)}ms: Could not open JDBC Connection for transaction`, n === 0 && (i - from) % 2 === 1 ? { stack: stackFor(waiting) } : {});
      });
      for (const ts of lib.timesBetween(r, at, next, 1)) {
        add(ts, "WARN", "com.zaxxer.hikari.pool.HikariPool", `HikariPool-1 - Pool stats (total=10, active=10, idle=0, waiting=${r.int(15, 25)})`, { thread: "HikariPool-1 housekeeper", traceId: "" });
      }
    }
    if ((i - from) % 4 === 1) {
      for (const ts of lib.timesBetween(r, at, next, 1)) {
        add(ts, "WARN", "ops.pgwatch", `checkout-db: ${r.int(55, 60)} sessions "idle in transaction" longer than 500ms (application_name=checkout-service), longest ${r.int(820, 990)}ms; active queries: ${r.int(1, 3)}, mean query time 2.1ms`, { thread: "pgwatch", traceId: "" });
      }
    }
  }

  // Mốc của on-call (khớp timeline trong postmortem).
  const ops = (ts, level, logger, message) => add(ts, level, logger, message, { thread: "ops", traceId: "" });
  ops("2026-11-27T12:06:00.000Z", "WARN", "ops.alertmanager", "FIRING CheckoutHighErrorRate severity=SEV2 5xx=31.8% (threshold 5% for 3m) service=checkout-service");
  ops("2026-11-27T12:08:41.000Z", "INFO", "ops.pagerduty", "Incident INC-2311 acknowledged by on-call (checkout team)");
  ops("2026-11-27T12:11:05.000Z", "INFO", "ops.autoscaler", "checkout-service: replicas 6 → 6 (cpu 38%, memory 61%: below scale-out thresholds)");
  ops("2026-11-27T12:13:30.000Z", "INFO", "ops.pgwatch", "checkout-db: cpu 13%, connections 64/100, slow queries (>100ms) in last 5m: 0");
  add("2026-11-27T12:16:12.000Z", "INFO", "ops.diagnostics", "jstack checkout-service-7d9c-2xkq: 10 threads hold a JDBC connection; sample http-nio-8080-exec-41 (RUNNABLE, holds HikariProxyConnection@5e1d2a)", {
    thread: "ops",
    traceId: "",
    stack: [
      '"http-nio-8080-exec-41" #87 daemon prio=5 RUNNABLE',
      "\tat sun.nio.ch.SocketDispatcher.read0(Native Method)",
      "\tat sun.nio.ch.NioSocketImpl.implRead(NioSocketImpl.java:309)",
      "\tat java.net.http.HttpClient.send(HttpClient.java:445)",
      "\tat com.shop.infra.payment.PayGateClient.charge(PayGateClient.java:58)",
      "\tat com.shop.checkout.CheckoutService.lambda$checkout$0(CheckoutService.java:46)",
      "\tat org.springframework.transaction.support.TransactionTemplate.execute(TransactionTemplate.java:140)",
      "\tat com.shop.checkout.CheckoutService.checkout(CheckoutService.java:40)",
      "\tat com.shop.checkout.CheckoutController.post(CheckoutController.java:25)",
    ].join("\n"),
  });
  ops("2026-11-27T12:19:40.000Z", "INFO", "ops.statuspage", "PayGate status: \"Elevated latency on card authorisations\" (investigating since 12:00 UTC)");
  ops("2026-11-27T12:41:20.000Z", "INFO", "ops.statuspage", "PayGate status: resolved, latency back to normal");
  ops("2026-11-27T12:44:00.000Z", "INFO", "ops.alertmanager", "RESOLVED CheckoutHighErrorRate service=checkout-service");

  return { metrics, logs: { entries } };
}
