---
status: hidden
title: "Thiết kế sổ cái ghi kép (double-entry ledger) cho hệ thống thanh toán/đặt vé thế nào?"
level: senior
access: pro
order: 460
subtopic: domain-cases
tier: extended
tags: [ledger, money, data-modeling]
posts: [dat-ve-may-bay-booking-ledger-lich-su]
related: [concurrent-seat-booking-no-double-sell, optimistic-locking-version-column]
quiz:
  question: "Một bút toán trong sổ cái ghi sai số tiền. Sửa thế nào cho đúng?"
  options:
    - "`UPDATE` số tiền của bút toán đó cho đúng"
    - "`DELETE` bút toán sai và tính lại cột số dư"
    - "Sửa cột `balance` của tài khoản, giữ nguyên bút toán"
    - "Ghi một giao dịch đảo bù lại, rồi ghi giao dịch đúng"
  answer: 3
  why: "Bút toán chỉ thêm, không sửa, để giữ lịch sử kiểm toán; sai thì ghi giao dịch đảo. Sửa hay xoá tại chỗ làm mất dấu vết và có thể phá invariant tổng bằng 0."
  wrong:
    - "Bút toán chỉ thêm, không sửa. `UPDATE` tại chỗ xoá mất dấu vết con số cũ mà kiểm toán cần."
    - "Xoá bút toán làm mất lịch sử, và giao dịch chỉ còn một vế sẽ không còn tổng bằng 0."
    - "Số dư phải suy ra từ bút toán. Sửa riêng `balance` thì nó lệch với tổng bút toán, đối soát sẽ sai."
---

## Trả lời ngắn

Ba bảng `account`, `ledger_transaction`, `ledger_entry`. Mỗi giao dịch có ít nhất hai bút toán có dấu, cộng lại bằng 0. Bút toán chỉ thêm, không sửa.

```mermaid
flowchart TD
  T["ledger_transaction<br/>external_ref unique"] --> E1["entry: ví khách -100"]
  T --> E2["entry: doanh thu +100"]
  E1 --> A["account"]
  E2 --> A
  T -.->|"tổng = 0"| C["Cân bằng"]
```

**3 ý phải nói:**

1. Mỗi giao dịch cân bằng về 0.
2. Số dư = tổng bút toán.
3. Sửa sai bằng giao dịch đảo.

## 1. Mỗi giao dịch ghi ít nhất hai bút toán có tổng bằng 0

Khách trả trước 1.000.000 đồng qua cổng thanh toán. Cổng đang giữ hộ bạn số tiền đó, còn bạn nợ khách phần dịch vụ. Sổ cái ghi cả hai vế trong một giao dịch:

```sql
ledger_transaction(id, type, external_ref UNIQUE, created_at)
ledger_entry(id, transaction_id, account_id, amount NUMERIC(19,4), currency)
-- khách trả 1.000.000:
--   +1.000.000 "tiền cổng thanh toán giữ hộ"
--   -1.000.000 "tiền khách trả trước"   → tổng = 0
```

Tổng khác 0 nghĩa là ghi thiếu hoặc sai một vế.

## 2. Sửa bút toán sai bằng giao dịch đảo

Giả sử giao dịch trên đáng ra là 900.000. Bạn ghi một giao dịch đảo với −1.000.000 và +1.000.000 để bù hết giao dịch sai, rồi ghi giao dịch mới 900.000. Kiểm toán thấy đủ cả ba lần ghi.

`UPDATE` hay `DELETE` tại chỗ thì mất dấu vết đó. Vì vậy đừng cấp hai quyền này cho user của ứng dụng.

## 3. Database kiểm tổng bằng 0 và chặn callback lặp

PostgreSQL kiểm tổng lúc commit bằng constraint trigger khai `DEFERRABLE INITIALLY DEFERRED`, vì mới ghi một vế thì tổng chưa bằng 0. MySQL không hoãn được, nên kiểm trong code và thêm job đối soát.

Cổng thanh toán có thể gửi lặp một callback; `external_ref` unique từ chối lần thứ hai. Số tiền lưu bằng `NUMERIC` và `BigDecimal`; `double` có sai số làm tròn.

## Câu hỏi nối tiếp

- **Có nên lưu sẵn cột số dư?** Chỉ khi đo thấy cộng bút toán quá chậm. Cột đó tạo ra dòng nóng, mỗi lần ghi đều phải khoá.
- **Audit log khác sổ cái thế nào?** Audit log ghi ai đã đổi gì; sổ cái là nguồn sự thật về tiền.
- **Bẫy:** Chỉ có cột `balance` rồi cộng trừ thẳng vào đó. Khi khách hỏi vì sao số dư lệch 50.000, bạn không có dữ liệu nào để trả lời.
