---
title: "Integrating a VNPay-style payment gateway: redirect, signatures and IPN"
description: "The full redirect payment flow from step 1 to 9.2.3: the parties and how far to trust each, payment attempts and state machines, signing the URL with HMAC-SHA512 and the usual checksum bugs, an idempotent IPN handler with its reply codes, the return URL, and security."
date: 2026-11-18
area: system-design
level: senior
access: pro
kind: practice
series: backend-advanced
tags: [payment-gateway, vnpay, payment-ipn, hmac-signature, state-machine]
---

> **Payment gateway integration** series: **1. Redirect, signatures and IPN** · [2. Late IPNs, reconciliation and failure modes](/en/posts/thanh-toan-ipn-muon-va-doi-soat)

Most payment bugs live **around** the API call: the customer closes the tab halfway, the gateway calls back three times, the amount is off by 100× because someone forgot the unit. This post walks the full VNPay-style redirect flow (MoMo, ZaloPay, OnePay and Stripe Checkout share the pattern), steps 1 to 9.2.3. [Part 2](/en/posts/thanh-toan-ipn-muon-va-doi-soat) covers operations: late IPNs, reconciliation, sandbox and failure modes.

:::summary
```mermaid
sequenceDiagram
    participant BE as Backend
    participant U as Browser
    participant G as Gateway
    BE->>U: signed payment URL (amount from DB)
    U->>G: customer pays
    G->>BE: 9.1 signed IPN: source of truth
    G->>U: 9.2 back to return URL: display only
```

- The **IPN** (the gateway calling your server directly, signed) is the source of truth; the **return URL** is only for display.
- Each **payment attempt** is a `payment` row with its own `txn_ref`; at most one `PENDING` per booking.
- Signing the URL: sort parameters by name, join `name=encoded_value` with `&`, **HMAC-SHA512** with the hash secret.
- The backend computes the amount; `vnp_Amount` = VND × 100.
- "Invalid checksum" usually means the **string being signed** differs from the gateway's (space as `+` vs `%20`), not a wrong key.

**Read on if:** you are about to integrate VNPay or a similar redirect gateway.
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

`vnp_*` parameters follow VNPay's 2.1.0 docs; always check the current docs the gateway gives you.

## 1. The problem

A handler marks a booking `PAID` when the return URL carries `vnp_ResponseCode=00`. Someone edits the parameter in the browser and **gets a ticket without paying**. The same week, a customer closes the tab after paying, the return URL never arrives, and a paid order stays stuck.

## 2. Key idea

The return URL is the customer saying "I paid"; the IPN is the stamped bank statement. Only book from the statement. The backend trusts only the amount it computed itself and the signed IPN; anything through the browser can be edited or may never arrive. 9.1 and 9.2 run in parallel, **in no particular order**.

| Checks on an IPN, in order | On failure return `RspCode` |
| --- | --- |
| Store the raw callback | |
| Signature (`MessageDigest.isEqual`) | `97` |
| Order exists for `vnp_TxnRef` | `01` |
| Amount: `vnp_Amount / 100 == payment.amount` | `04` |
| Status not yet final | `02` (already confirmed) |
| Update in one transaction | `00` once written; `99` on DB errors so the gateway resends |

Success requires **both** `vnp_ResponseCode = 00` and `vnp_TransactionStatus = 00`. Failures are recorded too (payment `FAILED`) and answered with `00`.

### 2.1 Other rules

- **One `txn_ref` per attempt** (`PAY-<booking>-<n>`): the gateway rejects reused codes. A partial unique index keeps at most one `PENDING` payment per booking.
- **`vnp_ExpireDate` shorter than the hold**: URL 15 minutes, seat 20 minutes.
- **The hash secret** lives in a secret manager, not the repo.
- **Slow work** (issuing tickets, email, invoices) goes through an outbox, not the IPN handler.

## 3. In Java

```java
final class Signer {
    private final byte[] secret;
    Signer(String secret) { this.secret = secret.getBytes(StandardCharsets.UTF_8); }

    String sign(Map<String, String> params) throws Exception {
        String data = new TreeMap<>(params).entrySet().stream()        // sorted by name
            .filter(e -> !e.getKey().equals("vnp_SecureHash") && !e.getValue().isEmpty())
            .map(e -> e.getKey() + "=" + URLEncoder.encode(e.getValue(), StandardCharsets.UTF_8))
            .collect(Collectors.joining("&"));
        Mac mac = Mac.getInstance("HmacSHA512");
        mac.init(new SecretKeySpec(secret, "HmacSHA512"));
        return HexFormat.of().formatHex(mac.doFinal(data.getBytes(StandardCharsets.UTF_8)));
    }
}
// "Thanh toan" -> vnp_OrderInfo=Thanh+toan (URLEncoder) differs from Thanh%20toan (encodeURIComponent)
// vnp_Amount: 6,820,000 VND -> 682000000; convert units in exactly one place
```

Idempotent update: `UPDATE payment ... WHERE txn_ref = ? AND status IN ('PENDING','EXPIRED')`; `EXPIRED` is accepted because real money was taken.

::::deep[The `payment` table]
```sql
CREATE TABLE payment (
  payment_id     bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  booking_id     bigint      NOT NULL REFERENCES booking,
  txn_ref        text        NOT NULL UNIQUE,          -- vnp_TxnRef: one per attempt
  amount         bigint      NOT NULL,                 -- VND, not ×100
  status         text        NOT NULL,                 -- PENDING, SUCCEEDED, FAILED, EXPIRED, REFUND_PENDING
  gateway_txn_no text        UNIQUE,                   -- vnp_TransactionNo
  expires_at     timestamptz NOT NULL
);
CREATE UNIQUE INDEX one_pending_payment ON payment (booking_id) WHERE status = 'PENDING';
```

A `gateway_callback` table stores every callback verbatim for debugging and reconciliation. Payment is its own bounded context; Booking calls it through a port.
::::

## 4. Working with AI

**Give the AI:** the signing function from the gateway docs, fixture tests with sample signatures, an IPN handler following the check order.

**Check in AI-written code:**

- [ ] The return URL writes nothing to the DB.
- [ ] The amount comes from the DB; the frontend only sends `booking_code`.
- [ ] The IPN handler checks in order: signature, order, amount, status.
- [ ] The `UPDATE` is conditional on status; no email or ticketing in the handler.
- [ ] A signature fixture test exists, including values with spaces and special characters.

## 5. Exercises

### Exercise 1: Review a handler

A handler takes the return URL; if `vnp_ResponseCode == "00"` it runs `UPDATE booking SET status = 'PAID' WHERE booking_code = ?` using `vnp_TxnRef`, sends an email, then redirects to a thank-you page. List the bugs.

::::deep[Solution to Exercise 1]
1. The return URL as source of truth: move to the IPN.
2. No signature check.
3. No amount check (nor the ×100 unit).
4. No `vnp_TransactionStatus` check.
5. An `UPDATE` without a status condition: an `EXPIRED` booking gets overwritten to `PAID`.
6. Booking code as `txn_ref`: no retries possible; split out a `payment` table.
7. Email before commit: move it to an outbox.
::::

### Exercise 2: "Invalid checksum" for some orders only

Orders whose `vnp_OrderInfo` is "Thanh toan don 123" get invalid checksum from the gateway; "ThanhToan123" doesn't. The AI suggests "rotate the secret and regenerate". Diagnose and prevent.

::::deep[Solution to Exercise 2]
Not a wrong key: the signed string has spaces encoded as `+` while the gateway signs with `%20` (or vice versa). Rotating the secret fixes nothing.

Fix: encode exactly as the gateway's docs (or official sample code) do. Prevention: a fixture test with parameters and a sample signature taken from the docs or a real sandbox transaction, including values with spaces, `/`, `:` and `&`; run it in CI.
::::

## Summary

- The IPN is the source of truth; the return URL is for display.
- A `payment` table separate from `booking`, one `txn_ref` per attempt.
- Signing: sort by name, encode, HMAC-SHA512; "invalid checksum" is usually the signed string.
- `vnp_Amount` = VND × 100, converted in one place.
- IPN handler: signature → order → amount → status; slow work via outbox.

Read more: [Late IPNs and reconciliation](/en/posts/thanh-toan-ipn-muon-va-doi-soat).

## Useful phrases for interviews

- "We treat the IPN as the source of truth; the return URL only brings the user back and triggers a status check."
- "The amount is computed on the backend from the booking and signed into the URL, never taken from the client."
- "Each payment attempt gets its own transaction reference, because the gateway won't accept a repeated one."
- "Most invalid-checksum errors come from building a different canonical string, usually a plus versus %20 for spaces."
- "The unit conversion to the gateway's ×100 amount lives in exactly one place."
- "The IPN handler stores the raw callback first, then verifies, then runs one idempotent state transition."
- "A signature proves who sent the message, not that it's the first time; replay protection comes from the state machine."
- "Using the redirect flow keeps card data off our servers and our PCI DSS scope minimal."
