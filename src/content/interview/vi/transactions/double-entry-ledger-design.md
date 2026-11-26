---
title: "Thiết kế sổ cái ghi kép (double-entry ledger) cho hệ thống thanh toán/đặt vé thế nào?"
level: senior
access: pro
order: 180
tags: [ledger, money, data-modeling]
posts: [dat-ve-may-bay-booking-ledger-lich-su]
related: [concurrent-seat-booking-no-double-sell, optimistic-locking-version-column]
---

## Trả lời ngắn

Ba bảng: tài khoản (`account`), giao dịch (`ledger_transaction`) và bút toán (`ledger_entry`). Mỗi giao dịch có từ hai bút toán trở lên với số tiền có dấu, bất biến là tổng bút toán của một giao dịch bằng 0. Bút toán chỉ thêm, không sửa, không xoá; sai thì ghi giao dịch đảo. Số dư là tổng bút toán của tài khoản. Tiền lưu bằng `DECIMAL`/`BigDecimal` hoặc số nguyên đơn vị nhỏ nhất, không bao giờ `double`.

## Giải thích sâu

```sql
ledger_transaction(id, type, booking_id, external_ref UNIQUE, created_at)
ledger_entry(id, transaction_id, account_id, amount NUMERIC(19,4), currency)
-- khách trả 1.000.000: +1.000.000 cổng thanh toán giữ hộ, -1.000.000 tiền khách trả trước
```

Vì sao không chỉ dùng hai cột `debit_account`, `credit_account` trên giao dịch: không biểu diễn được giao dịch tách nhiều chân (tiền vé + phí + thuế, hoàn một phần), và truy vấn số dư phải union hai cột. Bút toán riêng cho phép n chân và một công thức số dư duy nhất.

Giữ bất biến cân bằng: trên PostgreSQL dùng constraint trigger `DEFERRABLE INITIALLY DEFERRED` kiểm tra tổng bằng 0 lúc commit; trên MySQL kiểm tra trong code và có truy vấn đối soát định kỳ. `external_ref` unique làm idempotency cho callback cổng thanh toán.

Tài khoản điển hình: tiền cổng giữ hộ, ngân hàng, tiền khách trả trước (nợ phải trả), phí, doanh thu (ghi nhận khi đã bay). Số dư lưu sẵn chỉ khi đo thấy cần, vì nó tạo dòng nóng phải khoá mỗi lần ghi.

Phần đặt vé: tách `booking` thành `booking_direction` (chiều đi/về) và `booking_line` (từng hành khách × chặng) để mỗi dòng có giá, trạng thái, hoàn huỷ riêng. Lưu `total_amount` trên booking là phi chuẩn hoá có chủ đích: đó là số tiền đã chốt với khách tại thời điểm đặt (snapshot), không được đổi khi bảng giá thay đổi, và đọc rất thường xuyên.

## Mẹo trả lời / Câu hỏi nối tiếp

- Vì sao không dùng `double`: nhị phân không biểu diễn chính xác 0.1, cộng dồn sai lệch; dùng `BigDecimal` với `RoundingMode` rõ ràng.
- Ý Senior: lịch sử thay đổi (audit) và sổ cái là hai thứ khác nhau; sổ cái là nguồn sự thật về tiền.
- **Hiểu lầm thường gặp:** cột `balance` cập nhật trực tiếp là đủ. Không có bút toán thì không đối soát và không giải thích được số dư.
