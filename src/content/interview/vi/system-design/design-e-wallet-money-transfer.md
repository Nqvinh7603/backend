---
title: "Thiết kế chức năng chuyển tiền của ví điện tử sao cho không mất tiền, không trừ hai lần?"
level: senior
access: max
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
  wrong:
    - "Bỏ khoá thì hai lệnh ghi đè lên nhau làm mất cập nhật, và `double` làm lệch số lẻ của tiền."
    - "Vẫn là thứ tự theo vai trò: A→B khoá B trước, B→A khoá A trước, hai lệnh vẫn chờ nhau."
    - "Retry xử lý hậu quả chứ không tránh deadlock, và khi tải cao hai lệnh có thể đụng nhau lại nhiều lần."
---

## Trả lời ngắn

Mỗi lần chuyển tiền là một transaction ACID: khoá hai tài khoản theo thứ tự id, kiểm số dư, ghi hai bút toán double-entry, lưu `Idempotency-Key` unique. Sự kiện đi qua outbox.

```mermaid
flowchart TD
  K{"Idempotency-Key<br/>đã có?"} -->|"có"| R["Trả kết quả cũ"]
  K -->|"chưa"| L["Khoá 2 tài khoản<br/>theo thứ tự id"]
  L --> B["Kiểm số dư"]
  B --> E["Ghi 2 bút toán,<br/>cập nhật số dư"]
  E --> O["Commit cùng outbox"]
```

**3 ý phải nói:**

1. Khoá theo thứ tự id để tránh deadlock.
2. Idempotency key unique trong DB.
3. Tiền là số nguyên, không dùng `double`.

## 1. Khoá hai tài khoản theo id tăng dần để tránh deadlock

Tài khoản 7 chuyển cho tài khoản 12, đúng lúc 12 chuyển lại cho 7. Nếu lệnh nào cũng khoá người gửi trước, lệnh thứ nhất giữ 7 và chờ 12, lệnh thứ hai giữ 12 và chờ 7. Hai bên kẹt tới khi database phát hiện deadlock và huỷ một bên.

Khoá theo id tăng dần thì cả hai cùng xin tài khoản 7 trước. Lệnh tới sau chờ ở đó, chưa giữ gì mà lệnh kia cần, nên không có vòng chờ.

## 2. Số dư, bút toán và outbox trong cùng một transaction

```java
@Transactional
public Transfer transfer(String key, long from, long to, long amount) {
    var existing = transferRepo.findByIdempotencyKey(key);
    if (existing.isPresent()) return existing.get().requireSame(from, to, amount); // khác nội dung → 422
    var acc = accountRepo.lockAllByIdOrdered(List.of(Math.min(from, to), Math.max(from, to)));   // Map id → Account
    if (acc.get(from).balance() < amount) throw new InsufficientFunds();
    ledger.debit(acc.get(from), amount); ledger.credit(acc.get(to), amount);
    var t = transferRepo.save(new Transfer(key, from, to, amount));
    outbox.add(new TransferCompleted(t.id()));
    return t;
}
```

Số dư được đọc sau khi đã khoá, nên không lệnh nào sửa được nó giữa lúc kiểm và lúc trừ. Double-entry nghĩa là mỗi lần chuyển có một bút ghi nợ và một bút ghi có, cộng lại bằng 0. Trước đó phải kiểm `amount > 0` và `from != to`.

## 3. Unique constraint chặn hai request trùng `Idempotency-Key`

Người dùng bấm hai lần, hai request song song có thể cùng chưa thấy key. Unique constraint chỉ cho một bên ghi được. Bên thua rollback, gửi lại thì nhận kết quả cũ. Cùng key mà số tiền hay người nhận khác đi thì trả 422.

## Câu hỏi nối tiếp

- **Chuyển giữa hai ngân hàng thì sao?** Dùng saga với outbox, đối soát cuối ngày.
- **Ví merchant nhận tiền liên tục, khoá bị tranh nhiều?** Chia thành nhiều sub-account, số dư là tổng của chúng.
- **Bẫy:** Chỉ gắn `@Transactional` mà không khoá dòng hay kiểm version thì hai lệnh cùng đọc một số dư cũ, lệnh sau ghi đè lệnh trước (lost update).
