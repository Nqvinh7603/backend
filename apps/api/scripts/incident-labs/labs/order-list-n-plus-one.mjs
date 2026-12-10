// order-list-n-plus-one: release 2026.10.2 (02:08–02:10 UTC, 09:10 giờ VN) đổi page size mặc định của màn hình Đơn hàng
// back-office từ 20 lên 200. OrderSummaryMapper chạm order.getCustomer() và order.getItems() (LAZY) cho từng dòng → mỗi
// trang 2 + 2 × size câu SQL: 42 câu → 402 câu. Lưu lượng phẳng (~6 req/s), từng câu vẫn nhanh, nhưng p99 120 ms → 3,8 s.
// On-call hạ page size về 20 bằng config lúc 02:41 (xong 02:44). Dòng code trong stack khớp code/…/OrderSummaryMapper.java
// (getCustomer dòng 13, getItems dòng 14), AdminOrderService.java:35, AdminOrderController.java:27.
export default function ({ lib }) {
  const r = lib.rng(1027);
  const tl = lib.timeline({ start: "2026-10-14T01:00:00Z", stepSec: 30, points: 240 });
  const from = tl.index("2026-10-14T02:10:00Z");
  const to = tl.index("2026-10-14T02:43:00Z");
  const k = (i) => lib.window(i, from, to, 2, 3);
  const rps = (i) => (2 + 4 * Math.min(1, i / 110) + 0.4 * Math.sin(i / 7)) * r.jitter(0.06);
  const pageSize = (i) => (k(i) > 0.5 ? 200 : 20);
  const otherStatements = 150;

  const metrics = {
    start: tl.start,
    stepSec: tl.stepSec,
    alertAt: "2026-10-14T02:20:00Z",
    incident: { from: "2026-10-14T02:10:00Z", to: "2026-10-14T02:44:00Z" },
    panels: [
      {
        id: "latency",
        title: { vi: "Độ trễ GET /api/orders", en: "GET /api/orders latency" },
        unit: "ms",
        threshold: 1000,
        series: [
          lib.series("p50", "p50", tl.points, (i) => lib.lerp(68, 1080, k(i)) * r.jitter(0.08), 0),
          lib.series("p99", "p99", tl.points, (i) => lib.lerp(122, 3780, k(i)) * r.jitter(0.09), 0),
        ],
      },
      {
        id: "traffic",
        title: { vi: "Lưu lượng GET /api/orders (cả 2 pod)", en: "GET /api/orders traffic (both pods)" },
        unit: "req/s",
        series: [lib.series("rps", "requests/s", tl.points, rps, 1)],
      },
      {
        id: "sql-rate",
        title: { vi: "Câu SQL/giây từ order-service (JDBC)", en: "SQL statements/s from order-service (JDBC)" },
        unit: "statements/s",
        series: [
          lib.series("statements", "statements/s", tl.points, (i) => {
            const size = lib.lerp(20, 200, k(i));
            return rps(i) * (2 + 2 * size) + otherStatements * r.jitter(0.1);
          }, 0),
        ],
      },
      {
        id: "sql-duration",
        title: { vi: "Thời gian mỗi câu SQL (order-service, JDBC)", en: "Duration per SQL statement (order-service, JDBC)" },
        unit: "ms",
        series: [
          lib.series("p50", "p50", tl.points, (i) => lib.lerp(0.92, 1.31, k(i)) * r.jitter(0.06), 2),
          lib.series("p99", "p99", tl.points, (i) => lib.lerp(1.8, 2.4, k(i)) * r.jitter(0.08), 2),
        ],
      },
      {
        id: "db-cpu",
        title: { vi: "Postgres CPU theo ứng dụng (pg_stat_statements)", en: "Postgres CPU by application (pg_stat_statements)" },
        unit: "%",
        series: [
          lib.series("order-service", "order-service", tl.points, (i) => lib.lerp(8 * Math.min(1, 0.4 + i / 180), 46, k(i)) * r.jitter(0.07)),
          lib.series("reporting", "reporting-service + others", tl.points, () => 14 * r.jitter(0.08)),
        ],
      },
      {
        id: "pool",
        title: { vi: "HikariPool-1 (pod bận nhất)", en: "HikariPool-1 (busiest pod)" },
        unit: "connections",
        threshold: 10,
        series: [
          lib.series("active", "active", tl.points, (i) => Math.min(10, lib.lerp(1.2 + rps(i) * 0.15, 9.3, k(i)) * r.jitter(0.08)), 0),
          lib.series("pending", "pending (threads waiting)", tl.points, (i) => lib.lerp(0, (1 + 3.5 * r.next()), k(i)), 0),
        ],
      },
    ],
  };

  const entries = [];
  const thread = () => `http-nio-8080-exec-${r.int(1, 40)}`;
  const trace = () => r.hex(16);
  const orderId = () => r.int(1180000, 1249999);
  const add = (ts, level, logger, message, extra = {}) =>
    entries.push({ ts, level, logger, thread: extra.thread ?? thread(), message, traceId: extra.traceId ?? trace(), ...(extra.stack ? { stack: extra.stack } : {}) });
  const ops = (ts, level, logger, message, stack) => add(ts, level, logger, message, { thread: "ops", traceId: "", stack });

  // Request log (RequestLoggingFilter + datasource-proxy QueryCountHolder): lưu lượng phẳng, số câu SQL = 2 + 2 × size.
  const listLine = (ts, i) => {
    const incident = k(i) > 0.5;
    const powerUser = r.chance(0.08);
    const size = powerUser ? 50 : pageSize(i);
    const statements = 2 + 2 * size;
    const sqlMs = Math.round(statements * r.between(incident ? 1.15 : 0.85, incident ? 1.55 : 1.15));
    let total;
    if (size === 20) total = Math.round(sqlMs + r.between(22, 70));
    else if (size === 50) total = Math.round(sqlMs + r.between(20, incident ? 600 : 60));
    else total = Math.round(sqlMs * 1.6 + r.between(40, r.chance(0.12) ? 2900 : 500));
    const page = r.chance(0.6) ? 0 : r.int(1, 6);
    const query = powerUser ? `page=${page}&size=50` : `page=${page}`;
    add(ts, total > 1000 ? "WARN" : "INFO", "c.s.infra.web.RequestLoggingFilter", `GET /api/orders?${query} 200 ${total}ms (pageable page=${page} size=${size}; sql: ${statements} statements, ${sqlMs}ms)`);
  };

  for (let i = 0; i < tl.points; i++) {
    const at = tl.iso(i);
    const next = tl.iso(i + 1);
    for (const ts of lib.timesBetween(r, at, next, k(i) > 0.5 ? 2 : 1)) listLine(ts, i);
    if (r.chance(0.5)) {
      for (const ts of lib.timesBetween(r, at, next, 1)) {
        add(ts, "INFO", "c.s.infra.web.RequestLoggingFilter", r.chance(0.7)
          ? `GET /api/orders/${orderId()} 200 ${r.int(6, 14)}ms (sql: 3 statements, ${r.int(1, 3)}ms)`
          : `PATCH /api/orders/${orderId()}/status 200 ${r.int(11, 24)}ms (sql: 4 statements, ${r.int(2, 5)}ms)`);
      }
    }
    if (r.chance(0.3)) {
      for (const ts of lib.timesBetween(r, at, next, 1)) add(ts, "INFO", "c.s.orders.events.ShipmentEventsListener", `Applied ShipmentDelivered order=${orderId()} carrier=${r.pick(["GHN", "GHTK", "VTP"])}`, { thread: "kafka-consumer-orders-0" });
    }
    if (i % 2 === 0) {
      const active = Math.max(0, Math.round(metrics.panels[5].series[0].values[i] - r.int(0, 1)));
      const waiting = Math.round(metrics.panels[5].series[1].values[i]);
      for (const ts of lib.timesBetween(r, at, next, 1)) add(ts, "DEBUG", "com.zaxxer.hikari.pool.HikariPool", `HikariPool-1 - Pool stats (total=10, active=${active}, idle=${10 - active}, waiting=${waiting})`, { thread: "HikariPool-1 housekeeper", traceId: "" });
    }
    if (i % 4 === 1) {
      for (const ts of lib.timesBetween(r, at, next, 1)) add(ts, "DEBUG", "o.s.b.a.health.HealthEndpoint", "GET /actuator/health 200 (db: UP, kafka: UP, diskSpace: UP)", { thread: "http-nio-8081-exec-1", traceId: "" });
    }
    if (i % 20 === 13) {
      for (const ts of lib.timesBetween(r, at, next, 1)) add(ts, "INFO", "c.s.catalog.ProductCache", `Refreshed product cache: ${r.int(3180, 3240)} products in ${r.int(60, 110)}ms`, { thread: "scheduling-1", traceId: "" });
    }
  }

  // Red herrings: export CSV chậm (endpoint khác, có từ trước), autovacuum orders trong lúc sự cố.
  add("2026-10-14T01:41:07.312Z", "WARN", "c.s.admin.export.CsvExportController", "Export orders.csv (15342 rows, filter: status=PAID, last 30 days) took 2310ms");
  add("2026-10-14T02:35:44.918Z", "WARN", "c.s.admin.export.CsvExportController", "Export orders.csv (9871 rows, filter: customer=B2B, last 7 days) took 1688ms");
  ops("2026-10-14T02:14:03.000Z", "INFO", "ops.pgwatch", "orders-db: automatic vacuum of table \"shop.public.orders\": index scans: 1, pages removed: 0, tuples removed: 1873, elapsed: 4.12 s");

  // Mốc triển khai, cảnh báo, điều tra, giảm thiểu (khớp timeline trong postmortem).
  ops("2026-10-14T02:08:02.000Z", "INFO", "ops.argocd", "order-service synced to 2026.10.2 (ADM-412: orders screen default page size 20 → 200), rolling update 2 pods");
  for (const [ts, pod, secs] of [["2026-10-14T02:09:11.204Z", "order-service-5f8b6-k2x4p", "13.9"], ["2026-10-14T02:09:58.771Z", "order-service-5f8b6-q9m7d", "14.4"]]) {
    add(ts, "INFO", "com.zaxxer.hikari.HikariDataSource", "HikariPool-1 - Start completed.", { thread: "main", traceId: "" });
    add(ts.replace(/\.\d+Z$/, ".990Z"), "INFO", "com.shop.OrderServiceApplication", `Started OrderServiceApplication in ${secs} seconds (process running for ${(+secs + 0.8).toFixed(1)}) pod=${pod}`, { thread: "main", traceId: "" });
  }
  ops("2026-10-14T02:20:00.000Z", "WARN", "ops.alertmanager", "FIRING OrdersListSlow severity=SEV3 p99=3.62s (threshold 1s for 5m) service=order-service route=GET /api/orders");
  ops("2026-10-14T02:22:37.000Z", "INFO", "ops.pagerduty", "Incident INC-1027 acknowledged by on-call (orders team)");
  ops("2026-10-14T02:24:10.000Z", "INFO", "ops.pgwatch", "orders-db: cpu 61% (order-service 46%, reporting-service 14%), slow queries (>100ms) in last 5m: 0, index orders_created_at_idx used by 100% of orders page queries");
  ops("2026-10-14T02:25:02.000Z", "INFO", "ops.pgwatch", "orders-db top statements by calls (5m): 1) select c1_0.id,c1_0.company,c1_0.email,c1_0.name from customers c1_0 where c1_0.id=$1: 1204 calls/s, mean 0.04 ms; 2) select i1_0.order_id,... from order_items i1_0 where i1_0.order_id=$1: 1204 calls/s, mean 0.06 ms; 3) select ... from orders o1_0 order by o1_0.created_at desc,o1_0.id desc offset $1 rows fetch first $2 rows only: 6 calls/s, mean 1.1 ms");
  ops("2026-10-14T02:27:30.000Z", "INFO", "ops.tempo", "trace 3fa1c07e5d9b2a64 GET /api/orders 3412ms on order-service-5f8b6-q9m7d: 402 child spans \"SELECT shop\" (sum 538ms, p50 1.3ms, longest 3.1ms), Hibernate lazy init + mapping 371ms, connection acquire 2491ms, http.response.serialize 6ms");

  // 02:31: on-call bật org.hibernate.SQL=DEBUG một phút trên một pod: một request đầy đủ, 402 câu SQL cùng traceId.
  ops("2026-10-14T02:31:02.000Z", "INFO", "ops.actuator", "POST /actuator/loggers/org.hibernate.SQL {\"configuredLevel\":\"DEBUG\"} on order-service-5f8b6-k2x4p by on-call (INC-1027)");
  {
    const traceId = "9c2e41d7a0b35f18";
    const th = "http-nio-8080-exec-23";
    let t = Date.parse("2026-10-14T02:31:14.207Z");
    const sql = (message, gap) => {
      t += gap;
      add(new Date(t).toISOString(), "DEBUG", "org.hibernate.SQL", message, { thread: th, traceId });
    };
    sql("select o1_0.id,o1_0.created_at,o1_0.customer_id,o1_0.status,o1_0.total_cents from orders o1_0 order by o1_0.created_at desc,o1_0.id desc offset ? rows fetch first ? rows only", 0);
    sql("select count(o1_0.id) from orders o1_0", 2);
    for (let n = 0; n < 200; n++) {
      sql("select c1_0.id,c1_0.company,c1_0.email,c1_0.name from customers c1_0 where c1_0.id=?", r.int(1, 2));
      sql("select i1_0.order_id,i1_0.id,i1_0.quantity,i1_0.sku,i1_0.unit_price_cents from order_items i1_0 where i1_0.order_id=?", r.int(1, 2));
    }
    t += 9;
    const total = t - Date.parse("2026-10-14T02:31:14.207Z") + 1243; // + thời gian chờ connection trước câu SQL đầu tiên
    add(new Date(t).toISOString(), "WARN", "c.s.infra.web.RequestLoggingFilter", `GET /api/orders?page=0 200 ${total}ms (pageable page=0 size=200; sql: 402 statements, ${Math.round(402 * 1.32)}ms)`, { thread: th, traceId });
  }
  ops("2026-10-14T02:32:05.000Z", "INFO", "ops.actuator", "POST /actuator/loggers/org.hibernate.SQL {\"configuredLevel\":null} on order-service-5f8b6-k2x4p (back to INFO)");

  const tail = [
    "\tat org.springframework.data.domain.Chunk.getConvertedContent(Chunk.java:131)",
    "\tat org.springframework.data.domain.PageImpl.map(PageImpl.java:110)",
    "\tat com.shop.admin.orders.AdminOrderService.listOrders(AdminOrderService.java:35)",
    "\tat com.shop.admin.orders.AdminOrderController.list(AdminOrderController.java:27)",
  ];
  ops("2026-10-14T02:33:40.000Z", "INFO", "ops.diagnostics", "jstack order-service-5f8b6-k2x4p: 7 of 9 busy http-nio threads inside org.postgresql executeQuery called from OrderSummaryMapper.toSummary; samples below", [
    '"http-nio-8080-exec-17" #71 daemon prio=5 RUNNABLE',
    "\tat sun.nio.ch.SocketDispatcher.read0(Native Method)",
    "\tat org.postgresql.core.VisibleBufferedInputStream.readMore(VisibleBufferedInputStream.java:161)",
    "\tat org.postgresql.core.v3.QueryExecutorImpl.processResults(QueryExecutorImpl.java:2190)",
    "\tat org.postgresql.jdbc.PgPreparedStatement.executeQuery(PgPreparedStatement.java:137)",
    "\tat com.zaxxer.hikari.pool.HikariProxyPreparedStatement.executeQuery(HikariProxyPreparedStatement.java)",
    "\tat org.hibernate.sql.results.jdbc.internal.DeferredResultSetAccess.executeQuery(DeferredResultSetAccess.java:240)",
    "\tat org.hibernate.loader.ast.internal.SingleIdEntityLoaderStandardImpl.load(SingleIdEntityLoaderStandardImpl.java:75)",
    "\tat org.hibernate.proxy.AbstractLazyInitializer.initialize(AbstractLazyInitializer.java:184)",
    "\tat org.hibernate.proxy.pojo.bytebuddy.ByteBuddyInterceptor.intercept(ByteBuddyInterceptor.java:44)",
    "\tat com.shop.orders.domain.Customer$HibernateProxy$Xk2bQm1T.getName(Unknown Source)",
    "\tat com.shop.admin.orders.OrderSummaryMapper.toSummary(OrderSummaryMapper.java:13)",
    ...tail,
    "",
    '"http-nio-8080-exec-31" #85 daemon prio=5 RUNNABLE',
    "\tat sun.nio.ch.SocketDispatcher.read0(Native Method)",
    "\tat org.postgresql.jdbc.PgPreparedStatement.executeQuery(PgPreparedStatement.java:137)",
    "\tat org.hibernate.loader.ast.internal.CollectionLoaderSingleKey.load(CollectionLoaderSingleKey.java:94)",
    "\tat org.hibernate.collection.spi.AbstractPersistentCollection.initialize(AbstractPersistentCollection.java:633)",
    "\tat org.hibernate.collection.spi.AbstractPersistentCollection.readSize(AbstractPersistentCollection.java:145)",
    "\tat org.hibernate.collection.spi.PersistentBag.size(PersistentBag.java:376)",
    "\tat com.shop.admin.orders.OrderSummaryMapper.toSummary(OrderSummaryMapper.java:14)",
    ...tail,
  ].join("\n"));
  ops("2026-10-14T02:38:15.000Z", "INFO", "ops.slack", "#inc-1027: mitigation agreed with product: default page size back to 20 via config override until the N+1 fix ships");
  ops("2026-10-14T02:41:03.000Z", "INFO", "ops.argocd", "order-service: env override SPRING_DATA_WEB_PAGEABLE_DEFAULT_PAGE_SIZE=20 (INC-1027 mitigation), rolling restart 2 pods");
  ops("2026-10-14T02:43:52.000Z", "INFO", "ops.argocd", "order-service rollout complete (2/2 ready)");
  ops("2026-10-14T02:47:00.000Z", "INFO", "ops.alertmanager", "RESOLVED OrdersListSlow service=order-service route=GET /api/orders");

  return { metrics, logs: { entries } };
}
