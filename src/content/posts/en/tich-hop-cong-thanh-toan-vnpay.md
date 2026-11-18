---
title: "Integrating a VNPay-style payment gateway: redirect, signatures and IPN"
description: "The full redirect payment flow from step 1 to 9.2.3: the parties and how far to trust each, the payment-attempt model and state machines, signing the URL with HMAC-SHA512 and the usual checksum bugs, an idempotent IPN handler with its reply codes, the return URL, and security."
date: 2026-11-18
area: system-design
level: senior
kind: practice
series: backend-advanced
tags: [payment-gateway, vnpay, payment-ipn, hmac-signature, state-machine]
---

> **Payment gateway integration** series: **1. Redirect, signatures and IPN** · [2. Late IPNs, reconciliation and failure modes](/en/posts/thanh-toan-ipn-muon-va-doi-soat)

Most payment bugs aren't in the call to the gateway's API but in what happens **around** it: the user closes the browser halfway through, the gateway calls back three times, the callback arrives after the system has released the seat to someone else, or the amount is off by a factor of 100 because someone forgot the unit. This post walks through one complete integration with a redirect-style gateway (VNPay is the familiar example in Vietnam; MoMo, ZaloPay, OnePay and Stripe Checkout follow the same pattern), following the course's flow diagram with steps numbered 1 to 9.2.3, and then fills in what the slides leave blank. Part 1 covers the "integration": the data model, URL signing, the IPN, the return URL and security. [Part 2](/en/posts/thanh-toan-ipn-muon-va-doi-soat) covers "operations": IPNs that arrive after inventory was released, reconciliation, sandbox testing and a failure-mode table.

[Idempotency part 2](/en/posts/idempotency-kafka-va-ipn-thanh-toan) already has a minimal IPN handler and explains why IPNs must be idempotent. This is the full picture of the integration. The business example is the airline booking from the [airline booking database series](/en/posts/thiet-ke-database-dat-ve-may-bay), but everything applies unchanged to orders or hotel bookings. Choosing which gateway (the evaluation order of security, reliability, performance and complexity; criteria and fees; the current PCI DSS version) and the general techniques for calling third parties (timeouts, retries, circuit breakers, webhooks) are in the [Third-party integration](/en/posts/tich-hop-api-ben-thu-ba) series; the basics of HMAC signatures are in the [encoding, hashing and signatures post](/en/posts/ma-hoa-hash-va-chu-ky-so).

The `vnp_*` parameters below follow VNPay's integration docs, version 2.1.0. Gateway specs change; always check against the current documentation the gateway gives you when you register as a merchant. The URL-signing code was run with JDK 21; the SQL was run on PostgreSQL 16.

## 1. The parties and the flow from 1 to 9.2.3

Seven parties take part: the customer, our frontend (the browser), our backend, the database, the gateway's payment page (PGW FE), the gateway's backend (PGW BE) and the bank.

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
| 2–4 | The backend computes the amount, creates records, signs the URL | The amount is computed by the backend, never taken from the client |
| 5–8 | The customer and the gateway, outside our control | The customer can drop out anywhere |
| 9.1 | The gateway calls our backend directly (IPN) | **The source of truth**: signed, and resent by the gateway if it doesn't get a valid reply |
| 9.2 | The browser returns to the return URL | Display only; URL parameters can be edited, and it may never arrive |

Paths 9.1 and 9.2 run in parallel with **no ordering**. The return URL can arrive a few seconds before the IPN, so at step 9.2.3 the frontend must ask the backend and accept a "processing" state (show a spinner, poll a few times), rather than inferring success or failure from URL parameters.

:::pitfall[Updating payment status from the return URL's parameters]{level=mid}
The return URL goes through the browser: the user can edit `vnp_ResponseCode=00` in the address bar, and if they close the tab after paying, that request never arrives. A system that settles status from the return URL both invites fraud (even with signature checks, an attacker can replay another order's successful URL unless you check the order id and amount) and misses orders that were actually paid. Use the return URL only to bring the user back to a result page and trigger the frontend to ask the backend; status is updated by the server-to-server IPN and the transaction-query job.
:::

### The money flow is not the information flow

The diagram above is the **information** flow. Money takes a different, slower route: on day T it moves from the customer's account into the gateway's merchant account at the customer's bank, and the gateway reports the result to the backend (the IPN); on day T+1 the gateway transfers the money (minus fees) from its settlement account to the merchant's bank account. The gateway reconciles with both banks along the way.

```mermaid
flowchart LR
    K[Customer account] -->|"Day T: transfer"| G[Gateway account at customer's bank]
    G -->|reports result| P[Payment gateway]
    P -->|IPN| M[Merchant backend]
    P -->|"Day T+1: settlement minus fees"| A[Merchant bank account]
```

What this means for the backend: "paid" (a successful IPN) and "money received" (settlement) are two different events at least a day apart; revenue reports and the ledger must tell them apart, as in [part 2](/en/posts/thanh-toan-ipn-muon-va-doi-soat).

## 2. The data model: booking and payment attempt

A common mistake is attaching payment details straight to the booking (a `payment_status` column, a `txn_ref` column). A booking can have **several payment attempts**: the card is declined and the customer tries a wallet, the URL expires and they click pay again. Each attempt is its own row with its own reference:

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

Note the `EXPIRED → SUCCEEDED` edge: if real money was taken, the system must record it, even though it had already given up on the attempt. That's the source of the late-IPN case study in [part 2](/en/posts/thanh-toan-ipn-muon-va-doi-soat).

:::tradeoff[One txn_ref per booking or one txn_ref per attempt]{level=senior}
- **Using the booking code as `vnp_TxnRef`**: simple, easy to look up on the gateway. But a VNPay-style gateway won't accept a reference that has already been used (the docs require it to be unique, at least within the day), so a customer whose first attempt failed can't retry; and you can't tell an old attempt's callback from a new one's.
- **One `txn_ref` per attempt** (`PAY-<booking>-<n>`): retries are free, every callback matches exactly one `payment` row, and the attempt history is clear. You must handle two attempts both succeeding (the customer opened two tabs): the second one becomes `REFUND_PENDING`.
- To make two open attempts less likely, a partial unique index allows **at most one `PENDING` payment** per booking: clicking "pay" again while the old URL is still valid returns that same URL instead of creating a new attempt.
:::

## 3. Step 4: building the signed payment URL

The backend gives the frontend a URL pointing at the gateway page, carrying the order details and an **HMAC-SHA512 signature** computed with a secret (the hash secret) that only we and the gateway know. The gateway recomputes the signature; anyone who edits the amount in the URL breaks it.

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

How to sign: sort the parameters by name, join `name=url_encoded_value` pairs with `&`, compute HMAC-SHA512 with the hash secret, output hex.

```java
static final DateTimeFormatter VNP_TIME =
        DateTimeFormatter.ofPattern("yyyyMMddHHmmss").withZone(ZoneId.of("Asia/Ho_Chi_Minh"));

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

The full version was run with JDK 21 (with a fake secret): the URL contains `vnp_Amount=682000000` and `vnp_CreateDate=20261118100000` for 03:00 UTC; `verify` returns `true` for the original parameters, `false` after changing `vnp_Amount` to `100`, and still `true` when the signature is upper-cased; `Math.multiplyExact` throws `ArithmeticException` on overflow.

:::pitfall[The signature fails because URL-encoding at signing time differs from the gateway's]{level=senior}
The number one "invalid checksum" error with VNPay-style gateways isn't a wrong key but **a different string being signed**. Java's `URLEncoder.encode` turns a space into `+`, while many other libraries (JavaScript's `encodeURIComponent`, many HTTP clients) produce `%20`; tested: `Thanh toan` becomes `vnp_OrderInfo=Thanh+toan` versus `vnp_OrderInfo=Thanh%20toan`, two different byte strings and therefore two different signatures. Other sources of drift: forgetting to sort by name, signing empty parameters, signing the decoded string while the gateway signs the encoded one, or letting the framework decode IPN parameters and re-signing them a different way. Write a fixed test with a parameter set and expected signature taken from the docs or from a real sandbox transaction, so any change to the signing code is caught.
:::

:::pitfall[Forgetting the ×100 or comparing amounts in the wrong unit]{level=mid}
A VNPay-style gateway takes and returns `vnp_Amount` as the amount times 100 (6,820,000 VND is `682000000`). Forget to multiply and the customer is charged 68,200 VND for a 6.8 million ticket while the gateway happily reports success; multiply twice and they're asked for 682 million. On the IPN side, comparing `vnp_Amount` with `payment.amount` without dividing by 100 rejects every transaction as "invalid amount". Put the unit conversion in **exactly one place** (a `GatewayAmount` type or a `toGateway`/`fromGateway` pair), use `long` and `Math.multiplyExact`, and test with real amounts from the product.
:::

A few more rules for this step:

- **The amount comes from the DB**, not from the frontend request. The frontend sends only the `booking_code`.
- **The hash secret** lives in a secret manager (Vault, AWS Secrets Manager), not in `application.yml` or the repo, with a rotation procedure.
- **`vnp_ExpireDate` is shorter than the seat hold**: the URL expires after 15 minutes and seats are held for 20, so a customer who pays at minute 14 still has a seat ([part 2](/en/posts/thanh-toan-ipn-muon-va-doi-soat)).
- **The customer's IP** comes from `X-Forwarded-For` only when the request came through a reverse proxy you trust (take the address your own proxy appended, not the first element, which the client can set).

## 4. Step 9.1: the IPN handler

A VNPay-style IPN is a `GET` request from the gateway's servers to **the IPN URL registered with the gateway** (configured on the merchant side, not sent per transaction like the return URL), carrying the full result: `vnp_TxnRef`, `vnp_Amount`, `vnp_ResponseCode`, `vnp_TransactionStatus`, `vnp_TransactionNo`, `vnp_BankCode`, `vnp_PayDate`, `vnp_SecureHash`. The backend must reply with JSON `{"RspCode": "..", "Message": ".."}`; the gateway uses that code to decide whether to resend.

| RspCode | When | What the gateway does |
| --- | --- | --- |
| `00` | Result recorded (success or failure) | Stops sending |
| `01` | No order for `vnp_TxnRef` | Logs a merchant-side error |
| `02` | Order already confirmed | Stops sending |
| `04` | Amount mismatch | Logs an error |
| `97` | Invalid signature | Logs an error |
| `99` | Other error (DB down, exception) | Resends later |

The order of checks matters: **store verbatim → signature → order → amount → status → update**.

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

:::tradeoff[Storing the raw callback in its own transaction or together with processing]{level=senior}
- **Same transaction** as the status change: simple, the callback and its outcome are always consistent. But when processing fails and rolls back (a DB deadlock, a bug), the callback row disappears too, exactly when you need it most for investigation.
- **Separate transaction, committed first** (like `callbackLog.save` above): the callback is always there, even when processing fails or the signature is wrong; in exchange you may have callback rows with no matching state change, so `reply_code` must be updated afterwards to show what you replied.
- **Write to centralized logs** instead of the DB: no extra write load on the DB, but hard to join with payments during reconciliation, and dependent on log retention.
For payments, choose a separate transaction: the callback table is your evidence in disputes with the gateway or the customer.
:::

`PaymentResultService.apply` is a **shared function** for both the IPN and the transaction-query job ([part 2](/en/posts/thanh-toan-ipn-muon-va-doi-soat)). It is idempotent and runs in one transaction:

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

Success is decided on **both** fields: `vnp_ResponseCode = 00` and `vnp_TransactionStatus = 00`. A failed result must also be recorded (payment `FAILED`) and answered with `00`, so the gateway stops resending.

Tested: the first successful IPN moves the payment to `SUCCEEDED` and the booking to `PAID` at version 2; the same IPN sent again updates 0 rows in both statements; creating a second `PENDING` attempt for the same booking is rejected by the partial unique index.

:::pitfall[Slow work in the IPN handler makes the gateway resend and piles up load]{level=senior}
The gateway waits only briefly for an IPN reply; past that it treats the call as failed and resends. Per the course slides, VNPay resends when the merchant replies `01`, `04`, `97`, `99` or doesn't answer in time, up to 10 times within about 5 minutes (check the current docs); so the handler must cope with both sequential duplicates and two IPNs arriving at the same moment. A handler that calls the ticketing service, sends email or generates an e-invoice before replying is both likely to time out and makes every resend rerun that whole chain. The handler should only: store the callback, check the signature, run the state-change transaction (a few SQL statements), insert an outbox row, and reply. Ticketing and email run after commit via the outbox or a queue. Measure the IPN endpoint's p99 and alert when it gets close to the gateway's timeout.
:::

## 5. Step 9.2: the return URL and the result page

The return page does three things: read `vnp_TxnRef` to know which booking, call `GET /bookings/{code}` for the real status, and display it. If the status is still `PENDING_PAYMENT` (the IPN hasn't arrived), show "confirming your payment" and poll a few times with backoff (1s, 2s, 4s), then send the customer to "my bookings". You can check the signature of the return parameters to show an early message, but nothing is written to the DB from this path.

If you like, the backend can treat the browser's return as a **signal** to run one early transaction query with the gateway ([part 2](/en/posts/thanh-toan-ipn-muon-va-doi-soat)) for that attempt instead of waiting for the periodic job. The result still goes through the same `apply` function.

## 6. HTTPS and security

The course's last slide just says "HTTPS". Here's a fuller list:

- **HTTPS on every hop**: the return URL, the IPN URL, the query API. An IPN over plain HTTP lets a man in the middle read and replay it.
- **Signatures on everything you receive**, compared with a constant-time function (`MessageDigest.isEqual`) so the signature doesn't leak through response timing.
- **Signatures don't prevent replay**: a valid IPN sent again still has a valid signature. Replay protection is the job of the state machine and unique constraints (a settled order never changes again).
- **Never touch card data**: see the block below.
- **The return URL is fixed in config**, never taken from the client (no open redirect to a fake page).
- **Mask logs**: never log the hash secret; IPN parameters can be logged (no card numbers), but mask emails and phone numbers if present.
- **Filtering IPN source IPs** against the gateway's published list (if any) is an extra layer, not a replacement for the signature.

:::til[A redirect flow shrinks the merchant's PCI DSS scope]{level=mid}
PCI DSS is the security standard for any system that stores, processes or transmits card data. When the customer types the card number on **the gateway's page** (redirect) rather than our form, our servers never see the card number, and the merchant usually only has to complete the shortest self-assessment questionnaire (SAQ A) instead of having the whole infrastructure audited. Building your own card form "to look nicer" and sending card numbers through the gateway's API pulls the backend, the logs and the database into audit scope. That's a technical reason, not just convenience, to keep the redirect flow or use the embedded fields the gateway provides.
:::

## Exercises

### Exercise 1: Review an IPN handler

Task: a handler receives the return URL; if `vnp_ResponseCode == "00"` it marks the booking `PAID` by `vnp_TxnRef` with `UPDATE booking SET status = 'PAID' WHERE booking_code = ?`, then sends a confirmation email, then redirects to a thank-you page. List the bugs and fix them.

Solution:

1. The return URL is used as the source of truth: move to the IPN; the return URL only displays.
2. No signature check: `verify` before anything else.
3. No amount check (nor the ×100 unit): compare `vnp_Amount / 100` with `payment.amount`.
4. `vnp_TransactionStatus` isn't checked: check both codes.
5. The UPDATE has no status condition: an `EXPIRED` or `CANCELLED` booking gets overwritten to `PAID`; add `AND status = 'PENDING_PAYMENT'` and handle the 0-row branch.
6. The booking code is the `txn_ref`: no retries possible; split out a `payment` table.
7. The email is sent synchronously before commit: move it to an outbox.
8. No ledger, no history, no stored callback: add all three in the same transaction (the callback stored separately).

### Exercise 2: A fixed test for the signature

Task: write a test that guarantees any change to the signing code is caught, including switching encoding libraries.

Solution: take a parameter set and signature known to be correct (from the docs or a real sandbox transaction, saved as a fixture) and check three things: `sign(fixture)` produces exactly the expected signature; `verify` returns `true` for the fixture and `false` when any single character of any parameter changes; a value with spaces and special characters (`/`, `:`, `&`) signs exactly as the gateway does. Run it in CI; it's cheap and catches "invalid checksum" bugs before they reach production.

## Interview questions

### Junior

:::interview[What is an IPN and how does it differ from the return URL?]{level=junior}
An IPN (Instant Payment Notification) is a signed server-to-server request from the payment gateway to our backend, resent by the gateway until it gets a valid reply: it's the source of truth. The return URL is the browser coming back to our site after payment, for display only; its parameters can be edited and it may never arrive if the customer closes the tab.
:::

:::interview[Why must the backend compute the amount rather than take it from the frontend?]{level=junior}
The frontend is in the user's hands: editing a request to pay 1,000 VND for a 6 million ticket takes seconds. The backend computes the amount from the booking in the DB and signs it into the URL; the gateway checks the signature so the amount can't be changed in transit, and on the IPN the backend compares the amount with the DB again.
:::

### Mid

:::interview[What does the HMAC signature on the payment URL protect, and what doesn't it?]{level=mid}
It protects integrity and origin: nobody can change the amount, order id or return URL without the hash secret, and a forged IPN won't have a valid signature. It doesn't protect against replaying a valid message (that needs the state machine and unique constraints), doesn't keep content secret (that needs HTTPS), and doesn't help if the secret leaks (that needs a secret manager and rotation).
:::

:::interview[In what order should an IPN handler check things, and which codes does it reply with?]{level=mid}
Store the raw callback, check the signature (97 if wrong), find the payment by txn_ref (01 if missing), compare the amount in the right unit (04 if different), if already settled reply 02, otherwise run the state-change transaction and reply 00; system errors reply 99 so the gateway resends. Failed results are recorded too and answered with 00.
:::

:::interview[Why keep a payment table separate from the booking?]{level=mid}
A booking can have several payment attempts (a declined card, an expired URL, a different method). Each attempt needs its own reference because the gateway won't accept a repeated one, and each callback must match exactly one attempt. A separate table gives a clear history, allows a partial unique "at most one open attempt", and handles two attempts both succeeding.
:::

### Senior

:::interview[What do you say when asked to send the confirmation email right inside the IPN handler?]{level=senior}
Email can't join a DB transaction: send before commit and you email about orders that roll back; send after commit and a crash in between loses the email; and it slows the handler so the gateway times out and resends. Write an outbox row in the same transaction as the state change, and let a worker send the email after commit, idempotent per booking. The IPN handler only changes state and replies fast.
:::

:::interview[A customer reports "I paid but the site says it failed". How do you investigate?]{level=senior}
Look up `gateway_callback` by txn_ref: did the IPN arrive, was the signature valid, what did we reply. No IPN: check the IPN URL registered with the gateway and the reverse proxy logs; an IPN answered with 97 points to an encoding mismatch in signing; 04 points to a unit conversion. In parallel, call the transaction-query API to learn the truth on the gateway's side and run apply if it says paid. Finally check the frontend: does the return page poll the backend when the IPN is late, or does it conclude from URL parameters?
:::

## Useful phrases for interviews

- "We treat the IPN as the source of truth; the return URL only brings the user back and triggers a status check."
- "The amount is computed on the backend from the booking and signed into the URL, never taken from the client."
- "Each payment attempt gets its own transaction reference, because the gateway won't accept a repeated one."
- "Most invalid-checksum errors come from building a different canonical string, usually a plus versus %20 for spaces."
- "The unit conversion to the gateway's ×100 amount lives in exactly one place."
- "The IPN handler stores the raw callback first, then verifies, then runs one idempotent state transition."
- "A signature proves who sent the message, not that it's the first time; replay protection comes from the state machine."
- "Using the redirect flow keeps card data off our servers and our PCI DSS scope minimal."

---

Notes based on the Advanced Backend course (Ronin Engineer), rewritten in my own words.
