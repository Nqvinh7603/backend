---
title: "Thiết kế sổ cái ghi kép (double-entry ledger) cho hệ thống thanh toán/đặt vé thế nào?"
level: senior
access: pro
order: 460
subtopic: domain-cases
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
  why: "Bút toán chỉ thêm, không sửa, để giữ lịch sử kiểm toán; sai thì ghi giao dịch đảo. Sửa hay xoá tại chỗ làm mất dấu vết và có thể phá bất biến tổng bằng 0."
---

## Trả lời ngắn

Ba bảng **account**, **ledger_transaction**, **ledger_entry**; mỗi giao dịch có ≥ 2 bút toán có dấu với bất biến **tổng bằng 0**. Bút toán **chỉ thêm**; sai thì ghi **giao dịch đảo**.

```mermaid
flowchart TD
  T["ledger_transaction<br/>external_ref unique"] --> E1["entry: ví khách -100"]
  T --> E2["entry: doanh thu +100"]
  E1 --> A["account"]
  E2 --> A
  T -.->|"tổng = 0"| C["Cân bằng"]
```

**3 ý phải nói:**

1. Mỗi transaction **cân bằng về 0**; bút toán **chỉ thêm**, sửa sai bằng **giao dịch đảo**.
2. **Số dư = tổng bút toán** của tài khoản.
3. Tiền dùng **`DECIMAL`/số nguyên**, không bao giờ `double`; **`external_ref` unique** cho idempotency.

## 1. Schema trông thế nào?

```sql
ledger_transaction(id, type, booking_id, external_ref UNIQUE, created_at)
ledger_entry(id, transaction_id, account_id, amount NUMERIC(19,4), currency)
-- khách trả 1.000.000:
--   +1.000.000 tài khoản "cổng thanh toán giữ hộ"
--   -1.000.000 tài khoản "tiền khách trả trước"      → tổng = 0
```

## 2. Sao không dùng hai cột debit/credit trên giao dịch?

- Không biểu diễn được giao dịch **nhiều chân**: tiền vé + phí + thuế, hoàn một phần.
- Tính số dư phải **union hai cột**.

Bút toán riêng cho phép n chân và **một công thức số dư duy nhất**.

## 3. Giữ bất biến cân bằng thế nào?

- **PostgreSQL**: constraint trigger `DEFERRABLE INITIALLY DEFERRED` kiểm tổng bằng 0 lúc commit.
- **MySQL**: kiểm trong code, kèm truy vấn đối soát định kỳ.
- **`external_ref` unique**: idempotency cho callback cổng thanh toán, callback lặp không ghi hai lần.

## 4. Tài khoản và số dư tổ chức sao?

- **Tài khoản điển hình**: tiền cổng giữ hộ, ngân hàng, tiền khách trả trước (nợ phải trả), phí, doanh thu (ghi nhận khi đã bay).
- **Số dư lưu sẵn** chỉ khi đo thấy cần: nó tạo **dòng nóng** phải khoá mỗi lần ghi.

## Câu hỏi nối tiếp

- **Vì sao không `double`?** Nhị phân không biểu diễn chính xác 0.1, cộng dồn sai lệch; dùng `BigDecimal` với `RoundingMode` rõ ràng.
- **Audit log khác sổ cái?** Audit ghi lịch sử thay đổi; sổ cái là nguồn sự thật về tiền.
- **Booking nên tách thế nào?** Xem phần gập.
- **Bẫy:** "Cột `balance` cập nhật trực tiếp là đủ." Không có bút toán thì không đối soát và không giải thích được số dư.

::::deep[Mô hình đặt vé đi cùng sổ cái]
Tách `booking` thành `booking_direction` (chiều đi/về) và `booking_line` (từng hành khách × chặng), để mỗi dòng có giá, trạng thái, hoàn huỷ riêng. Lưu `total_amount` trên booking là **phi chuẩn hoá có chủ đích**: đó là số tiền đã chốt với khách lúc đặt (snapshot), không được đổi khi bảng giá thay đổi, và được đọc rất thường xuyên.
::::
