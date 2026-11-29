---
title: "Thiết kế sổ cái ghi kép (double-entry ledger) cho hệ thống thanh toán/đặt vé thế nào?"
level: senior
access: pro
order: 360
subtopic: concurrency-control
tags: [ledger, money, data-modeling]
posts: [dat-ve-may-bay-booking-ledger-lich-su]
related: [concurrent-seat-booking-no-double-sell, optimistic-locking-version-column]
---

## Trả lời ngắn

Ba bảng: **tài khoản** (`account`), **giao dịch** (`ledger_transaction`), **bút toán** (`ledger_entry`). Mỗi giao dịch có **từ hai bút toán trở lên** với số tiền có dấu; bất biến: **tổng bút toán của một giao dịch bằng 0**. Bút toán **chỉ thêm**, không sửa, không xoá; sai thì ghi **giao dịch đảo**. Số dư là tổng bút toán của tài khoản. Tiền lưu bằng `DECIMAL`/`BigDecimal` hoặc số nguyên đơn vị nhỏ nhất, **không bao giờ `double`**.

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

## Tóm tắt

- Account, transaction, entry; mỗi transaction cân bằng về 0.
- Bút toán chỉ thêm; sửa sai bằng giao dịch đảo.
- Số dư = tổng bút toán.
- Tiền: `DECIMAL`/số nguyên, không `double`; `external_ref` unique cho idempotency.

## Câu hỏi nối tiếp

- **Vì sao không `double`?** Nhị phân không biểu diễn chính xác 0.1, cộng dồn sai lệch; dùng `BigDecimal` với `RoundingMode` rõ ràng.
- **Audit log khác sổ cái?** Audit ghi lịch sử thay đổi; sổ cái là nguồn sự thật về tiền.
- **Booking nên tách thế nào?** Xem phần gập.
- **Bẫy:** "Cột `balance` cập nhật trực tiếp là đủ." Không có bút toán thì không đối soát và không giải thích được số dư.

::::deep[Mô hình đặt vé đi cùng sổ cái]
Tách `booking` thành `booking_direction` (chiều đi/về) và `booking_line` (từng hành khách × chặng), để mỗi dòng có giá, trạng thái, hoàn huỷ riêng. Lưu `total_amount` trên booking là **phi chuẩn hoá có chủ đích**: đó là số tiền đã chốt với khách lúc đặt (snapshot), không được đổi khi bảng giá thay đổi, và được đọc rất thường xuyên.
::::
