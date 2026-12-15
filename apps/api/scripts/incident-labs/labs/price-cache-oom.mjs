// price-cache-oom: v2.14.0 (PROMO-482) deploy lúc 05:12 UTC 03/12/2026 thêm customerId vào khóa cache báo giá của
// pricing-service. Cache là ConcurrentHashMap không giới hạn, TTL chỉ kiểm khi đọc (entry hết hạn không bao giờ bị xóa)
// → mỗi pod thêm ~15 nghìn entry/phút (~1,9 KB/entry) → old gen sau GC tăng ~29 MB/phút từ 330 MB tới trần 1536 MB
// → Full GC liên tục, p99 vọt lên, OutOfMemoryError (hoặc OOMKilled) sau ~39–40 phút, pod restart, lặp lại.
// Hit rate 94% → 22%, gọi price-engine 120 → ~1 600/s (price-engine chậm theo: red herring). Rollback 06:38–06:42.
// Dòng code trong stack khớp code/…: PriceService.java:58 (engine.quote), :59 (cache.put), PriceEngineClient.java:54,
// PriceController.java:29.
export default function ({ lib }) {
  const r = lib.rng(31203);
  const tl = lib.timeline({ start: "2026-12-03T05:00:00Z", stepSec: 30, points: 240 });
  const deploy = tl.index("2026-12-03T05:12:00Z");
  const oom1 = tl.index("2026-12-03T05:51:00Z");
  const oom2 = tl.index("2026-12-03T06:31:00Z");
  const rollback = tl.index("2026-12-03T06:41:00Z");
  const XMX = 1536;
  const pods = 6;

  // Pod pricing-service-7c9f8d-2xkq: phút kể từ lần khởi động gần nhất và phiên bản đang chạy.
  const phase = (i) => {
    if (i < deploy) return { v: "2.13.4", min: 600 + i * 0.5 };
    if (i < oom1) return { v: "2.14.0", min: (i - deploy) * 0.5 };
    if (i < oom2) return { v: "2.14.0", min: (i - oom1) * 0.5 };
    if (i < rollback) return { v: "2.14.0", min: (i - oom2) * 0.5 };
    return { v: "2.13.4", min: (i - rollback) * 0.5 };
  };
  const entriesK = (i) => {
    const p = phase(i);
    if (p.v === "2.13.4") return 58 * Math.min(1, 0.35 + p.min / 12);
    return Math.min(605, 15.1 * p.min);
  };
  const oldGen = (i) => Math.min(1492, 330 + entriesK(i) * 1.9 * (1000 / 1024)) * r.jitter(0.008);
  const fill = (i) => oldGen(i) / XMX;
  const thrash = (i) => Math.max(0, (fill(i) - 0.72) / 0.28) ** 3;
  const traffic = (i) => (1880 + 200 * Math.min(1, i / 150) + 35 * Math.sin(i / 7)) * r.jitter(0.03);
  const hit = (i) => {
    const p = phase(i);
    if (p.v === "2.13.4") return i < deploy ? 94 * r.jitter(0.006) : lib.lerp(58, 94, Math.min(1, p.min / 6)) * r.jitter(0.01);
    return lib.lerp(6, 22, Math.min(1, p.min / 4)) * r.jitter(0.05);
  };
  const near = (i, at, before, after) => i >= at - before && i <= at + after;
  const restartWave = (i) => near(i, oom1, 2, 3) || near(i, oom2, 2, 3);

  const metrics = {
    start: tl.start,
    stepSec: tl.stepSec,
    alertAt: "2026-12-03T05:56:00Z",
    incident: { from: "2026-12-03T05:13:00Z", to: "2026-12-03T06:42:00Z" },
    panels: [
      {
        id: "heap",
        title: { vi: "JVM heap, pod pricing-service-7c9f8d-2xkq (G1, -Xmx 1536 MB)", en: "JVM heap, pod pricing-service-7c9f8d-2xkq (G1, -Xmx 1536 MB)" },
        unit: "MB",
        threshold: XMX,
        series: [
          lib.series("used", "heap used", tl.points, (i) => Math.min(XMX - 4, oldGen(i) + r.between(60, 380) * (1 - thrash(i)) ** 2), 0),
          lib.series("old-after-gc", "old gen after GC", tl.points, oldGen, 0),
          lib.series("metaspace", "metaspace (non-heap)", tl.points, (i) => 142 * r.jitter(0.004), 0),
        ],
      },
      {
        id: "gc",
        title: { vi: "Thời gian GC (% thời gian thực, trung bình 6 pod)", en: "GC time (% of wall clock, average of 6 pods)" },
        unit: "%",
        threshold: 10,
        series: [lib.series("gc-time", "GC time", tl.points, (i) => (1.1 + 58 * thrash(i)) * r.jitter(0.1), 1)],
      },
      {
        id: "latency",
        title: { vi: "Độ trễ GET /api/prices/{sku}", en: "GET /api/prices/{sku} latency" },
        unit: "ms",
        series: [
          lib.series("p50", "p50", tl.points, (i) => (phase(i).v === "2.14.0" ? 31 : 9) * r.jitter(0.08) + 260 * thrash(i), 0),
          lib.series("p99", "p99", tl.points, (i) => ((phase(i).v === "2.14.0" ? 96 : 47) + 2700 * thrash(i) + (restartWave(i) ? 900 : 0)) * r.jitter(0.08), 0),
        ],
      },
      {
        id: "errors",
        title: { vi: "Tỉ lệ 5xx (GET /api/prices)", en: "5xx rate (GET /api/prices)" },
        unit: "%",
        threshold: 1,
        series: [lib.series("5xx", "5xx", tl.points, (i) => (restartWave(i) ? r.between(3.5, 7.8) : 0.03 + 0.05 * r.next() + 1.4 * thrash(i)), 2)],
      },
      {
        id: "restarts",
        title: { vi: "Container restart (tăng trong 10 phút, cả 6 pod)", en: "Container restarts (increase over 10 min, all 6 pods)" },
        unit: "restarts",
        series: [
          lib.series("restarts", "restarts", tl.points, (i) => {
            for (const at of [oom1, oom2]) {
              if (i >= at - 2 && i < at + 20) return Math.min(6, Math.max(0, i - at + 3) * 1.5);
            }
            return 0;
          }, 0),
        ],
      },
      {
        id: "cache-hit",
        title: { vi: "Quote cache: hit rate", en: "Quote cache: hit rate" },
        unit: "%",
        series: [lib.series("hit", "hit rate", tl.points, hit, 1)],
      },
      {
        id: "cache-size",
        title: { vi: "Quote cache: số entry, pod 2xkq (pricing_quote_cache_entries)", en: "Quote cache: entries, pod 2xkq (pricing_quote_cache_entries)" },
        unit: "k entries",
        series: [lib.series("entries", "entries", tl.points, (i) => entriesK(i) * r.jitter(0.004), 1)],
      },
      {
        id: "engine",
        title: { vi: "price-engine POST /v1/quote (gọi ra ngoài, cả 6 pod)", en: "price-engine POST /v1/quote (outbound, all 6 pods)" },
        unit: "calls/s",
        series: [lib.series("calls", "calls/s", tl.points, (i) => traffic(i) * (1 - hit(i) / 100), 0)],
      },
      {
        id: "engine-latency",
        title: { vi: "price-engine: p99 độ trễ", en: "price-engine: p99 latency" },
        unit: "ms",
        series: [lib.series("p99", "p99", tl.points, (i) => (36 + 0.036 * traffic(i) * (1 - hit(i) / 100)) * r.jitter(0.07), 0)],
      },
      {
        id: "traffic",
        title: { vi: "Lưu lượng GET /api/prices (cả 6 pod)", en: "GET /api/prices traffic (all 6 pods)" },
        unit: "req/s",
        series: [lib.series("rps", "requests/s", tl.points, traffic, 0)],
      },
    ],
  };

  const entries = [];
  const thread = () => `http-nio-8080-exec-${r.int(1, 200)}`;
  const trace = () => r.hex(16);
  const sku = () => `SKU-${r.int(100000, 147999)}`;
  const cur = () => r.pick(["VND", "VND", "VND", "VND", "USD", "USD", "SGD"]);
  const add = (ts, level, logger, message, extra = {}) => entries.push({ ts, level, logger, thread: extra.thread ?? thread(), message, traceId: extra.traceId ?? trace(), ...(extra.stack ? { stack: extra.stack } : {}) });
  const ops = (ts, level, logger, message, stack) => add(ts, level, logger, message, { thread: "ops", traceId: "", ...(stack ? { stack } : {}) });
  const podNames = ["7c9f8d-5mtw", "7c9f8d-8hqz", "7c9f8d-b4nl", "7c9f8d-2xkq", "7c9f8d-dr7c", "7c9f8d-kx2v"];
  let gcId = 41200;
  const at = (i, offsetSec) => new Date(tl.t(i).getTime() + offsetSec * 1000).toISOString();

  // Nền: request, sự kiện đổi giá, health check, pool HTTP client tới price-engine (phẳng: không rò).
  for (let i = 0; i < tl.points; i++) {
    const from = tl.iso(i);
    const to = tl.iso(i + 1);
    const v214 = phase(i).v === "2.14.0";
    for (const ts of lib.timesBetween(r, from, to, 2)) {
      const ms = Math.round((v214 ? r.between(4, 70) : r.between(3, 22)) + 600 * thrash(i) * r.next());
      add(ts, "INFO", "c.s.pricing.web.RequestLog", `GET /api/prices/${sku()}?currency=${cur()} 200 ${ms}ms`);
    }
    if (i % 10 === 3) {
      for (const ts of lib.timesBetween(r, from, to, 1)) add(ts, "INFO", "c.s.pricing.events.PriceChangedListener", `price-changes.v1: PB-2026-12 rev 7, ${r.int(3, 40)} list prices changed (quotes refresh within ttl=60s)`, { thread: "kafka-consumer-price-changes-0", traceId: "" });
    }
    if (i % 4 === 1) {
      for (const ts of lib.timesBetween(r, from, to, 1)) add(ts, "DEBUG", "o.s.b.a.health.HealthEndpoint", "GET /actuator/health 200 (diskSpace: UP, kafka: UP, priceEngine: UP)", { thread: "http-nio-8081-exec-1", traceId: "" });
    }
    if (i % 10 === 6) {
      const leased = Math.round(v214 ? r.between(30, 44) : r.between(3, 8));
      for (const ts of lib.timesBetween(r, from, to, 1)) add(ts, "DEBUG", "o.a.h.c5.http.impl.io.PoolingHttpClientConnectionManager", `price-engine route: leased ${leased}, available ${50 - leased}, pending 0, max 50`, { thread: "pool-stats", traceId: "" });
    }
    if (i % 26 === 9) {
      for (const ts of lib.timesBetween(r, from, to, 1)) add(ts, "WARN", "c.s.pricing.stock.StockBadgeClient", `Stock badge lookup timed out after 150ms, hiding badge (sku=${sku()})`);
    }
    // GC log của pod 2xkq (G1, unified logging), khoảng 2 dòng mỗi 30 s; nhiều hơn khi heap gần đầy.
    const old = oldGen(i);
    const th = thrash(i);
    if (th < 0.15) {
      for (const ts of lib.timesBetween(r, from, to, 2)) {
        const before = Math.round(old + r.between(250, 380));
        add(ts, "INFO", "jvm.gc", `[pricing-service-7c9f8d-2xkq] GC(${gcId++}) Pause Young (Normal) (G1 Evacuation Pause) ${before}M->${Math.round(old + r.between(4, 18))}M(${XMX}M) ${r.between(6, 19).toFixed(3)}ms`, { thread: "GC Thread#0", traceId: "" });
      }
      if (th > 0.02 && i % 3 === 0) {
        add(at(i, r.int(1, 28)), "INFO", "jvm.gc", `[pricing-service-7c9f8d-2xkq] GC(${gcId++}) Pause Young (Concurrent Start) (G1 Humongous Allocation) ${Math.round(old + 120)}M->${Math.round(old + 6)}M(${XMX}M) ${r.between(14, 31).toFixed(3)}ms`, { thread: "GC Thread#0", traceId: "" });
      }
    } else {
      const n = th > 0.6 ? 4 : 2;
      for (const ts of lib.timesBetween(r, from, to, n)) {
        const before = Math.min(XMX - 1, Math.round(old + r.between(20, 60)));
        add(ts, "INFO", "jvm.gc", `[pricing-service-7c9f8d-2xkq] GC(${gcId++}) Pause Full (G1 Compaction Pause) ${before}M->${Math.round(old)}M(${XMX}M) ${r.between(900, 1300 + 1600 * th).toFixed(3)}ms`, { thread: "VM Thread", traceId: "" });
      }
      if (th > 0.4) {
        add(at(i, r.int(1, 28)), "WARN", "jvm.gc", `[pricing-service-7c9f8d-2xkq] GC(${gcId++}) To-space exhausted; Pause Young (Normal) (G1 Evacuation Pause) ${XMX - 2}M->${Math.round(old + 30)}M(${XMX}M) ${r.between(180, 420).toFixed(3)}ms`, { thread: "GC Thread#0", traceId: "" });
      }
    }
    // price-engine chậm vì bị gọi nhiều gấp 13 lần (hệ quả, không phải nguyên nhân).
    if (v214 && phase(i).min > 3 && i % 2 === 0) {
      for (const ts of lib.timesBetween(r, from, to, 1)) add(ts, "WARN", "c.s.pricing.engine.PriceEngineClient", `Slow call POST http://price-engine:8080/v1/quote took ${r.int(104, 168)}ms (threshold 100ms) sku=${sku()}`);
    }
    if (th > 0.5) {
      for (const ts of lib.timesBetween(r, from, to, 1)) add(ts, "ERROR", "o.a.c.c.C.[.[.[/].[dispatcherServlet]", `GET /api/prices/${sku()} 503: request timed out after 2000ms in queue (pod pricing-service-${r.pick(podNames)})`);
    }
  }

  // Hai đợt OOM: 4 pod chết vì OutOfMemoryError (ExitOnOutOfMemoryError, exit 3), 2 pod bị kernel OOMKilled (137).
  const oomStacks = [
    [
      "java.lang.OutOfMemoryError: Java heap space",
      "\tat java.base/java.util.concurrent.ConcurrentHashMap.transfer(ConcurrentHashMap.java:2464)",
      "\tat java.base/java.util.concurrent.ConcurrentHashMap.addCount(ConcurrentHashMap.java:2390)",
      "\tat java.base/java.util.concurrent.ConcurrentHashMap.putVal(ConcurrentHashMap.java:1090)",
      "\tat java.base/java.util.concurrent.ConcurrentHashMap.put(ConcurrentHashMap.java:1017)",
      "\tat com.shop.pricing.PriceService.quote(PriceService.java:59)",
      "\tat com.shop.pricing.web.PriceController.get(PriceController.java:29)",
      "\tat java.base/jdk.internal.reflect.DirectMethodHandleAccessor.invoke(DirectMethodHandleAccessor.java:103)",
      "\tat org.springframework.web.method.support.InvocableHandlerMethod.doInvoke(InvocableHandlerMethod.java:255)",
      "\t... 48 common frames omitted",
    ].join("\n"),
    [
      "java.lang.OutOfMemoryError: Java heap space",
      "\tat java.base/java.lang.StringConcatHelper.newArray(StringConcatHelper.java:511)",
      "\tat java.base/java.lang.invoke.DirectMethodHandle$Holder.invokeStatic(DirectMethodHandle$Holder)",
      "\tat java.base/java.lang.invoke.LambdaForm$MH/0x00007f3c2c0b4c00.invoke(LambdaForm$MH)",
      "\tat java.base/java.lang.invoke.Invokers$Holder.linkToTargetMethod(Invokers$Holder)",
      "\tat com.shop.pricing.engine.PriceEngineClient.quote(PriceEngineClient.java:54)",
      "\tat com.shop.pricing.PriceService.quote(PriceService.java:58)",
      "\tat com.shop.pricing.web.PriceController.get(PriceController.java:29)",
      "\tat java.base/jdk.internal.reflect.DirectMethodHandleAccessor.invoke(DirectMethodHandleAccessor.java:103)",
      "\t... 49 common frames omitted",
    ].join("\n"),
  ];
  for (const [wave, base] of [[1, oom1], [2, oom2]]) {
    podNames.forEach((pod, n) => {
      const t0 = tl.t(base).getTime() + (n - 3) * 37_000 + r.int(-9, 9) * 1000;
      const iso = (s) => new Date(t0 + s * 1000).toISOString();
      if (n === 2 || n === 4) {
        add(iso(0), "WARN", "ops.kubelet", `pricing-service-${pod}: container pricing-service OOMKilled (exit code 137, memory limit 2Gi, RSS 2047Mi), restarting`, { thread: "kubelet", traceId: "" });
      } else {
        const tid = thread();
        add(iso(0), "ERROR", "o.a.c.c.C.[.[.[/].[dispatcherServlet]", `[pricing-service-${pod}] Servlet.service() for servlet [dispatcherServlet] threw exception`, { thread: tid, stack: oomStacks[(n + wave) % 2] });
        add(iso(0.2), "ERROR", "jvm", `[pricing-service-${pod}] java.lang.OutOfMemoryError: Java heap space. Dumping heap to /dumps/java_pid1.hprof ...`, { thread: tid, traceId: "" });
        add(iso(9.1), "INFO", "jvm", `[pricing-service-${pod}] Heap dump file created [${r.int(1588, 1612)}${r.int(100000, 999999)} bytes in ${r.between(8.1, 9.4).toFixed(3)} secs]`, { thread: tid, traceId: "" });
        add(iso(9.2), "ERROR", "jvm", `[pricing-service-${pod}] Terminating due to java.lang.OutOfMemoryError: Java heap space`, { thread: tid, traceId: "" });
        add(iso(10.5), "WARN", "ops.kubelet", `pricing-service-${pod}: container pricing-service exited (exit code 3, reason Error), restarting`, { thread: "kubelet", traceId: "" });
      }
      add(iso(31), "INFO", "c.s.pricing.PricingApplication", ((started, running) => `[pricing-service-${pod}] Started PricingApplication in ${started.toFixed(3)} seconds (process running for ${Math.max(running, started + 0.9).toFixed(3)})`)(r.between(14, 19), r.between(16, 21)), { thread: "main", traceId: "" });
    });
  }

  // Deploy, rollback (khởi động: dòng JVM, cho thấy cờ JVM mới đổi hôm qua: red herring).
  const startup = (iso, version) => {
    add(iso, "INFO", "jvm", "[pricing-service-7c9f8d-2xkq] Picked up JAVA_TOOL_OPTIONS: -XX:MaxRAMPercentage=75.0 -XX:+UseG1GC -XX:+HeapDumpOnOutOfMemoryError -XX:HeapDumpPath=/dumps -XX:+ExitOnOutOfMemoryError", { thread: "main", traceId: "" });
    add(iso.replace(/\.\d{3}Z$/, ".412Z"), "INFO", "c.s.pricing.PricingApplication", `[pricing-service-7c9f8d-2xkq] Starting PricingApplication v${version} using Java 21.0.5 with PID 1`, { thread: "main", traceId: "" });
  };
  ops("2026-12-03T05:11:02.000Z", "INFO", "ops.argocd", "pricing-service: sync started, image pricing-service:2.14.0 (PROMO-482 personalised promo prices), rolling update maxSurge 2");
  startup("2026-12-03T05:11:40.000Z", "2.14.0");
  ops("2026-12-03T05:13:05.000Z", "INFO", "ops.argocd", "pricing-service: sync succeeded, 6/6 pods ready on 2.14.0");
  ops("2026-12-03T05:56:00.000Z", "WARN", "ops.alertmanager", "FIRING PricingPodsRestarting severity=SEV2 restarts=6 in 10m (threshold 3), last reason: OutOfMemoryError / OOMKilled service=pricing-service");
  ops("2026-12-03T05:58:47.000Z", "INFO", "ops.pagerduty", "Incident INC-2457 acknowledged by on-call (pricing team)");
  ops("2026-12-03T06:02:10.000Z", "INFO", "ops.changelog", "pricing-service recent changes: 2026-12-02 16:20 platform-infra#1187 JAVA_TOOL_OPTIONS MaxRAMPercentage 80.0 → 75.0 for all JVM services (heap 1638 → 1536 MB); 2026-12-03 05:12 deploy v2.14.0 (PROMO-482)");
  ops("2026-12-03T06:05:30.000Z", "INFO", "ops.grafana", "pricing-service traffic 2 060 req/s vs 2 015 req/s same time last week (+2%); price-engine p99 92 ms (SLO 250 ms)");
  ops("2026-12-03T06:07:15.000Z", "INFO", "ops.grafana", "pricing-service-7c9f8d-2xkq on 2.13.4 (2026-12-02 16:30 → 2026-12-03 05:11, MaxRAMPercentage 75): old gen after GC flat 405–430 MB for 12 h");
  ops("2026-12-03T06:09:40.000Z", "INFO", "ops.diagnostics", "kubectl cp pricing-service-7c9f8d-2xkq:/dumps/java_pid1.hprof (1.6 GB, written 05:51 on OutOfMemoryError); opening in Eclipse MAT");
  ops("2026-12-03T06:24:12.000Z", "WARN", "ops.diagnostics", "MAT leak suspects for java_pid1.hprof (pricing-service-7c9f8d-2xkq, 2.14.0): one instance of java.util.concurrent.ConcurrentHashMap occupies 1.12 GB (73.4% of heap)", [
    "Dominator tree (retained heap):",
    "  1.12 GB  java.util.concurrent.ConcurrentHashMap  <- com.shop.pricing.PriceService.cache  (589 214 entries)",
    "    key   com.shop.pricing.PriceService$PriceKey(sku, currency, customerId): 452 870 distinct customerId, 21 406 distinct (sku, currency)",
    "    value com.shop.pricing.PriceService$CachedQuote -> com.shop.pricing.engine.PriceQuote (8 lines): avg retained 1.9 KB per entry",
    "    62.8% of CachedQuote have expiresAt before the dump time (expired, never removed)",
    "  41.3 MB  byte[] (G1 humongous, request buffers)",
    "   2.1 MB  org.apache.hc.client5.http.impl.io.PoolingHttpClientConnectionManager (50 connections)",
    "Class histogram: 9 412 loaded classes (same as 2.13.4); metaspace 142 MB is off-heap and flat",
  ].join("\n"));
  ops("2026-12-03T06:29:30.000Z", "INFO", "ops.slack", "#inc-2457: cache key has customerId since PROMO-482, ~450k customers × SKU, no eviction; proposal: roll back to 2.13.4 now (PROMO-482 prices off), fix forward tomorrow");
  ops("2026-12-03T06:38:05.000Z", "INFO", "ops.argocd", "pricing-service: rollback to image pricing-service:2.13.4 (kubectl argo rollouts undo), rolling update maxSurge 2");
  startup("2026-12-03T06:39:50.000Z", "2.13.4");
  ops("2026-12-03T06:41:40.000Z", "INFO", "ops.argocd", "pricing-service: 6/6 pods ready on 2.13.4");
  ops("2026-12-03T06:52:00.000Z", "INFO", "ops.alertmanager", "RESOLVED PricingPodsRestarting service=pricing-service");

  return { metrics, logs: { entries } };
}
