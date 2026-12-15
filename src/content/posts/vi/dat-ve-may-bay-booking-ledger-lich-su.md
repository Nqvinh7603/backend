---
title: "Đặt vé máy bay: booking chiều đi/về, ledger double-entry và lịch sử thay đổi"
description: "Case study hãng bay phần 3: tách booking thành chiều bay và dòng tiền, lưu tiền đúng cách, vé và hành khách, sổ cái ghi kép với constraint cân bằng trong PostgreSQL, optimistic lock bằng version và bảng booking_history, cùng các cách ghi lịch sử khác."
date: 2026-11-18
area: database
level: senior
access: pro
kind: practice
series: backend-advanced
tags: [line-items, double-entry-ledger, money-modeling, optimistic-locking, audit-history]
---

> Cụm bài **Thiết kế database đặt vé máy bay**: [1. Chuyến bay, ghế và overbooking](/posts/thiet-ke-database-dat-ve-may-bay) · [2. Giữ ghế khi đặt đồng thời](/posts/dat-ve-may-bay-giu-ghe-dong-thoi) · **3. Booking, ledger và lịch sử**

:::summary
```mermaid
erDiagram
    BOOKING ||--|{ BOOKING_DIRECTION : "1 hoặc 2 chiều"
    BOOKING_DIRECTION ||--|{ BOOKING_LINE : "vé, phí, VAT"
    BOOKING_DIRECTION ||--o{ TICKET : "mỗi khách một vé"
    LEDGER_TRANSACTION ||--|{ ENTRY : "tổng bằng 0"
```

- Booking = header + chiều bay (`booking_direction`) + dòng tiền (`booking_line`), như hoá đơn có line item.
- Tiền lưu `bigint` theo đơn vị nhỏ nhất + mã tiền tệ; quy tắc làm tròn VAT nằm ở **một** chỗ.
- Sổ cái: mỗi giao dịch ≥ 2 bút toán, tổng bằng 0, chỉ thêm; constraint trigger deferred ép lúc COMMIT.
- Optimistic lock: `UPDATE ... WHERE version = ?` + ghi history cùng transaction; bulk UPDATE đi vòng `@Version`.
- Optimistic lock hợp với booking, không hợp với bộ đếm ghế (bão retry).

**Đọc tiếp nếu:** bạn sắp thiết kế bảng đơn hàng có nhiều phần, sổ cái tiền, hoặc lịch sử thay đổi cho một entity nhiều bên cùng sửa.
:::

::::sheet
### Booking có ba tầng
Như hoá đơn có line item: **header** `booking`, mỗi chiều bay một `booking_direction`, mỗi khoản tiền một `booking_line`. Hoàn chiều về là tìm direction `RETURN`.

```mermaid
flowchart TD
  B["booking: tổng tiền, trạng thái, version"] --> D1["direction AWAY"]
  B --> D2["direction RETURN"]
  D1 --> L1["line: vé, phí, VAT"]
  D2 --> L2["line: vé, phí, VAT"]
  D1 --> T["ticket: mỗi khách một vé"]
```

### Lưu tiền đúng cách
Tiền lưu `bigint` theo **đơn vị nhỏ nhất** kèm mã tiền tệ: 1.500.000đ là `1500000`, USD lưu cent. Không dùng `float`/`double`.

- VAT làm tròn theo dòng khác VAT của tổng: lệch 1 đồng
- Chốt **một** quy tắc làm tròn, viết ở một chỗ
- `total_amount` trên header: denormalize có chủ đích
- Canh tổng bằng CHECK và truy vấn đối soát

### Sổ cái ghi kép
Mỗi giao dịch có **≥ 2 bút toán**, tổng bằng 0 (nợ dương, có âm), **chỉ thêm** không sửa; sai thì ghi giao dịch đảo.

| Sự kiện | Bút toán |
| --- | --- |
| Khách trả 6.820.000đ | Nợ GATEWAY_CLEARING / Có CUSTOMER_PREPAID |
| Tiền về trừ phí 1,1% | Nợ BANK, Nợ GATEWAY_FEE / Có GATEWAY_CLEARING |
| Chuyến đã bay | Nợ CUSTOMER_PREPAID / Có REVENUE |

### DB ép cân bằng
CHECK chỉ nhìn một dòng. PostgreSQL dùng **constraint trigger trì hoãn** tới COMMIT; tổng khác 0 thì cả transaction rollback.

```sql
CREATE CONSTRAINT TRIGGER entry_balanced
  AFTER INSERT ON entry
  DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW
  EXECUTE FUNCTION check_txn_balanced();
-- MySQL: kiểm tra trong code + đối soát
```

### Optimistic lock và lịch sử
Nhiều nguồn cùng sửa booking (khách, IPN, job, tổng đài). Mỗi lần ghi kèm **`WHERE version = ?`**, rồi ghi `booking_history` trong cùng transaction.

| | Optimistic lock |
| --- | --- |
| Booking | Hợp: hiếm khi hai người cùng sửa |
| Bộ đếm ghế chuyến cháy vé | Hại: bão retry |
| Bulk UPDATE, script tay | Đi vòng `@Version` và history |

### Ghi nhớ
- Bảng `entry` nhiều dòng vì tiền về trừ phí có ba chân.
- Tên bảng `ledger_transaction`, không dùng từ khoá `transaction`.
- `UNIQUE (booking_id, version)` trên history thêm một lớp chặn.
- Một lượt đặt vé: TX1 checkout, TX2 khi IPN báo đã trả.
### Điểm phỏng vấn
- Vì sao không lưu tiền bằng double? → Nhị phân, 0,1 + 0,2 ≠ 0,3, sai số cộng dồn.
- Optimistic lock hoạt động thế nào? → `WHERE version = ?`; 0 dòng là có người ghi trước.
- Vì sao không chỉ hai cột nợ/có? → Giao dịch thật có hơn hai chân.
### Lỗi thường gặp
- Job bulk UPDATE sang `EXPIRED` không tăng version, không ghi history.
- Để số CCCD, hộ chiếu dạng plaintext, không mã hoá, trong bảng `passenger`.
- Optimistic lock cho bộ đếm ghế: retry tăng theo bình phương.
::::

## 1. Vấn đề

Bản v1 nhét mọi thứ vào một bảng `booking` có `amount`. Hoàn riêng chiều về không làm được; đối soát cuối ngày lệch 1 đồng vì VAT làm tròn hai kiểu; IPN đánh dấu `PAID` rồi job hết hạn ghi đè thành `EXPIRED`, khách đã trả tiền mà vé bị huỷ.

## 2. Ý chính

Tách booking thành ba tầng: **header** (ai đặt, trạng thái, tổng đã chốt lúc checkout, `version`), **booking_direction** (mỗi chiều một dòng), **booking_line** (vé, phí, VAT). Tổng trên header là denormalize có chủ đích: con số đã gửi sang cổng, canh bằng truy vấn đối soát.

Tiền đi qua **sổ cái ghi kép**: mỗi giao dịch có ít nhất hai **bút toán** (nợ dương, có âm), tổng bằng 0, không sửa hay xoá; sai thì ghi giao dịch đảo.

| Sự kiện | Bút toán |
| --- | --- |
| Khách trả 6.820.000đ qua cổng | Nợ `GATEWAY_CLEARING` / Có `CUSTOMER_PREPAID` |
| Cổng chuyển về sau khi trừ phí 1,1% | Nợ `BANK` 6.744.980, Nợ `GATEWAY_FEE` 75.020 / Có `GATEWAY_CLEARING` 6.820.000 |
| Hoàn chiều về 3.410.000đ | Nợ `CUSTOMER_PREPAID` / Có `GATEWAY_CLEARING` |

### 2.1 Chống ghi đè bằng gì?

| Cách | Dùng khi | Không dùng khi |
| --- | --- | --- |
| Optimistic lock (`version`) | booking: vài bên thỉnh thoảng cùng sửa | bộ đếm ghế: hàng trăm request cùng đọc một version |
| UPDATE có điều kiện (`booked + q <= limit`) | bộ đếm, tồn kho | cần biết ai đổi gì |
| Bảng history ghi cùng transaction | cần lịch sử cho tổng đài, đối soát | chỉ cần "ai sửa lần cuối" |

## 3. Trong SQL

```sql
CREATE TABLE entry (
  txn_id     bigint NOT NULL REFERENCES ledger_transaction,
  account_id int    NOT NULL REFERENCES account,
  amount     bigint NOT NULL CHECK (amount <> 0)          -- nợ dương, có âm, đơn vị nhỏ nhất
);

CREATE FUNCTION check_txn_balanced() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF (SELECT coalesce(sum(amount), 0) FROM entry WHERE txn_id = NEW.txn_id) <> 0 THEN
    RAISE EXCEPTION 'ledger transaction % is not balanced', NEW.txn_id;
  END IF;
  RETURN NULL;
END $$;

CREATE CONSTRAINT TRIGGER entry_balanced AFTER INSERT ON entry
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION check_txn_balanced();
-- giao dịch một bút toán +100: lỗi ở COMMIT. Thêm REVOKE UPDATE, DELETE ON entry.
```

CHECK chỉ nhìn một dòng; trigger trì hoãn chạy lúc COMMIT, khi mọi bút toán đã chèn. MySQL không có, phải đối soát `GROUP BY txn_id HAVING sum(amount) <> 0`. Trong JPA, `@Version` thêm `AND version = ?` và tự tăng; xung đột ném `ObjectOptimisticLockingFailureException`.

::::deep[VAT làm tròn, vé và dữ liệu hành khách]
- **VAT**: 10% trên ba dòng 333.333đ, làm tròn từng dòng được 99.999đ, theo tổng được 100.000đ. Chốt một quy tắc ở một chỗ, lưu số đã làm tròn vào `booking_line`.
- **Vé** lặp `flight_id` có chủ đích, để unique index một phần `(flight_id, seat_code) WHERE status <> 'VOID'` chặn bán một ghế cho hai người khi code giữ ghế có bug.
- **Hành khách** là người đi, không phải tài khoản; số CCCD, hộ chiếu là dữ liệu cá nhân phải bảo vệ (Luật Bảo vệ dữ liệu cá nhân số 91/2025/QH15, hiệu lực từ 01/01/2026): mã hoá cột với khoá trong KMS, che khi log.
- Lượt đặt vé gồm hai transaction: TX1 lúc checkout (booking, giữ ghế, history v1); TX2 khi IPN báo đã trả (version+1 `PAID`, ghế `BOOKED`, ledger). Xuất vé, email đi qua outbox.
::::

## 4. Làm việc với AI

**Giao cho AI:** DDL từ ERD, dữ liệu mẫu cho các ca hoàn tiền, truy vấn đối soát header với dòng, test xung đột version.

**Tự kiểm trong code AI viết:**

- [ ] Tiền là `bigint` đơn vị nhỏ nhất kèm `currency`, không `float`, `double` hay `numeric` không giới hạn.
- [ ] Mọi lần ghi sổ có ít nhất hai bút toán, tổng bằng 0, và DB ép điều đó.
- [ ] `entry` không có đường UPDATE hay DELETE; sửa sai bằng giao dịch đảo.
- [ ] Mọi đường đổi trạng thái booking (kể cả job, script) tăng `version` và ghi history.
- [ ] Mỗi giao dịch cổng ghi sổ một lần (`external_ref` UNIQUE).

## 5. Bài tập

### Bài 1: Duyệt job hết hạn booking

AI viết job chạy mỗi phút, ghi "an toàn vì booking có `@Version`". Tuần đầu có 3 khách đã trả tiền mà vé bị `EXPIRED`, và `booking_history` không có dòng nào cho các lần hết hạn. Tìm lỗi, sửa.

```java
@Modifying
@Query("update Booking b set b.status = 'EXPIRED' where b.status = 'PENDING' and b.payBy < :now")
int expireOverdue(@Param("now") Instant now);
```

::::deep[Lời giải Bài 1]
- Bulk UPDATE JPQL đi vòng persistence context: **không** thêm `AND version = ?`, **không** tăng version, không ghi history. IPN đọc version 1, job đổi thành `EXPIRED` mà version vẫn 1, IPN ghi `PAID` thành công lên trên, hoặc ngược lại tuỳ thứ tự.
- Sửa: `UPDATE booking SET status = 'EXPIRED', version = version + 1 WHERE status = 'PENDING' AND pay_by < now() RETURNING booking_id, version`, rồi ghi `booking_history` cho từng dòng trả về trong cùng transaction. Hoặc đặt trigger ở DB ghi history cho mọi UPDATE.
- IPN đến sau khi đã `EXPIRED` mà tiền đã trừ: không được bỏ qua; ghi sổ và chuyển sang hàng chờ hoàn tiền hoặc xử lý tay.
::::

### Bài 2: Chọn schema sổ cái

AI đề xuất bảng `ledger(txn_id, debit_account, credit_account, amount)`, một dòng mỗi giao dịch, "đơn giản hơn bảng entry". Chọn giữa đề xuất đó và bảng `entry`, nêu lý do.

::::deep[Lời giải Bài 2]
Chọn **bảng `entry`**. Tiền cổng chuyển về sau khi trừ phí có **ba** chân (ngân hàng, phí, cổng); một dòng hai cột không biểu diễn được, phải tách thành hai giao dịch giả và mất liên kết. Với `entry`, số chân tuỳ ý và constraint "tổng bằng 0" ép ở DB.

Bảng hai cột chỉ đủ khi mọi giao dịch đúng hai chân và không có phí, chia tiền hay hoàn một phần; hệ thanh toán thật hầu như không bao giờ như vậy.
::::

## Tóm tắt

- Booking ba tầng: header, chiều bay, dòng tiền; tổng trên header được đối soát.
- Tiền là `bigint` đơn vị nhỏ nhất; làm tròn VAT ở một chỗ.
- Sổ cái: ≥ 2 bút toán, tổng bằng 0, chỉ thêm; DB ép lúc COMMIT.
- Optimistic lock + history cùng transaction; bulk UPDATE phải tự tăng version.
- Bộ đếm ghế dùng UPDATE có điều kiện, không dùng optimistic lock.

Đọc thêm: [Giữ ghế khi đặt đồng thời](/posts/dat-ve-may-bay-giu-ghe-dong-thoi).

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| line item | /laɪn ˈaɪ.təm/ | dòng chi tiết | "Fees and VAT are separate line items under each direction." |
| round trip | /raʊnd trɪp/ | khứ hồi | "A round trip is one booking with two direction rows." |
| minor unit | /ˈmaɪ.nər ˈjuː.nɪt/ | đơn vị tiền nhỏ nhất | "We store money as a bigint in minor units plus a currency code." |
| double-entry | /ˈdʌb.əl ˈen.tri/ | ghi sổ kép | "Every money movement is a double-entry transaction whose entries sum to zero." |
| ledger | /ˈledʒ.ər/ | sổ cái | "Balances are derived from the ledger, never updated in place." |
| append-only | /əˈpend ˈoʊn.li/ | chỉ thêm, không sửa | "Entries are append-only; mistakes are fixed with a reversing transaction." |
| clearing account | /ˈklɪr.ɪŋ əˈkaʊnt/ | tài khoản trung gian | "The gateway clearing account should net to zero after settlement." |
| unearned revenue | /ʌnˈɝːnd ˈrev.ə.nuː/ | doanh thu chưa thực hiện | "Ticket money is unearned revenue until the flight departs." |
| optimistic locking | /ˌɑːp.təˈmɪs.tɪk ˈlɑː.kɪŋ/ | khoá lạc quan | "Optimistic locking works for bookings because concurrent edits are rare." |
| audit trail | /ˈɔː.dɪt treɪl/ | lịch sử thay đổi phục vụ kiểm toán | "The history table gives us an audit trail of every status change." |
| deferred constraint | /dɪˈfɝːd kənˈstreɪnt/ | ràng buộc kiểm tra lúc commit | "A deferred constraint trigger checks that each transaction balances at commit." |
