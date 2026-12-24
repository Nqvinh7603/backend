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

The **IPN** is a **signed server-to-server** callback: it is the **source of truth**. The **return URL** goes through the browser, its parameters **can be edited** and it may **never arrive**, so it is **for display only**.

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

## 1. Why not trust the return URL?

Like a customer walking back to the till with a "paid" slip: the slip can be edited. The cashier must trust the bank's message sent straight to them (the IPN).

- Return URL parameters pass through the browser, so users can edit them.
- Many people close the tab before coming back, so the return URL may never arrive.
- The return page only asks the backend and shows "confirming".

## 2. Why does the backend compute the amount?

The frontend is in the user's hands: editing a request to pay **1,000 VND for a 6-million ticket** takes seconds. The backend computes from the DB and signs it with **HMAC** (a signature with a secret key) in the URL; the gateway checks it, so the amount can't be changed.

## 3. In what order does the IPN handler check? (VNPay-style codes)

1. **Store the raw** callback.
2. Bad signature → `97`. Transaction not found → `01`.
3. Amount mismatch (VNPay multiplies by 100) → `04`. Already settled → `02`.
4. **Conditional UPDATE** of the status → `00`.
5. System error → `99` so the gateway resends.

## Follow-up questions

- **Should the handler do much?** No: just change status and reply fast; emails and tickets go via an outbox.
- **How do you compare signatures?** In constant time (`MessageDigest.isEqual`) so response timing leaks nothing.
- **Trap:** "Mark the order paid when the browser hits the return URL." Parameters can be edited, and many users never come back.
