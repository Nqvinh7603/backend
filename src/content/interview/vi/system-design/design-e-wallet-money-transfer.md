---
title: "Thiết kế chức năng chuyển tiền của ví điện tử sao cho không mất tiền, không trừ hai lần?"
level: senior
access: pro
order: 240
tags: [classic-design, e-wallet, transaction, idempotency]
posts: [du-an-miniwallet-vi-dien-tu]
related: [prioritize-nfr-wallet-vs-social-network, pet-project-end-to-end-wallet, booking-system-data-model]
---

## Trả lời ngắn

Chuyển tiền là một transaction ACID trong database quan hệ: khoá hai dòng tài khoản theo thứ tự id cố định, kiểm tra số dư, ghi hai bút toán double-entry vào `ledger_entry` và cập nhật số dư, cùng lưu `Idempotency-Key` có ràng buộc unique. Request gửi lại cùng key nhận lại kết quả cũ; sự kiện ra ngoài (thông báo, analytics) đi qua outbox. Tiền lưu bằng số nguyên đơn vị nhỏ nhất hoặc `DECIMAL`, không bao giờ `double`.

## Giải thích sâu

**NFR:** correctness và durability trên hết (không lost update, không nhân đôi, RPO 0), audit đầy đủ; latency p99 < 300 ms là đủ.

**Data model:** `account(id, balance, version)`, `ledger_entry(id, transfer_id, account_id, amount, created_at)`, `transfer(id, idempotency_key UNIQUE, status, ...)`, `outbox(...)`. Bất biến: tổng `amount` của mỗi transfer bằng 0, số dư bằng tổng các bút toán.

```java
@Transactional
public Transfer transfer(String key, long from, long to, long amount) {
    var existing = transferRepo.findByIdempotencyKey(key);
    if (existing.isPresent()) return existing.get();
    var ids = List.of(Math.min(from, to), Math.max(from, to));
    var accounts = accountRepo.lockAllByIdOrdered(ids); // SELECT ... FOR UPDATE
    var src = accounts.get(from);
    if (src.balance() < amount) throw new InsufficientFunds();
    ledger.debit(src, amount); ledger.credit(accounts.get(to), amount);
    var t = transferRepo.save(new Transfer(key, from, to, amount)); // unique key
    outbox.add(new TransferCompleted(t.id()));
    return t;
}
```

**Lock:** không khoá thì hai transaction cùng đọc số dư cũ và ghi đè (lost update). Pessimistic (`FOR UPDATE`) hợp khi tranh chấp nhiều; optimistic (`version`) hợp khi ít, lệnh thua retry. Khoá theo thứ tự id để A→B và B→A không deadlock.

**Idempotency:** unique constraint để database, không phải code, chặn hai request song song; cùng key nhưng nội dung khác thì trả 422.

**Job định kỳ (trả góp) chạy hai lần:** key cố định `installment-{id}` và update có điều kiện `WHERE status = 'DUE'`; ShedLock chỉ giảm chạy trùng, không thay được hai điều này. Chia 1.000.000 đ thành 3 kỳ: 333.333 + 333.333 + 333.334, kỳ cuối nhận phần dư.

## Mẹo trả lời / Câu hỏi nối tiếp

- Nối tiếp: "Chuyển tiền giữa hai service/ngân hàng?" — saga + outbox, trạng thái trung gian, đối soát cuối ngày.
- Ý ghi điểm: hot account (ví merchant) — chia sub-account hoặc gộp bút toán theo lô.
- Đọc lịch sử giao dịch từ replica được; số dư dùng để quyết định thì đọc từ primary trong transaction.
- **Hiểu lầm thường gặp:** `@Transactional` là đủ. Ở READ COMMITTED, không có lock hoặc version vẫn bị lost update.
