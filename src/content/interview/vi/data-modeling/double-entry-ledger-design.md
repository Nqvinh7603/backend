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

Ba bảng **account**, **ledger_transaction**, **ledger_entry**; mỗi giao dịch có ít nhất 2 bút toán có dấu, **tổng bằng 0**. Bút toán **chỉ thêm**; sai thì ghi **giao dịch đảo**.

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

## 1. Ghi kép là gì?

Giống chuyển tiền giữa hai túi áo: túi này bớt 100 thì túi kia thêm 100, tổng không đổi. Tiền không tự sinh ra hay mất đi.

```sql
ledger_transaction(id, type, external_ref UNIQUE, created_at)
ledger_entry(id, transaction_id, account_id, amount NUMERIC(19,4), currency)
-- khách trả 1.000.000:
--   +1.000.000 "tiền cổng thanh toán giữ hộ"
--   -1.000.000 "tiền khách trả trước"   → tổng = 0
```

## 2. Vì sao không sửa bút toán?

- Sổ cái là **lịch sử kiểm toán**: sửa hay xoá tại chỗ làm mất dấu vết.
- Sai số tiền: ghi giao dịch **đảo** bù lại, rồi ghi giao dịch đúng.
- Chặn bằng quyền: user của ứng dụng không có `UPDATE`, `DELETE`.

## 3. Giữ đúng thế nào?

- **Tổng bằng 0**: PostgreSQL kiểm lúc commit bằng constraint trigger hoãn (`DEFERRABLE`); MySQL kiểm trong code kèm job đối soát.
- **`external_ref` unique**: callback cổng thanh toán lặp lại không ghi hai lần.
- Tiền dùng `NUMERIC`/`BigDecimal`, không bao giờ `double`.

## Câu hỏi nối tiếp

- **Có lưu sẵn cột số dư?** Chỉ khi đo thấy cần: nó tạo dòng nóng phải khoá mỗi lần ghi.
- **Audit log khác sổ cái?** Audit ghi lịch sử thay đổi; sổ cái là nguồn sự thật về tiền.
- **Bẫy:** "Cột `balance` cập nhật trực tiếp là đủ." Không có bút toán thì không đối soát và không giải thích được số dư.
