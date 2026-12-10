// duplicate-charge-retry: tối mở bán 12.12 (02/12, 20:04 giờ VN = 13:04 UTC) acquirer chậm dần, p99 khoảng 2,5 s.
// payment-service gọi POST /v1/charges với read timeout 2 s và retry 3 lần; Idempotency-Key là UUID sinh mới ở MỖI lần
// thử (chargeRequest() gọi bên trong callback của RetryTemplate). Khoảng 40% request timeout đã được capture, chỉ mất
// phản hồi → lần retry với key mới là một giao dịch trừ tiền mới. 13:44 ops tăng read timeout lên 5 s (giảm nhẹ: hết
// timeout nên hết trừ trùng), 13:52 acquirer hồi phục, 14:05 deploy bản sửa (key "pay-" + orderId), 14:15 trả timeout về 2 s.
// Dòng code trong stack khớp code/…/PaymentService.java (retry.execute dòng 37, lambda dòng 38),
// RetryTemplate.java (callback dòng 44), PaymentController.java (payments.pay dòng 26).
export default function ({ lib }) {
  const r = lib.rng(2412);
  const tl = lib.timeline({ start: "2026-12-02T12:20:00Z", stepSec: 30, points: 240 });
  const from = tl.index("2026-12-02T13:04:00Z");
  const mitigated = tl.index("2026-12-02T13:44:00Z");
  const to = tl.index("2026-12-02T13:52:00Z");
  // slow: acquirer chậm (13:04–13:52). dup: còn timeout ở phía mình nên còn trừ trùng (13:04–13:44).
  const slow = (i) => lib.window(i, from, to, 4, 2);
  const dup = (i) => lib.window(i, from, mitigated, 4, 1);
  const traffic = (i) => (34 + 5 * Math.min(1, i / 80) + 2 * Math.sin(i / 11)) * r.jitter(0.04);
  const timeoutPct = (i) => lib.lerp(0.02, 4.6, dup(i)) * r.jitter(0.1);

  const metrics = {
    start: tl.start,
    stepSec: tl.stepSec,
    alertAt: "2026-12-02T13:14:00Z",
    incident: { from: "2026-12-02T13:04:00Z", to: "2026-12-02T13:52:00Z" },
    panels: [
      {
        id: "acquirer-latency",
        title: { vi: "Acquirer POST /v1/charges, đo phía payment-service (read timeout 2 s)", en: "Acquirer POST /v1/charges, measured by payment-service (read timeout 2 s)" },
        unit: "ms",
        threshold: 2000,
        series: [
          lib.series("p50", "p50", tl.points, (i) => lib.lerp(185, 1120, slow(i)) * r.jitter(0.06), 0),
          // Trước 13:44 p99 bị chặn ở 2000 ms vì client bỏ cuộc ở read timeout; sau khi tăng timeout lên 5 s mới thấy 2,5 s thật.
          lib.series("p99", "p99", tl.points, (i) => {
            const real = lib.lerp(640, 2520, slow(i)) * r.jitter(0.05);
            return i >= from && i < mitigated ? Math.min(2001, real) : real;
          }, 0),
        ],
      },
      {
        id: "retries",
        title: { vi: "Lời gọi acquirer mỗi phút: timeout, retry, replay idempotent", en: "Acquirer calls per minute: timeouts, retries, idempotent replays" },
        unit: "per min",
        series: [
          lib.series("timeouts", "Read timed out", tl.points, (i) => (traffic(i) * 60 * timeoutPct(i)) / 100, 0),
          lib.series("retries", "Retrying charge attempt n/3", tl.points, (i) => (traffic(i) * 60 * (timeoutPct(i) + lib.lerp(0.05, 0.35, slow(i)))) / 100, 0),
          lib.series("replays", "Idempotent-Replayed: true", tl.points, () => 0, 0),
        ],
      },
      {
        id: "capture-ratio",
        title: { vi: "Số giao dịch capture trên mỗi đơn PAID (webhook charge.captured / đơn PAID)", en: "Captured charges per PAID order (charge.captured webhooks / PAID orders)" },
        unit: "ratio",
        threshold: 1.005,
        series: [lib.series("ratio", "captures per PAID order", tl.points, (i) => 1 + (timeoutPct(i) / 100) * 0.41 * 1.09 * r.jitter(0.12) + 0.0002 * r.next(), 3)],
      },
      {
        id: "errors",
        title: { vi: "Tỉ lệ lỗi POST /api/payments", en: "POST /api/payments error rate" },
        unit: "%",
        threshold: 1,
        series: [
          lib.series("504", "504 (no answer after 3 attempts)", tl.points, (i) => lib.lerp(0.01 + 0.02 * r.next(), 0.3 * r.jitter(0.2), dup(i)), 2),
          lib.series("502", "502 (acquirer 5xx after 3 attempts)", tl.points, (i) => lib.lerp(0.01 * r.next(), 0.04 * r.jitter(0.3), slow(i)), 2),
        ],
      },
      {
        id: "support",
        title: { vi: "Hỗ trợ khách hàng: phiếu \"trừ tiền hai lần\" và hoàn tiền (mỗi phút)", en: "Customer support: \"charged twice\" tickets and refunds (per minute)" },
        unit: "per min",
        series: [
          // Phiếu đến trễ khoảng 8 phút so với lúc trừ trùng (khách nhận SMS ngân hàng rồi mới gọi).
          lib.series("tickets", "tickets tagged double_charge", tl.points, (i) => (i < 16 ? 0 : lib.lerp(0.05 * r.next(), 9 * r.jitter(0.3), dup(i - 16))), 1),
          lib.series("refunds", "refunds issued", tl.points, (i) => (i >= tl.index("2026-12-02T14:12:00Z") ? 38 * r.jitter(0.15) : 0.1 * r.next()), 0),
        ],
      },
      {
        id: "traffic",
        title: { vi: "Lưu lượng POST /api/payments (cả 4 pod)", en: "POST /api/payments traffic (all 4 pods)" },
        unit: "req/s",
        series: [
          lib.series("rps", "requests/s", tl.points, traffic, 1),
          lib.series("resubmits", "resubmits of an already PAID order", tl.points, () => 0.2 * r.jitter(0.4), 2),
        ],
      },
    ],
  };

  const entries = [];
  const pod = () => `payment-service-6f8d-${r.pick(["k2xq", "m9wd", "p4tz", "v7rc"])}`;
  const thread = () => `http-nio-8080-exec-${r.int(1, 200)}`;
  const trace = () => r.hex(16);
  const uuid = () => `${r.hex(8)}-${r.hex(4)}-4${r.hex(3)}-${r.pick(["8", "9", "a", "b"])}${r.hex(3)}-${r.hex(12)}`;
  const charge = () => `ch_3Q${r.hex(4).toUpperCase()}${r.hex(10)}`;
  const order = () => `ord_${r.int(7_700_000, 7_799_999)}`;
  const amount = () => (r.int(15, 480) * 10_000).toLocaleString("en-US");
  const add = (ts, level, logger, message, extra = {}) =>
    entries.push({ ts, level, logger, thread: extra.thread ?? thread(), message, traceId: extra.traceId ?? trace(), ...(extra.stack ? { stack: extra.stack } : {}) });
  const plus = (iso, ms) => new Date(Date.parse(iso) + ms).toISOString();
  const URL = "https://api.acquirer.example/v1/charges";

  const timeoutStack = [
    `org.springframework.web.client.ResourceAccessException: I/O error on POST request for "${URL}": Read timed out`,
    "\tat org.springframework.web.client.RestTemplate.createResourceAccessException(RestTemplate.java:926)",
    "\tat org.springframework.web.client.RestTemplate.doExecute(RestTemplate.java:906)",
    "\tat org.springframework.web.client.RestTemplate.exchange(RestTemplate.java:741)",
    "\tat com.pay.infra.acquirer.AcquirerHttpClient.charge(AcquirerHttpClient.java:71)",
    "\tat com.pay.payment.PaymentService.lambda$pay$0(PaymentService.java:38)",
    "\tat com.pay.infra.retry.RetryTemplate.execute(RetryTemplate.java:44)",
    "\tat com.pay.payment.PaymentService.pay(PaymentService.java:37)",
    "\tat com.pay.payment.PaymentController.post(PaymentController.java:26)",
    "\tat java.base/jdk.internal.reflect.DirectMethodHandleAccessor.invoke(DirectMethodHandleAccessor.java:103)",
    "Caused by: java.net.SocketTimeoutException: Read timed out",
    "\tat java.base/sun.nio.ch.NioSocketImpl.timedRead(NioSocketImpl.java:278)",
    "\tat java.base/sun.nio.ch.NioSocketImpl.implRead(NioSocketImpl.java:304)",
    "\tat java.base/sun.nio.ch.NioSocketImpl.read(NioSocketImpl.java:346)",
    "\tat java.base/java.net.Socket$SocketInputStream.read(Socket.java:1099)",
    "\tat java.base/sun.security.ssl.SSLSocketInputRecord.read(SSLSocketInputRecord.java:489)",
    "\tat org.apache.hc.core5.http.impl.io.SessionInputBufferImpl.fillBuffer(SessionInputBufferImpl.java:149)",
    "\tat org.apache.hc.core5.http.impl.io.DefaultBHttpClientConnection.receiveResponseHeader(DefaultBHttpClientConnection.java:338)",
    "\tat org.springframework.http.client.HttpComponentsClientHttpRequest.executeInternal(HttpComponentsClientHttpRequest.java:95)",
    "\t... 9 common frames omitted",
  ].join("\n");

  // Nền: thanh toán bình thường, webhook, Kafka producer, health check, job dọn dẹp (nhiễu).
  for (let i = 0; i < tl.points; i++) {
    const at = tl.iso(i);
    const next = tl.iso(i + 1);
    const s = slow(i);
    for (const ts of lib.timesBetween(r, at, next, 1)) {
      const id = order();
      const ch = charge();
      const tr = trace();
      const ms = Math.round(lib.lerp(r.between(160, 420), r.between(700, 1900), s));
      add(ts, "INFO", "c.p.payment.PaymentController", `POST /api/payments 200 ${ms + 14}ms order=${id} charge=${ch}`, { traceId: tr });
      if (r.chance(0.25)) {
        add(plus(ts, r.int(150, 900)), "INFO", "c.p.acquirer.webhook.AcquirerWebhookController", `Webhook charge.captured ${ch} reference=${id} matched (order PAID)`, { traceId: trace() });
      }
    }
    if (r.chance(0.2)) {
      for (const ts of lib.timesBetween(r, at, next, 1)) add(ts, "INFO", "c.p.payment.PaymentEventsPublisher", `Published PaymentSucceeded order=${order()} topic=payments.v1`, { thread: "kafka-producer-network-thread | payment-1" });
    }
    if (i % 8 === 0) {
      for (const ts of lib.timesBetween(r, at, next, 1)) add(ts, "DEBUG", "o.s.b.a.health.HealthEndpoint", "GET /actuator/health 200 (db: UP, diskSpace: UP)", { thread: "http-nio-8081-exec-1", traceId: "" });
    }
    if (i % 10 === 3) {
      // Lượt gửi lại của khách vẫn ở mức thường ngày và bị chặn vì đơn đã PAID (đối chứng cho giả thuyết "khách bấm hai lần").
      for (const ts of lib.timesBetween(r, at, next, 1)) add(ts, "INFO", "c.p.payment.PaymentController", `POST /api/payments 200 6ms order=${order()} (already PAID, resubmit ignored)`);
    }
    if (i % 20 === 9) {
      for (const ts of lib.timesBetween(r, at, next, 1)) add(ts, "INFO", "c.p.payment.PendingPaymentSweeper", `Pending payments older than 15m: ${r.int(0, 3)} (reconciliation will query the acquirer by reference)`, { thread: "scheduling-1", traceId: "" });
    }
    if (i % 26 === 5) {
      for (const ts of lib.timesBetween(r, at, next, 1)) add(ts, "WARN", "c.p.fraud.RiskScoreClient", `Risk score timed out after 150ms, using default score (customer=cus_${r.int(10000, 99999)})`);
    }
    if (i % 6 === 1) {
      for (const ts of lib.timesBetween(r, at, next, 1)) {
        add(ts, "INFO", "c.p.payment.PaymentController", `POST /api/payments 402 ${Math.round(lib.lerp(r.between(150, 350), r.between(600, 1500), s))}ms order=${order()} code=${r.pick(["card_declined", "insufficient_funds", "card_declined", "expired_card"])}`);
      }
    }
  }

  // Một đơn bị trừ trùng, đầy đủ trong một traceId: timeout lần 1 (đã capture), retry với key MỚI, capture lần 2.
  const duplicate = (ts, attempts, withStack) => {
    const id = order();
    const tr = trace();
    const th = thread();
    const amt = amount();
    const charges = [];
    let t = ts;
    for (let a = 1; a <= attempts; a++) {
      const key = uuid();
      const ch = charge();
      charges.push({ ch, key });
      add(t, "DEBUG", "c.p.infra.acquirer.AcquirerHttpClient", `POST ${URL} order=${id} amount=${amt} VND Idempotency-Key=${key} (attempt ${a}/3)`, { thread: th, traceId: tr });
      if (a < attempts) {
        t = plus(t, 2000 + r.int(0, 4));
        add(t, "WARN", "c.p.infra.acquirer.AcquirerHttpClient", `POST ${URL} failed after ${2000 + r.int(1, 4)}ms order=${id} Idempotency-Key=${key}: I/O error on POST request for "${URL}": Read timed out`, { thread: th, traceId: tr, ...(withStack && a === 1 ? { stack: timeoutStack } : {}) });
        const backoff = a === 1 ? 200 : 400;
        add(plus(t, 1), "WARN", "c.p.infra.retry.RetryTemplate", `Retrying charge for order ${id} attempt ${a + 1}/3 after ResourceAccessException: Read timed out (backoff ${backoff}ms)`, { thread: th, traceId: tr });
        t = plus(t, backoff + 2);
      } else {
        const ms = r.int(780, 1650);
        t = plus(t, ms);
        add(t, "INFO", "c.p.infra.acquirer.AcquirerHttpClient", `POST ${URL} 201 Created in ${ms}ms order=${id} charge=${ch} Idempotency-Key=${key} Idempotent-Replayed=false`, { thread: th, traceId: tr });
        add(plus(t, 3), "INFO", "c.p.payment.PaymentController", `POST /api/payments 200 ${Math.round((Date.parse(t) - Date.parse(ts)) + r.int(20, 40))}ms order=${id} charge=${ch}`, { thread: th, traceId: tr });
      }
    }
    // Webhook từ acquirer: mỗi lần thử bị timeout thật ra đã capture.
    const paid = charges[charges.length - 1].ch;
    charges.forEach(({ ch, key }, n) => {
      const wts = plus(t, 300 + n * 500 + r.int(50, 250));
      const wt = { thread: `http-nio-8080-exec-${r.int(1, 200)}`, traceId: trace() };
      if (ch === paid) {
        add(wts, "INFO", "c.p.acquirer.webhook.AcquirerWebhookController", `Webhook charge.captured ${ch} reference=${id} amount=${amt} VND idempotency_key=${key} matched (order PAID)`, wt);
      } else {
        add(wts, "WARN", "c.p.acquirer.webhook.AcquirerWebhookController", `Webhook charge.captured ${ch} reference=${id} amount=${amt} VND idempotency_key=${key} does not match order charge ${paid}: unmatched capture queued for reconciliation`, wt);
      }
    });
    return id;
  };

  // Request bị timeout nhưng chưa tới acquirer (không có webhook) và 503: retry đúng, chỉ một capture. Cho thấy retry vẫn cần.
  const healthyRetry = (ts, kind) => {
    const id = order();
    const tr = trace();
    const th = thread();
    const k1 = uuid();
    const k2 = uuid();
    const ch = charge();
    add(ts, "DEBUG", "c.p.infra.acquirer.AcquirerHttpClient", `POST ${URL} order=${id} amount=${amount()} VND Idempotency-Key=${k1} (attempt 1/3)`, { thread: th, traceId: tr });
    if (kind === "503") {
      const t1 = plus(ts, r.int(40, 120));
      add(t1, "WARN", "c.p.infra.acquirer.AcquirerHttpClient", `POST ${URL} 503 Service Unavailable order=${id} Idempotency-Key=${k1}`, { thread: th, traceId: tr });
      add(plus(t1, 1), "WARN", "c.p.infra.retry.RetryTemplate", `Retrying charge for order ${id} attempt 2/3 after HttpServerErrorException: 503 Service Unavailable (backoff 200ms)`, { thread: th, traceId: tr });
    } else {
      const t1 = plus(ts, 2000 + r.int(1, 4));
      add(t1, "WARN", "c.p.infra.acquirer.AcquirerHttpClient", `POST ${URL} failed after ${2000 + r.int(1, 4)}ms order=${id} Idempotency-Key=${k1}: I/O error on POST request for "${URL}": Read timed out`, { thread: th, traceId: tr });
      add(plus(t1, 1), "WARN", "c.p.infra.retry.RetryTemplate", `Retrying charge for order ${id} attempt 2/3 after ResourceAccessException: Read timed out (backoff 200ms)`, { thread: th, traceId: tr });
    }
    const t2 = plus(ts, kind === "503" ? 400 : 2400);
    add(t2, "DEBUG", "c.p.infra.acquirer.AcquirerHttpClient", `POST ${URL} order=${id} Idempotency-Key=${k2} (attempt 2/3)`, { thread: th, traceId: tr });
    const ms = r.int(700, 1500);
    add(plus(t2, ms), "INFO", "c.p.infra.acquirer.AcquirerHttpClient", `POST ${URL} 201 Created in ${ms}ms order=${id} charge=${ch} Idempotency-Key=${k2} Idempotent-Replayed=false`, { thread: th, traceId: tr });
    add(plus(t2, ms + 4), "INFO", "c.p.payment.PaymentController", `POST /api/payments 200 ${(kind === "503" ? 400 : 2400) + ms + 9}ms order=${id} charge=${ch}`, { thread: th, traceId: tr });
  };

  // Ba lần đều timeout (đã capture ở lần 1) → 504; order-service gọi lại sau 1 s → thêm một capture nữa.
  const exhausted = (ts) => {
    const id = order();
    const tr = trace();
    const th = thread();
    let t = ts;
    for (let a = 1; a <= 3; a++) {
      const key = uuid();
      add(t, "DEBUG", "c.p.infra.acquirer.AcquirerHttpClient", `POST ${URL} order=${id} Idempotency-Key=${key} (attempt ${a}/3)`, { thread: th, traceId: tr });
      t = plus(t, 2001 + r.int(0, 3));
      add(t, "WARN", "c.p.infra.acquirer.AcquirerHttpClient", `POST ${URL} failed after ${2001 + r.int(0, 3)}ms order=${id} Idempotency-Key=${key}: I/O error on POST request for "${URL}": Read timed out`, { thread: th, traceId: tr });
      if (a < 3) {
        add(plus(t, 1), "WARN", "c.p.infra.retry.RetryTemplate", `Retrying charge for order ${id} attempt ${a + 1}/3 after ResourceAccessException: Read timed out (backoff ${a * 200}ms)`, { thread: th, traceId: tr });
        t = plus(t, a * 200 + 2);
      }
    }
    add(plus(t, 2), "ERROR", "c.p.payment.PaymentController", `POST /api/payments 504 ${Date.parse(t) - Date.parse(ts) + 6}ms order=${id}: I/O error on POST request for "${URL}": Read timed out (3/3 attempts)`, { thread: th, traceId: tr });
    add(plus(t, 1010), "INFO", "c.p.payment.PaymentController", `POST /api/payments 200 ${r.int(900, 1700)}ms order=${id} charge=${charge()} (caller order-service, retry 1/1 after 504)`, { traceId: trace() });
  };

  const dupOrders = [];
  for (let i = from; i <= to + 1; i++) {
    const at = tl.iso(i);
    const next = tl.iso(i + 1);
    const d = dup(i);
    if (d > 0.3 && (i - from) % 2 === 0) {
      lib.timesBetween(r, at, next, 1).forEach((ts) => {
        dupOrders.push(duplicate(ts, r.chance(0.1) ? 3 : 2, (i - from) % 12 === 0));
      });
      if ((i - from) % 8 === 0) for (const ts of lib.timesBetween(r, at, next, 1)) healthyRetry(ts, r.chance(0.3) ? "503" : "lost");
      if ((i - from) % 10 === 4) for (const ts of lib.timesBetween(r, at, next, 1)) exhausted(ts);
    }
    if (slow(i) > 0.5 && i % 2 === 1) {
      for (const ts of lib.timesBetween(r, at, next, 1)) {
        add(ts, "WARN", "c.p.infra.acquirer.AcquirerHttpClient", `Slow call POST ${URL} took ${Math.round(lib.lerp(1100, 1950, r.next()))}ms (threshold 1000ms) order=${order()}`);
      }
    }
  }

  // Phiếu hỗ trợ (trễ vài phút so với lúc trừ trùng), lấy đúng những đơn bị trừ trùng ở trên.
  const ticketsFrom = Date.parse("2026-12-02T13:11:00Z");
  const ticketsTo = Date.parse("2026-12-02T14:20:00Z");
  dupOrders.forEach((id, n) => {
    if (n % 2 !== 0) return;
    const ts = new Date(Math.min(ticketsTo - 1000, ticketsFrom + n * 95_000 + r.int(0, 40_000))).toISOString();
    const text = r.pick([
      "I was charged twice for one order",
      "Bank SMS shows two payments for the same order",
      "Charged 2 times, please refund one",
      "Double charge on my card for this order",
    ]);
    add(ts, "INFO", "ops.zendesk", `Ticket #${48000 + n} tag=double_charge order=${id} channel=${r.pick(["hotline", "chat", "email"])}: "${text}"`, { thread: "ops", traceId: "" });
  });

  // Mốc của on-call (khớp timeline trong postmortem).
  const ops = (ts, level, logger, message) => add(ts, level, logger, message, { thread: "ops", traceId: "" });
  ops("2026-12-02T13:00:00.000Z", "INFO", "ops.deploy", "12.12 pre-sale campaign live (push notification sent to 1.2M users)");
  ops("2026-12-02T13:14:00.000Z", "ERROR", "ops.alertmanager", "FIRING PaymentsCapturedPerPaidOrderHigh severity=SEV1 ratio=1.021 (threshold 1.005 for 5m) service=payment-service");
  ops("2026-12-02T13:15:20.000Z", "INFO", "ops.kafka", "Consumer group notification-service rebalanced (member notification-service-2 left after OOM), lag 1,204 → 0 in 41s");
  ops("2026-12-02T13:16:30.000Z", "INFO", "ops.pagerduty", "Incident INC-2412 acknowledged by on-call (payments team)");
  ops("2026-12-02T13:19:10.000Z", "INFO", "ops.acquirer-dashboard", "Acquirer merchant dashboard: Idempotent-Replayed responses last 60m = 0; charges with a reference seen under 2+ distinct Idempotency-Keys = 412");
  ops("2026-12-02T13:24:45.000Z", "INFO", "ops.statuspage", "Acquirer status: \"Degraded performance on card authorisations\" (investigating since 13:03 UTC)");
  ops("2026-12-02T13:29:00.000Z", "INFO", "ops.tempo", "Trace search: 100% of orders with 2+ captures have exactly 1 POST /api/payments; each contains \"Read timed out\" followed by \"Retrying charge\" with a new Idempotency-Key");
  ops("2026-12-02T13:44:00.000Z", "WARN", "ops.config", "payment-service: acquirer.read-timeout 2s → 5s (config refresh, mitigation for INC-2412; rollback after the fix)");
  ops("2026-12-02T13:50:10.000Z", "INFO", "ops.alertmanager", "RESOLVED PaymentsCapturedPerPaidOrderHigh service=payment-service");
  ops("2026-12-02T13:52:30.000Z", "INFO", "ops.statuspage", "Acquirer status: resolved, latency back to normal");
  ops("2026-12-02T14:05:00.000Z", "INFO", "ops.deploy", "payment-service 2026.12.2-hotfix1 rolled out (4/4 pods): Idempotency-Key derived from the order (pay-<orderId>)");
  ops("2026-12-02T14:10:00.000Z", "WARN", "ops.reconciliation", "Duplicate captures 13:00–14:00 UTC: 1,684 orders (1,531 charged twice, 153 three times), 2,104,880,000 VND; backfill of the last 30 days: 214 more orders, every one with \"Read timed out\" in the same trace");
  ops("2026-12-02T14:12:00.000Z", "INFO", "ops.refunds", "Refund batch started for unmatched captures (1,684 orders, 1,837 charges), customers notified by email");
  ops("2026-12-02T14:15:00.000Z", "INFO", "ops.config", "payment-service: acquirer.read-timeout 5s → 2s (rollback of the mitigation)");

  return { metrics, logs: { entries } };
}
