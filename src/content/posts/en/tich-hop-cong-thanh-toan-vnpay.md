---
title: "Integrating a VNPay-style payment gateway: redirect, signatures and IPN"
description: "The full redirect payment flow from step 1 to 9.2.3: the parties and how far to trust each, payment attempts and state machines, signing the URL with HMAC-SHA512 and the usual checksum bugs, an idempotent IPN handler with its reply codes, the return URL, and security."
date: 2026-11-18
area: system-design
level: senior
kind: practice
series: backend-advanced
tags: [payment-gateway, vnpay, payment-ipn, hmac-signature, state-machine]
---

> **Payment gateway integration** series: **1. Redirect, signatures and IPN** · [2. Late IPNs, reconciliation and failure modes](/en/posts/thanh-toan-ipn-muon-va-doi-soat)

Most payment bugs live **around** the API call: the customer closes the tab halfway, the gateway calls back three times, the amount is off by 100× because someone forgot the unit. This post walks the full VNPay-style redirect flow (MoMo, ZaloPay, OnePay and Stripe Checkout share the pattern), steps 1 to 9.2.3. [Part 2](/en/posts/thanh-toan-ipn-muon-va-doi-soat) covers operations: late IPNs, reconciliation, sandbox and failure modes.

:::summary
- The **IPN** (the gateway calling our server directly, signed) is the source of truth; the **return URL** is display only.
- Each **payment attempt** is its own `payment` row with its own `txn_ref`; at most one `PENDING` per booking.
- Signing: sort parameters by name, join `name=encoded_value` with `&`, HMAC-SHA512 with the hash secret.
- The backend computes the amount; `vnp_Amount` = VND × 100.
- IPN handler: store raw → signature → order → amount → status → update; `00` once recorded, `99` to make the gateway resend.
- `UPDATE ... WHERE status IN (...)` makes the handler idempotent; slow work (ticketing, email) goes through an outbox.
- #1 trap: "invalid checksum" usually means **a different string was signed** (space as `+` vs `%20`), not a wrong key.

**Picture it:** the return URL is the customer saying "I paid"; the IPN is a stamped bank statement. Only book what the statement says.
:::

::::sheet
### IPN and the return URL
After the customer pays there are two parallel paths, **with no ordering**. The **IPN** (the gateway calling your server, signed) is the source of truth; the **return URL** is for display only.

```mermaid
flowchart TD
  A["Backend prices and signs URL"] --> B["Customer pays on gateway page"]
  B --> C["IPN: gateway calls backend"]
  B --> D["Return URL: browser comes back"]
  C --> E["Update the DB"]
  D --> F["Frontend asks for status"]
  E -.-> F
```

### Bookings and payment attempts
A booking has many **payment attempts**, each a `payment` row with its own `txn_ref`. A **partial unique index** keeps at most one `PENDING` attempt.

```sql
CREATE UNIQUE INDEX payment_one_pending_idx
  ON payment (booking_id)
  WHERE status = 'PENDING';
-- EXPIRED → SUCCEEDED: a late IPN,
-- real money was taken, so record it
```

### Signing the payment URL
**HMAC-SHA512** uses a hash secret only you and the gateway know; change the amount in the URL and the signature breaks. The amount comes from the DB, not the request.

- Sort parameters by name, drop empty ones
- Join `name=encoded_value` with `&`, then HMAC
- `vnp_Amount` = VND × 100: 6,820,000 VND is `682000000`
- Compare signatures with `MessageDigest.isEqual`

### The IPN handler
Check in a fixed order, change state in one transaction, then return an **RspCode** so the gateway knows whether to resend.

| Check | Code if it fails |
| --- | --- |
| Signature | `97` |
| Order by `vnp_TxnRef` | `01` |
| Amount | `04` |
| Already settled / recorded | `02` / `00` |

### Idempotent and fast
The gateway resends the IPN on errors or slow replies. `UPDATE ... WHERE status IN (...)` makes the handler **idempotent**; slow work goes through an **outbox**.

- Store the raw callback in its own transaction
- Record failures too, and reply `00`
- System errors reply `99` so the gateway resends
- Tickets, email: a worker reads the outbox after commit

### Remember
- "Paid" (day T) is not "money arrived" (T+1).
- Success needs both `ResponseCode` and `TransactionStatus` at `00`.
- URL expires in 15 minutes, seat hold lasts 20.
- Redirecting to the gateway page shrinks your PCI DSS scope.
### Interview points
- IPN vs return URL? → The IPN is signed and is the source of truth.
- Why a separate `payment` table? → One booking, many attempts, each with its own reference.
- Send email inside the IPN handler? → No; write an outbox row, a worker sends it.
### Common mistakes
- Settling status from `vnp_ResponseCode=00` on the return URL.
- "Invalid checksum" because spaces became `+` instead of `%20`.
- Forgetting × 100: the customer pays 68,200 VND for a 6.8M ticket.
::::

The `vnp_*` parameters follow VNPay's docs, version 2.1.0; always check the current docs the gateway gives you.

## 1. The parties and the flow from 1 to 9.2.3

**Key idea:** the backend trusts only the amount it computed itself (steps 2–4) and the signed IPN (step 9.1); anything through the browser can be edited or may never arrive.

```mermaid
sequenceDiagram
    actor U as Customer
    participant FE as Frontend
    participant BE as Backend
    participant DB as Database
    participant PF as Gateway page (PGW FE)
    participant PB as Gateway backend (PGW BE)
    participant BK as Bank
    U->>FE: 1. Book
    FE->>BE: 2. Checkout
    BE->>DB: 3. Save booking PENDING_PAYMENT and payment PENDING
    BE-->>FE: 4. Signed payment URL
    FE->>PF: 5. Redirect to the gateway page
    U->>PF: 6. Enter card or wallet details
    PF->>BK: 7. Authenticate (OTP)
    BK-->>PB: 8. Charge result
    PB->>BE: 9.1.1 Server-to-server IPN
    BE->>DB: 9.1.2 Verify, update status
    BE-->>PB: reply code
    PB-->>PF: 9.2.1 Result
    PF->>FE: 9.2.2 Redirect to the return URL
    FE->>BE: 9.2.3 Ask for the booking status
    BE-->>FE: status from the DB
```

| Step | Who | How far to trust it |
| --- | --- | --- |
| 2–4 | The backend computes the amount, creates records, signs the URL | The amount never comes from the client |
| 5–8 | The customer and the gateway | The customer can drop out anywhere |
| 9.1 | The gateway calls our backend directly (IPN) | **The source of truth**: signed, resent until it gets a valid reply |
| 9.2 | The browser returns to the return URL | Display only; editable, may never arrive |

9.1 and 9.2 run in parallel with **no ordering**: at 9.2.3 the frontend asks the backend and accepts "processing".

:::pitfall[Updating payment status from the return URL's parameters]{level=mid}
The user can edit `vnp_ResponseCode=00`, or close the tab so the request never arrives: fraud plus missed paid orders. Status is updated by the IPN and the transaction-query job.
:::

**"Paid" is not "money received":** a successful IPN on day T, settlement on T+1; the ledger and revenue reports must keep the two events apart.

```mermaid
flowchart LR
    K[Customer account] -->|"Day T: transfer"| G[Gateway account at customer's bank]
    G -->|reports result| P[Payment gateway]
    P -->|IPN| M[Merchant backend]
    P -->|"Day T+1: settlement minus fees"| A[Merchant bank account]
```

::::deep[Context, reading list and the money flow]
- Read first: [Idempotency part 2](/en/posts/idempotency-kafka-va-ipn-thanh-toan) (a minimal IPN handler) and the [encoding, hashing and signatures post](/en/posts/ma-hoa-hash-va-chu-ky-so) (HMAC basics). The example is the booking from the [airline booking database series](/en/posts/thiet-ke-database-dat-ve-may-bay), and it applies unchanged to orders.
- Choosing a gateway (the order of security, reliability, performance, complexity; criteria, fees, the current PCI DSS) and timeouts, retries, circuit breakers and webhooks are in the [Third-party integration](/en/posts/tich-hop-api-ben-thu-ba) series.
- Estimating and slicing this very feature (vertical slices, a spike, "4–6 weeks, 80% done by week 5") is the worked example in the [estimating and breaking down work post](/en/posts/uoc-luong-va-chia-viec).
- Specs change; the current docs come from the gateway when you register as a merchant. The signing code was run with JDK 21, the SQL on PostgreSQL 16.
- Seven parties take part. The return URL can arrive a few seconds before the IPN, so never infer the result from URL parameters.
- Even with signature checks on the return URL, an attacker can replay another order's successful URL unless you check the order id and amount. The return URL only brings the user to a result page and triggers the frontend to ask the backend.
- Day T: money moves from the customer's account into the gateway's account at the customer's bank; the gateway reports the result (the IPN). Day T+1: the gateway transfers the actual money, minus fees, into the merchant's bank account. The gateway reconciles with both banks along the way ([part 2](/en/posts/thanh-toan-ipn-muon-va-doi-soat)).
::::

## 2. The data model: booking and payment attempt

**Key idea:** don't bolt `payment_status` onto the booking; each **payment attempt** is its own `payment` row with its own reference.

```sql
CREATE TABLE payment (
  payment_id     bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  booking_id     bigint      NOT NULL REFERENCES booking,
  txn_ref        text        NOT NULL UNIQUE,          -- vnp_TxnRef: one per attempt
  gateway        text        NOT NULL DEFAULT 'VNPAY',
  amount         bigint      NOT NULL CHECK (amount > 0),   -- VND, not multiplied by 100
  status         text        NOT NULL DEFAULT 'PENDING'
                 CHECK (status IN ('PENDING', 'SUCCEEDED', 'FAILED', 'EXPIRED', 'REFUND_PENDING', 'REFUNDED')),
  pay_url        text        NOT NULL,
  expires_at     timestamptz NOT NULL,                 -- matches vnp_ExpireDate
  gateway_txn_no text,                                 -- vnp_TransactionNo
  response_code  text,
  bank_code      text,
  paid_at        timestamptz,
  created_at     timestamptz NOT NULL DEFAULT now(),
  updated_at     timestamptz NOT NULL DEFAULT now(),
  UNIQUE (gateway, gateway_txn_no)
);
-- At most one open attempt per booking
CREATE UNIQUE INDEX payment_one_pending_idx ON payment (booking_id) WHERE status = 'PENDING';
CREATE INDEX payment_pending_expiry_idx ON payment (expires_at) WHERE status = 'PENDING';

-- Store every callback verbatim before processing: for debugging and reconciliation
CREATE TABLE gateway_callback (
  callback_id  bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  gateway      text        NOT NULL,
  channel      text        NOT NULL CHECK (channel IN ('IPN', 'RETURN', 'QUERY')),
  txn_ref      text,
  payload      jsonb       NOT NULL,
  signature_ok boolean     NOT NULL,
  reply_code   text,
  received_at  timestamptz NOT NULL DEFAULT now()
);
```

Two state machines run side by side. The booking:

```mermaid
stateDiagram-v2
    [*] --> PENDING_PAYMENT
    PENDING_PAYMENT --> PAID: payment SUCCEEDED
    PENDING_PAYMENT --> EXPIRED: expired, no open payment left
    PENDING_PAYMENT --> CANCELLED: customer cancels
    PAID --> TICKETED: tickets issued
    TICKETED --> CANCELLED: cancel and refund
```

The payment (one attempt):

```mermaid
stateDiagram-v2
    [*] --> PENDING
    PENDING --> SUCCEEDED: IPN or query reports success
    PENDING --> FAILED: IPN or query reports failure
    PENDING --> EXPIRED: past deadline, query confirms unpaid
    EXPIRED --> SUCCEEDED: late IPN
    SUCCEEDED --> REFUND_PENDING: booking can no longer be honoured
    REFUND_PENDING --> REFUNDED: gateway confirms refund
```

The `EXPIRED → SUCCEEDED` edge: if real money was taken, record it, even though the attempt had expired ([part 2](/en/posts/thanh-toan-ipn-muon-va-doi-soat)).

:::tradeoff[One txn_ref per booking or one txn_ref per attempt]{level=senior}
| Option | Gain | Cost |
| --- | --- | --- |
| Booking code as `vnp_TxnRef` | Simple, easy to look up on the gateway | The gateway won't accept a used reference: a failed first attempt can't be retried |
| One `txn_ref` per attempt (`PAY-<booking>-<n>`) | Free retries, each callback matches one row | Two attempts both succeeding (two tabs): the second becomes `REFUND_PENDING` |
:::

::::deep[Attempts, the partial unique index and the bounded context]
- Examples of several attempts: the card is declined and the customer tries a wallet, or the URL expires and they click pay again. The `gateway_callback` table stores every callback verbatim for debugging and reconciliation.
- A state machine is a list of states and the allowed transitions. The `EXPIRED → SUCCEEDED` edge is the source of the late-IPN case study.
- VNPay's docs require `vnp_TxnRef` to be unique, at least within the day; with the booking code you also can't tell an old attempt's callback from a new one's. One reference per attempt gives a clear history.
- A partial unique index (unique only over rows matching its `WHERE`) allows **at most one `PENDING` payment** per booking: clicking "pay" again while the old URL is valid returns that same URL.
- Splitting the tables also splits the code: Payment is its own bounded context (a business area with its own model), and Booking talks to it through a port. A package skeleton for Booking / Flight / Payment is in [DDD and package structure](/en/posts/ddd-va-cau-truc-package).
::::

## 3. Step 4: building the signed payment URL

**Key idea:** the URL to the gateway page carries an **HMAC-SHA512** signature with a hash secret only we and the gateway know; editing the amount breaks it.

| Signing step | What to do |
| --- | --- |
| 1 | Sort parameters by name (except `vnp_SecureHash`), drop empty ones |
| 2 | Join `name=url_encoded_value` pairs with `&` |
| 3 | HMAC-SHA512 with the hash secret, output hex |

Easy to get wrong: `vnp_Amount` is **times 100**; `vnp_TxnRef` must not repeat; `vnp_CreateDate`/`vnp_ExpireDate` are `yyyyMMddHHmmss` in Vietnam time (GMT+7).

```java
final class Signer {
    private final byte[] secret;
    Signer(String secret) { this.secret = secret.getBytes(StandardCharsets.UTF_8); }

    static String canonical(SortedMap<String, String> params) {
        return params.entrySet().stream()
                .filter(e -> e.getValue() != null && !e.getValue().isEmpty())
                .map(e -> e.getKey() + "=" + URLEncoder.encode(e.getValue(), StandardCharsets.US_ASCII))
                .collect(Collectors.joining("&"));
    }

    String sign(SortedMap<String, String> params) {
        try {
            Mac mac = Mac.getInstance("HmacSHA512");
            mac.init(new SecretKeySpec(secret, "HmacSHA512"));
            return HexFormat.of().formatHex(mac.doFinal(canonical(params).getBytes(StandardCharsets.US_ASCII)));
        } catch (GeneralSecurityException e) {
            throw new IllegalStateException(e);
        }
    }

    boolean verify(Map<String, String> received) {
        SortedMap<String, String> fields = new TreeMap<>(received);
        String given = fields.remove("vnp_SecureHash");
        fields.remove("vnp_SecureHashType");
        if (given == null) return false;
        byte[] expected = sign(fields).getBytes(StandardCharsets.US_ASCII);
        return MessageDigest.isEqual(expected, given.toLowerCase(Locale.ROOT).getBytes(StandardCharsets.US_ASCII));
    }
}
```

:::pitfall[The signature fails because URL-encoding at signing time differs from the gateway's]{level=senior}
Java's `URLEncoder.encode` gives `Thanh+toan`, `encodeURIComponent` gives `Thanh%20toan`: two byte strings, two signatures. Keep a fixed test with a known signature.
:::

:::pitfall[Forgetting the ×100 or comparing amounts in the wrong unit]{level=mid}
Forget to multiply and a 6.8 million ticket costs 68,200 VND while the gateway reports success. Convert units in **exactly one place**.
:::

| More rules | Why |
| --- | --- |
| **The amount comes from the DB**; the frontend sends only the `booking_code` | Never trust the request |
| **The hash secret** in a secret manager (Vault, AWS Secrets Manager), with rotation | Not in `application.yml` or the repo |
| **`vnp_ExpireDate` shorter than the seat hold**: URL 15 minutes, seats 20 | A customer paying at minute 14 still has a seat ([part 2](/en/posts/thanh-toan-ipn-muon-va-doi-soat)) |
| **The customer's IP** from `X-Forwarded-For` only behind a proxy you trust | Take the address your proxy appended, not the first element the client can set |

::::deep[HMAC, sources of signature drift and amount units]
- An HMAC is an authentication code computed from the content and a secret key: without the key you can't produce a valid one. The gateway recomputes the signature to check it.
- The number one "invalid checksum" error isn't a wrong key but **a different string being signed**. `URLEncoder.encode` turns a space into `+`; JavaScript's `encodeURIComponent` and many HTTP clients produce `%20`. Tested: `Thanh toan` becomes `vnp_OrderInfo=Thanh+toan` versus `vnp_OrderInfo=Thanh%20toan`.
- Other sources of drift: not sorting by name, signing empty parameters, signing the decoded string while the gateway signs the encoded one, letting the framework decode IPN parameters and re-signing them differently. The fixed test uses a parameter set and expected signature from the docs or a real sandbox transaction, so any change to the signing code is caught.
- A VNPay-style gateway takes and returns `vnp_Amount` as the amount times 100 (6,820,000 VND is `682000000`). Multiply twice and the customer is asked for 682 million. On the IPN side, forgetting to divide by 100 before comparing with `payment.amount` rejects every transaction as "invalid amount".
- Convert with a `GatewayAmount` type or a `toGateway`/`fromGateway` pair, use `long` and `Math.multiplyExact`, and test with real product amounts.
::::

::::deep[The vnp_* parameter table, buildPayUrl and test results]
| Parameter | Meaning | Note |
| --- | --- | --- |
| `vnp_Version`, `vnp_Command` | `2.1.0`, `pay` | |
| `vnp_TmnCode` | Merchant code | Issued at registration |
| `vnp_Amount` | Amount **times 100** | 6,820,000 VND is sent as `682000000` |
| `vnp_CurrCode` | `VND` | |
| `vnp_TxnRef` | Reference of this attempt | Must not repeat |
| `vnp_OrderInfo` | Order description | No diacritics, avoid special characters |
| `vnp_ReturnUrl` | Where the browser comes back | From server config, never from the client |
| `vnp_IpAddr` | Customer's IP | The real IP behind the reverse proxy |
| `vnp_CreateDate`, `vnp_ExpireDate` | `yyyyMMddHHmmss` in Vietnam time (GMT+7) | The URL's validity window |
| `vnp_SecureHash` | Signature | Computed over all the other parameters |

```java
static final DateTimeFormatter VNP_TIME =
        DateTimeFormatter.ofPattern("yyyyMMddHHmmss").withZone(ZoneId.of("Asia/Ho_Chi_Minh"));

String buildPayUrl(Payment p, String clientIp, Instant now) {
    SortedMap<String, String> q = new TreeMap<>();
    q.put("vnp_Version", "2.1.0");
    q.put("vnp_Command", "pay");
    q.put("vnp_TmnCode", cfg.tmnCode());
    q.put("vnp_Amount", Long.toString(Math.multiplyExact(p.amount(), 100L)));  // the gateway's unit
    q.put("vnp_CurrCode", "VND");
    q.put("vnp_TxnRef", p.txnRef());
    q.put("vnp_OrderInfo", "Thanh toan booking " + p.bookingCode());
    q.put("vnp_OrderType", "other");
    q.put("vnp_Locale", "vn");
    q.put("vnp_ReturnUrl", cfg.returnUrl());
    q.put("vnp_IpAddr", clientIp);
    q.put("vnp_CreateDate", VNP_TIME.format(now));
    q.put("vnp_ExpireDate", VNP_TIME.format(p.expiresAt()));
    String query = q.entrySet().stream()
            .map(e -> URLEncoder.encode(e.getKey(), StandardCharsets.US_ASCII) + "="
                    + URLEncoder.encode(e.getValue(), StandardCharsets.US_ASCII))
            .collect(Collectors.joining("&"));
    return cfg.payUrl() + "?" + query + "&vnp_SecureHash=" + signer.sign(q);
}
```

The full version run with JDK 21 (fake secret):

- The URL contains `vnp_Amount=682000000` and `vnp_CreateDate=20261118100000` for 03:00 UTC.
- `verify` returns `true` for the original parameters, `false` after changing `vnp_Amount` to `100`, and still `true` when the signature is upper-cased.
- `Math.multiplyExact` throws `ArithmeticException` on overflow.
::::

## 4. Step 9.1: the IPN handler

**Key idea:** check in a fixed order, change state idempotently in one transaction, then reply with an `RspCode`.

The IPN (Instant Payment Notification) is a signed `GET` from the gateway's servers to a pre-registered IPN URL. The backend replies with `{"RspCode": "..", "Message": ".."}`.

| RspCode | When | What the gateway does |
| --- | --- | --- |
| `00` | Result recorded (success or failure) | Stops sending |
| `01` | No order for `vnp_TxnRef` | Logs a merchant-side error |
| `02` | Order already confirmed | Stops sending |
| `04` | Amount mismatch | Logs an error |
| `97` | Invalid signature | Logs an error |
| `99` | Other error (DB down, exception) | Resends later |

Order: **store verbatim → signature → order → amount → status → update**.

```java
@RestController
@RequiredArgsConstructor
class VnpayIpnController {
    private final Signer signer;
    private final CallbackLog callbackLog;
    private final PaymentResultService results;

    @GetMapping("/payments/vnpay/ipn")
    IpnReply ipn(@RequestParam Map<String, String> params) {
        boolean signatureOk = signer.verify(params);
        long logId = callbackLog.save("IPN", params, signatureOk);            // its own transaction, always stored
        IpnReply reply;
        try {
            reply = !signatureOk ? IpnReply.INVALID_SIGNATURE
                                 : results.apply(GatewayResult.fromVnpay(params));
        } catch (Exception e) {
            log.error("IPN failed txnRef={}", params.get("vnp_TxnRef"), e);
            reply = IpnReply.UNKNOWN_ERROR;                                   // 99: let the gateway resend
        }
        callbackLog.reply(logId, reply.rspCode());
        return reply;
    }
}

record IpnReply(@JsonProperty("RspCode") String rspCode, @JsonProperty("Message") String message) {
    static final IpnReply CONFIRMED = new IpnReply("00", "Confirm Success");
    static final IpnReply ORDER_NOT_FOUND = new IpnReply("01", "Order not found");
    static final IpnReply ALREADY_CONFIRMED = new IpnReply("02", "Order already confirmed");
    static final IpnReply INVALID_AMOUNT = new IpnReply("04", "Invalid amount");
    static final IpnReply INVALID_SIGNATURE = new IpnReply("97", "Invalid signature");
    static final IpnReply UNKNOWN_ERROR = new IpnReply("99", "Unknown error");
}
```

`PaymentResultService.apply` is shared by the IPN and the query job ([part 2](/en/posts/thanh-toan-ipn-muon-va-doi-soat)); the status condition in `WHERE` makes it idempotent:

```sql
-- 1. Move the payment, only from an unsettled status (EXPIRED is accepted: real money was taken)
UPDATE payment
SET    status = 'SUCCEEDED', gateway_txn_no = :txnNo, response_code = '00',
       bank_code = :bank, paid_at = :payDate, updated_at = now()
WHERE  txn_ref = :txnRef AND status IN ('PENDING', 'EXPIRED')
RETURNING booking_id;
-- 0 rows: already processed → reply 02 (or 00), do nothing else

-- 2. Move the booking, only from PENDING_PAYMENT, with version and history (see the booking/ledger post)
UPDATE booking
SET    status = 'PAID', paid_at = :payDate, version = version + 1, updated_at = now()
WHERE  booking_id = :bookingId AND status = 'PENDING_PAYMENT';

-- 3a. 1 row: seats HELD → BOOKED, write the ledger, insert an "issue tickets" outbox row
-- 3b. 0 rows: the booking expired or was cancelled → late IPN (part 2)
```

Success requires **both** `vnp_ResponseCode = 00` and `vnp_TransactionStatus = 00`. A failure is recorded too (payment `FAILED`) and answered with `00`.

:::pitfall[Slow work in the IPN handler makes the gateway resend and piles up load]{level=senior}
Ticketing, email or e-invoicing before replying makes timeouts likely and reruns the whole chain on every resend; move them to an outbox.
:::

::::deep[IPN resends, the outbox and storing callbacks]
- The IPN URL is configured on the merchant side, not sent per transaction like the return URL. The request carries `vnp_TxnRef`, `vnp_Amount`, `vnp_ResponseCode`, `vnp_TransactionStatus`, `vnp_TransactionNo`, `vnp_BankCode`, `vnp_PayDate`, `vnp_SecureHash`.
- Idempotent: calling it again gives the same result as calling it once. `apply` runs in one transaction.
- The gateway waits only briefly for a reply; past that it treats the call as failed. VNPay resends when the merchant replies `01`, `04`, `97`, `99` or doesn't answer in time, up to 10 times within about 5 minutes (check the current docs). The handler must cope with sequential duplicates and two IPNs arriving at once.
- The handler should only: store the callback, check the signature, run the state-change transaction, insert an outbox row (a table of pending work written in the same transaction, which a worker processes after commit), and reply. Measure the IPN endpoint's p99 and alert when it nears the gateway's timeout.
- Tested: the first successful IPN moves the payment to `SUCCEEDED` and the booking to `PAID` at version 2; the same IPN sent again updates 0 rows in both statements; creating a second `PENDING` attempt for the same booking is rejected by the partial unique index.

:::tradeoff[Storing the raw callback in its own transaction or together with processing]{level=senior}
- **Same transaction** as the status change: simple, callback and outcome always consistent. But when processing fails and rolls back (a deadlock, a bug), the callback row disappears too, exactly when you need it to investigate.
- **Separate transaction, committed first** (like `callbackLog.save` above): the callback is always there, even when processing fails or the signature is wrong. In exchange you may have callback rows with no matching state change, so `reply_code` is updated afterwards to show what you replied.
- **Centralized logs** instead of the DB: no extra DB write load, but hard to join with payments during reconciliation, and dependent on log retention.

For payments, choose a separate transaction: the callback table is your evidence in disputes with the gateway or the customer.
:::
::::

## 5. Step 9.2: the return URL and the result page

**Key idea:** the return page only displays the status fetched from the backend; nothing is written to the DB.

| Situation | What to do |
| --- | --- |
| `vnp_TxnRef` present | Call `GET /bookings/{code}`, display it |
| Still `PENDING_PAYMENT` (IPN not here yet) | "Confirming your payment", poll with backoff (1s, 2s, 4s), then go to "my bookings" |
| Want an early message | Check the return parameters' signature |

::::deep[The return URL as a signal to query early]
The backend can treat the browser's return as a **signal** to query that attempt's transaction early ([part 2](/en/posts/thanh-toan-ipn-muon-va-doi-soat)) instead of waiting for the periodic job. The result still goes through `apply`.
::::

## 6. HTTPS and security

**Key idea:** beyond HTTPS you need signatures on everything received, replay protection from the state machine, and no card data in your systems.

| Measure | Note |
| --- | --- |
| **HTTPS on every hop** | The return URL, the IPN URL, the query API |
| **Verify signatures** with `MessageDigest.isEqual` | Constant-time, so response timing doesn't leak the signature |
| **Replay protection** via the state machine and unique constraints | A resent valid IPN still has a valid signature |
| **Return URL fixed in config** | No open redirect |
| **Mask logs** | Never log the hash secret; mask emails and phone numbers |
| **Filter IPN source IPs** | An extra layer, not a replacement for the signature |

:::til[A redirect flow shrinks the merchant's PCI DSS scope]{level=mid}
The customer types the card on **the gateway's page**, so our servers never see it; the merchant usually only needs SAQ A instead of a full infrastructure audit.
:::

::::deep[Security and PCI DSS details]
- An IPN over plain HTTP lets a man in the middle read and replay it.
- A constant-time comparison always compares every byte.
- An open redirect gets abused to send customers to a fake page. IPN parameters can be logged (no card numbers).
- Filter IPs against the gateway's published list (if any).
- PCI DSS is the security standard for any system that stores, processes or transmits card data; SAQ A is the shortest self-assessment questionnaire.
- Building your own card form "to look nicer" and sending card numbers through the API pulls the backend, logs and database into audit scope. That's a technical reason, not just convenience, to keep the redirect flow or use the gateway's embedded fields.
::::

## Exercises

### Exercise 1: Review an IPN handler

Task: a handler receives the return URL; if `vnp_ResponseCode == "00"` it marks the booking `PAID` by `vnp_TxnRef` with `UPDATE booking SET status = 'PAID' WHERE booking_code = ?`, then sends a confirmation email, then redirects to a thank-you page. List the bugs and fix them.

::::deep[Solution to exercise 1: eight bugs]
1. The return URL is used as the source of truth: move to the IPN; the return URL only displays.
2. No signature check: `verify` before anything else.
3. No amount check (nor the ×100 unit): compare `vnp_Amount / 100` with `payment.amount`.
4. `vnp_TransactionStatus` isn't checked: check both codes.
5. The UPDATE has no status condition: an `EXPIRED` or `CANCELLED` booking gets overwritten to `PAID`; add `AND status = 'PENDING_PAYMENT'` and handle the 0-row branch.
6. The booking code is the `txn_ref`: no retries possible; split out a `payment` table.
7. The email is sent synchronously before commit: move it to an outbox.
8. No ledger, no history, no stored callback: add all three in the same transaction (the callback stored separately).
::::

### Exercise 2: A fixed test for the signature

Task: write a test that guarantees any change to the signing code is caught, including switching encoding libraries.

::::deep[Solution to exercise 2: a fixture-based test]
Take a parameter set and signature known to be correct (from the docs or a real sandbox transaction, saved as a fixture) and check three things:

- `sign(fixture)` produces exactly the expected signature.
- `verify` returns `true` for the fixture and `false` when any single character of any parameter changes.
- A value with spaces and special characters (`/`, `:`, `&`) signs exactly as the gateway does.

Run it in CI; it's cheap and catches "invalid checksum" bugs before they reach production.
::::

## Remember

- [ ] The IPN is the source of truth, the return URL display only; the two paths have no ordering.
- [ ] The `payment` table split from `booking`, both state machines, and the `EXPIRED → SUCCEEDED` edge.
- [ ] The three signing steps and three common causes of "invalid checksum".
- [ ] The IPN handler's check order and the codes `00`, `01`, `02`, `04`, `97`, `99`.
- [ ] `vnp_Amount` = VND × 100, converted in one place.
- [ ] Slow work leaves the IPN handler through an outbox.

## Useful phrases for interviews

- "We treat the IPN as the source of truth; the return URL only brings the user back and triggers a status check."
- "The amount is computed on the backend from the booking and signed into the URL, never taken from the client."
- "Each payment attempt gets its own transaction reference, because the gateway won't accept a repeated one."
- "Most invalid-checksum errors come from building a different canonical string, usually a plus versus %20 for spaces."
- "The unit conversion to the gateway's ×100 amount lives in exactly one place."
- "The IPN handler stores the raw callback first, then verifies, then runs one idempotent state transition."
- "A signature proves who sent the message, not that it's the first time; replay protection comes from the state machine."
- "Using the redirect flow keeps card data off our servers and our PCI DSS scope minimal."
