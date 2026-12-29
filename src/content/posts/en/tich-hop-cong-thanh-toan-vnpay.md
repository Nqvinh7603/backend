---
title: "Integrating a VNPay-style payment gateway: redirect, signatures and IPN"
description: "Someone edits a parameter in the browser and gets a ticket without paying, while a customer who really paid closes the tab and their order hangs. A walk through the VNPay flow, from building and signing the URL to receiving the IPN and answering the gateway."
date: 2026-11-18
area: system-design
level: senior
access: pro
kind: practice
series: backend-advanced
tags: [payment-gateway, vnpay, payment-ipn, hmac-signature, state-machine]
---

> **Payment gateway integration** series: **1. Redirect, signatures and IPN** · [2. Late IPNs, reconciliation and failure modes](/en/posts/thanh-toan-ipn-muon-va-doi-soat)

:::summary
After the customer pays, word comes back by two routes: the browser returns to your page, and the gateway calls your server directly, which is called an IPN. Only an IPN whose signature and amount you have checked may change the order; the return page is for display. Every time the customer clicks pay, that is a new row with its own reference.
:::

::::sheet
### How the IPN and return URL report a payment
The gateway reports the result by two parallel routes. Only the **IPN**, a signed call from its server, may change the order. The **return URL** is for display.

```mermaid
flowchart TD
  A["Backend prices and signs URL"] --> B["Customer pays on gateway page"]
  B --> C["IPN: gateway calls backend"]
  B --> D["Return URL: browser comes back"]
  C --> E["Update the DB"]
  D --> F["Frontend asks for status"]
  E -.-> F
```

### A payment table with one row per attempt
A booking can have many attempts, each a `payment` row with its own `txn_ref`. A partial unique index allows only one `PENDING` attempt at a time.

```sql
CREATE UNIQUE INDEX payment_one_pending_idx
  ON payment (booking_id)
  WHERE status = 'PENDING';
-- EXPIRED → SUCCEEDED: a late IPN,
-- real money was taken, so record it
```

### Signing the payment URL with HMAC-SHA512
The **HMAC-SHA512** signature uses a secret only you and the gateway know, so editing the amount in the URL breaks it. The backend reads the amount from the database.

- Sort parameters by name, drop empty ones
- Join `name=encoded_value` with `&`, then HMAC
- `vnp_Amount` = VND × 100: 6,820,000 VND is `682000000`
- Compare signatures with `MessageDigest.isEqual`

### IPN checks and RspCode values
The handler runs these checks in order, changes the status in one transaction, then returns an `RspCode`.

| Check | Code returned |
| --- | --- |
| Signature is wrong | `97` |
| No order for `vnp_TxnRef` | `01` |
| Amount doesn't match | `04` |
| Already handled / just recorded | `02` / `00` |

### Handling duplicate IPNs and slow work
The gateway resends the IPN when you return an error or reply slowly. `UPDATE ... WHERE status IN (...)` makes the handler **idempotent**, and slow work goes to an outbox.

- Store the raw callback in its own transaction
- If the payment failed, record `FAILED` and reply `00`
- If your own system fails, reply `99` to get a resend
- A worker reads the outbox after commit to send tickets and email

### Remember
- The customer pays on day T; the money reaches you on T+1.
- A payment succeeded when `ResponseCode` and `TransactionStatus` are both `00`.
- The URL expires (15 minutes) before the seat hold (20 minutes).
- Entering cards on the gateway's page reduces your PCI DSS scope.
### Interview points
- How does an IPN differ from a return URL? → Only the IPN may change the order; the return URL is for display.
- Why a separate `payment` table? → Each attempt needs its own reference.
- Do you send email inside the IPN handler? → No, write an outbox row and a worker sends it.
### Common mistakes
- Marking the order paid because the return URL has `vnp_ResponseCode=00`.
- Encoding spaces as `%20` instead of `+`, which causes "Invalid checksum".
- Forgetting to multiply by 100, so a 6.8M VND ticket collects 68,200.
::::

A ticket site connects to VNPay and the trial goes smoothly. After paying, the browser comes back to the site with `vnp_ResponseCode=00`; the code sees `00`, marks the booking `PAID` and sends the ticket. In the first week someone types that address into the browser with the `00` in it and gets a ticket without paying anything. The same week, a customer really pays and closes the tab. The browser never comes back, and the paid order keeps waiting.

Both problems have the same cause. The backend changed the order based on data that came through the browser, which a customer can edit and which may never arrive.

## Receiving payment results through the IPN and return URL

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

The gateway reports the result by two routes. The one through the browser is the return URL, which caused both problems above. The other route is the IPN, where the gateway's server calls yours directly with a signature. Only the IPN writes to the database. The return page asks your backend for the order's status and shows it.

The two run in parallel and either may arrive first. If the return page loads before the order is settled, show "confirming" and ask again a few seconds later. Don't say it failed.

## Storing each payment attempt in a payment table

A customer's card is declined the first time, so they click again. The gateway won't accept a reference it has already seen, so if you use the booking code as the payment reference, the second attempt fails right away. Keep a separate `payment` table with one `txn_ref` per attempt, such as `PAY-<booking>-<n>`:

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

The index at the end makes sure each booking has only one payment waiting, even if the customer has two tabs open. Make the URL expire before the seat hold does, say 15 and 20 minutes, so nobody pays for a seat that was just released.

## Signing the payment URL with HMAC-SHA512

The backend works out the amount from the database; the frontend only sends the booking code. You then join the parameters into one string and sign it with the secret key the gateway gave you. If anyone changes the amount in the URL, the signature no longer matches.

```java
final class Signer {
    private final byte[] secret;
    Signer(String secret) { this.secret = secret.getBytes(StandardCharsets.UTF_8); }

    String sign(Map<String, String> params) throws Exception {
        String data = new TreeMap<>(params).entrySet().stream()        // sorted by name
            .filter(e -> !e.getKey().startsWith("vnp_SecureHash") && !e.getValue().isEmpty())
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

The gateway repeats this calculation on its side, so both of you must produce the same string, character for character. `vnp_Amount` is the amount times 100. Forget to multiply and a 6.8 million VND ticket collects 68,200, so convert the unit in one place only and store the plain amount in the database. The secret key belongs in a secret manager, not in the repo.

The parameter names here follow the VNPay 2.1.0 documentation; check them against the version your gateway gives you. Momo, ZaloPay and OnePay follow the same flow with different names and a different way of joining the string.

## Handling the IPN and returning an RspCode

First, store exactly what the gateway sent in a separate table before checking anything. If there is a dispute later, it is the only evidence you have.

Then check in order: the signature, whether the order exists, whether the amount matches, whether the order is already settled. The signature comes first because until it passes, nothing in the request can be trusted. The payment succeeded when both `vnp_ResponseCode` and `vnp_TransactionStatus` are `00`.

The gateway reads the `RspCode` you return to decide whether to call again. According to VNPay's documentation, `00` and `02` mean done; for other codes or a timeout it calls again, up to 10 times, 5 minutes apart. So when the customer's payment failed, you still record `FAILED` and return `00`, because you did get the message. Return `99` only when your own database fails, so they call again later.

Where there are repeat calls there are duplicates. Change the status with `UPDATE payment ... WHERE txn_ref = ? AND status IN ('PENDING','EXPIRED')`; 0 rows changed means it was already handled, so return `02`. `EXPIRED` is in that list because the message may come late while the money has really been taken.

Don't issue tickets, send email or create invoices inside this handler. Write a row to an outbox table in the same transaction and let a worker do it later. With a slow mail server inside the handler, the gateway thinks you never answered and calls again.

## Exercises

### Exercise 1: Find the bugs in a return URL handler

A handler receives the return URL. If `vnp_ResponseCode == "00"` it runs `UPDATE booking SET status = 'PAID' WHERE booking_code = ?` with the code from `vnp_TxnRef`, sends an email, then redirects to a thank-you page. How many bugs can you find?

::::deep[Solution to Exercise 1]
1. It settles the order from the return URL. That has to move to the IPN.
2. The signature isn't checked.
3. The amount isn't compared; remember to divide by 100 first.
4. `vnp_TransactionStatus` is ignored.
5. The `UPDATE` has no status condition, so an `EXPIRED` booking also becomes `PAID`.
6. The booking code doubles as the payment reference, so the customer can't try again. Split out a `payment` table.
7. The email is sent inside the handler. Move it to the outbox.
::::

### Exercise 2: "Invalid checksum" on only a few orders

An order whose `vnp_OrderInfo` is "Thanh toan don 123" is rejected with an invalid checksum, while "ThanhToan123" is fine. AI suggests changing the secret key and creating the URL again. What do you think, and how do you keep it from coming back?

::::deep[Solution to Exercise 2]
A wrong key would break every order, so changing it won't help. The two orders differ only in the spaces. VNPay's Java sample uses `URLEncoder`, which turns a space into `+`. If your string was built with something else, such as JavaScript's `encodeURIComponent`, a space becomes `%20` and the signature comes out different.

The fix: encode exactly as the gateway's sample code does. To keep it from coming back, write a test with parameters and a signature taken from a real sandbox transaction, including spaces, `/`, `:` and `&`, and run it in CI.
::::

## Useful phrases for interviews

- "We treat the IPN as the source of truth; the return URL only brings the user back and triggers a status check."
- "The amount is computed on the backend from the booking and signed into the URL, never taken from the client."
- "Each payment attempt gets its own transaction reference, because the gateway won't accept a repeated one."
- "Most invalid-checksum errors come from building a different canonical string, usually a plus versus %20 for spaces."
- "The unit conversion to the gateway's ×100 amount lives in exactly one place."
- "The IPN handler stores the raw callback first, then verifies, then runs one idempotent state transition."
- "A signature proves who sent the message, not that it's the first time; replay protection comes from the state machine."
- "Using the redirect flow keeps card data off our servers and our PCI DSS scope minimal."
