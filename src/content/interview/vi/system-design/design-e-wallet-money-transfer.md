---
title: "Thiết kế chức năng chuyển tiền của ví điện tử sao cho không mất tiền, không trừ hai lần?"
level: senior
access: pro
order: 580
subtopic: classic-designs
tags: [classic-design, e-wallet, transaction, idempotency]
posts: [du-an-miniwallet-vi-dien-tu]
related: [prioritize-nfr-wallet-vs-social-network, pet-project-end-to-end-wallet, booking-system-data-model, double-entry-ledger-design]
quiz:
  question: "Hai lệnh A→B và B→A chạy cùng lúc, mỗi lệnh khoá tài khoản gửi trước. Làm sao tránh deadlock mà vẫn giữ một transaction ACID?"
  options:
    - "Luôn khoá hai tài khoản theo thứ tự id tăng dần"
    - "Bỏ khoá, cộng trừ số dư bằng `double` cho nhanh"
    - "Khoá tài khoản nhận trước rồi mới khoá tài khoản gửi"
    - "Retry vô hạn mỗi khi DB báo deadlock là đủ"
  answer: 0
  why: "Khoá theo thứ tự id thì cả hai lệnh cùng khoá tài khoản nhỏ hơn trước, nên không thể chờ vòng tròn. Khoá tài khoản nhận trước vẫn là một thứ tự theo vai trò, nên A→B và B→A vẫn ngược nhau."
---

## Trả lời ngắn

Chuyển tiền là **một transaction ACID**: **khoá hai tài khoản theo thứ tự id**, kiểm số dư, ghi hai bút toán **double-entry** vào `ledger_entry`, cập nhật số dư, lưu **`Idempotency-Key` unique**; sự kiện ra ngoài đi qua **outbox**.

```mermaid
flowchart TD
  K{"Idempotency-Key<br/>đã có?"} -->|"có"| R["Trả kết quả cũ"]
  K -->|"chưa"| L["Khoá 2 tài khoản<br/>theo thứ tự id"]
  L --> B["Kiểm số dư"]
  B --> E["Ghi 2 bút toán,<br/>cập nhật số dư"]
  E --> O["Commit cùng outbox"]
```

**3 ý phải nói:**

1. Một transaction: **khoá theo thứ tự id** để A→B và B→A không deadlock; **double-entry**, tổng `amount` mỗi transfer **bằng 0**.
2. **`Idempotency-Key` unique trong DB**: gửi lại cùng key nhận lại kết quả cũ; sự kiện ra ngoài qua **outbox**.
3. Tiền là **số nguyên đơn vị nhỏ nhất** hoặc `DECIMAL`, không bao giờ `double`; NFR số một là **đúng và bền** (RPO 0).

## 1. NFR nào quan trọng nhất?

- **Đúng và bền**: không lost update, không nhân đôi, RPO 0.
- **Audit** đầy đủ.
- Latency p99 < 300 ms là đủ.

## 2. Data model và bất biến

- `account(id, balance, version)`, `ledger_entry(id, transfer_id, account_id, amount, created_at)`, `transfer(id, idempotency_key UNIQUE, status, …)`, `outbox(…)`.
- Bất biến: tổng `amount` của mỗi transfer **bằng 0**; số dư bằng **tổng các bút toán**.

## 3. Code chuyển tiền

```java
@Transactional
public Transfer transfer(String key, long from, long to, long amount) {
    var existing = transferRepo.findByIdempotencyKey(key);
    if (existing.isPresent()) return existing.get();          // gửi lại → kết quả cũ
    var accounts = accountRepo.lockAllByIdOrdered(            // SELECT … FOR UPDATE
        List.of(Math.min(from, to), Math.max(from, to)));
    if (accounts.get(from).balance() < amount) throw new InsufficientFunds();
    ledger.debit(accounts.get(from), amount); ledger.credit(accounts.get(to), amount);
    var t = transferRepo.save(new Transfer(key, from, to, amount)); // unique key
    outbox.add(new TransferCompleted(t.id()));
    return t;
}
```

## 4. Vì sao phải khoá, và khoá kiểu gì?

- Không khoá: hai transaction cùng đọc số dư cũ rồi ghi đè (**lost update**).
- **Pessimistic** (`FOR UPDATE`): hợp khi tranh chấp nhiều.
- **Optimistic** (`version`): hợp khi ít tranh chấp, lệnh thua retry.
- Khoá **theo thứ tự id** để A→B và B→A không deadlock.

## 5. Idempotency làm ở đâu?

- **Unique constraint** để chính DB chặn hai request song song, không dựa vào code.
- Cùng key nhưng nội dung khác → **422**.

## Câu hỏi nối tiếp

- **Chuyển giữa hai service/ngân hàng?** Saga + outbox, trạng thái trung gian, đối soát cuối ngày.
- **Hot account (ví merchant)?** Chia sub-account hoặc gộp bút toán theo lô.
- **Bẫy:** "`@Transactional` là đủ." Ở READ COMMITTED, không có lock hoặc version vẫn bị lost update.

::::deep[Job trả góp chạy hai lần, chia tiền lẻ, đọc từ replica]
- **Job chạy trùng**: key cố định `installment-{id}` và update có điều kiện `WHERE status = 'DUE'`. ShedLock chỉ giảm khả năng chạy trùng, không thay được hai điều này.
- **Chia 1.000.000 đ thành 3 kỳ**: 333.333 + 333.333 + 333.334, kỳ cuối nhận phần dư để tổng khớp.
- **Đọc**: lịch sử giao dịch đọc từ replica được; số dư dùng để **quyết định** thì đọc từ primary trong transaction.
::::
