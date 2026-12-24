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

Chuyển tiền là **một transaction ACID**: **khoá hai tài khoản theo thứ tự id**, kiểm số dư, ghi hai bút toán **double-entry**, lưu **`Idempotency-Key` unique**; sự kiện ra ngoài đi qua **outbox**.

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
3. Tiền là số nguyên, không `double`.

## 1. Vì sao khoá theo thứ tự id?

Giống hai người cùng giành hai cái ghế: nếu ai cũng phải chạm ghế số nhỏ trước thì không ai kẹt chờ nhau.

A→B khoá A rồi chờ B, B→A khoá B rồi chờ A: **deadlock**. Khoá theo id tăng dần thì cả hai cùng khoá tài khoản nhỏ hơn trước.

## 2. Code chuyển tiền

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

**Double-entry**: mỗi transfer có một bút ghi nợ và một bút ghi có, tổng **bằng 0**.

## 3. Idempotency làm ở đâu?

**Unique constraint** trong DB để chính DB chặn hai request song song: bên thua bị rollback, gửi lại thì nhận kết quả cũ. Kiểm trước khi vào: `amount > 0`, `from != to`. Cùng key nhưng nội dung khác trả **422**.

## Câu hỏi nối tiếp

- **Chuyển giữa hai ngân hàng?** Saga + outbox, đối soát cuối ngày.
- **Ví merchant quá nóng?** Chia sub-account.
- **Bẫy:** "`@Transactional` là đủ." Không khoá hay version thì vẫn bị lost update.
