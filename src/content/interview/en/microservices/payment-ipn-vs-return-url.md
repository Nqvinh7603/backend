---
title: "Payment gateway integration: how does IPN differ from the return URL, and what must the IPN handler check?"
level: mid
access: pro
order: 530
subtopic: integrations
tags: [payment, ipn, vnpay, security]
posts: [tich-hop-cong-thanh-toan-vnpay, idempotency-kafka-va-ipn-thanh-toan]
related: [webhook-handler-security-ordering, payment-reconciliation-late-ipn, kafka-dual-write-outbox]
quiz:
  question: "After paying, the browser comes back to the return URL with parameters saying success, but the IPN has not arrived. What should the backend do with the order?"
  options:
    - "Use it for display only; change the order when the signed IPN arrives"
    - "Mark it paid right away, since the return URL comes from the gateway"
    - "Mark it paid if the amount on the return URL matches the order"
    - "Mark it paid and ignore the later IPN, since the result is already known"
  answer: 0
  why: "Return URL parameters pass through the browser, so they can be edited, and many users close the tab before coming back. The signed server-to-server IPN is the source of truth for updating the order."
  wrong:
    - "The return URL is called by the customer's browser, not the gateway. Anyone can type it with success parameters."
    - "The amount in the URL also comes from the browser and can be edited. A matching amount proves no payment."
    - "The IPN is the source of truth. Ignoring it means an order marked paid by a forged URL is never caught."
---

## Short answer

The IPN is the gateway calling your server directly with a signature, so it alone changes the order. The return URL goes through the browser, can be edited and may never arrive, so it is only for display.

```mermaid
sequenceDiagram
  participant B as Browser
  participant S as Backend
  participant P as Payment gateway
  S->>B: Redirect, amount signed with HMAC
  B->>P: Customer pays
  P->>S: Signed IPN, source of truth
  S-->>P: Code 00, stop resending
  P-->>B: Return URL, display only
```

**3 points to say:**

1. Only the IPN may change order status.
2. The backend computes and signs the amount.
3. The IPN handler checks everything first.

## 1. Use the return URL for display only

If the customer pays and closes the tab, the money is taken but the browser never reaches the return URL. If your code updates the order on the return page, this order stays unpaid forever. The opposite case is worse: if that page doesn't check a signature, anyone can type the URL with success parameters without paying anything.

So the return page only asks the backend for the order status and shows "confirming" until the IPN is in.

## 2. Compute the amount on the backend and sign it

A frontend request can be edited in seconds, so don't take the amount from it. The backend reads the price from the DB, puts it in the payment URL and signs it with HMAC, a signature made with a secret key shared with the gateway. Change the amount in the URL and the signature no longer matches, so the gateway refuses.

## 3. What the IPN handler checks, in order

The codes below follow VNPay:

1. Store the raw callback.
2. Bad signature returns `97`, transaction not found returns `01`.
3. Wrong amount returns `04`. VNPay sends the amount multiplied by 100, so convert before comparing.
4. A transaction already settled returns `02`.
5. Run a conditional UPDATE on the status, then return `00`.
6. If your own system fails, return `99` so the gateway resends.

## Follow-up questions

- **Can the handler send emails and issue tickets?** Better not. It changes the status and replies fast; the rest goes through an outbox.
- **How do you compare signatures?** With `MessageDigest.isEqual`: its timing doesn't depend on where the mismatch is, so it leaks nothing.
- **Trap:** Even a validly signed return URL is not enough to rely on. Once the customer closes the tab it never arrives, and the order is stuck.
