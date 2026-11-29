---
title: "Cập nhật bộ đếm và thống kê click thế nào cho đúng và nhanh?"
level: mid
access: pro
order: 410
subtopic: domain-cases
tags: [counter, lost-update, aggregation, hyperloglog]
posts: [data-modeling-case-study-da-ngon-ngu-sap-xep-lich, quy-trinh-data-modeling-va-table-template]
related: [sql-view-vs-materialized-view, btree-lsm-columnar-storage-engines]
---

## Trả lời ngắn

**Đừng đọc-sửa-ghi trong Java**: hai request đọc cùng giá trị, cùng cộng một, cùng ghi, mất một lượt (**lost update**). Dùng cập nhật **nguyên tử** `SET cnt = cnt + 1`, hoặc `@Version`. Dashboard không nên `COUNT(*)` bảng sự kiện mỗi lần mở: **tổng hợp trước** theo phút/giờ. Đếm người dùng khác nhau trên hàng tỷ sự kiện: **HyperLogLog**.

## 1. Lost update xảy ra thế nào?

```java
// SAI: hai thread cùng đọc 10, cùng ghi 11
Post p = repo.findById(id).orElseThrow();
p.setViews(p.getViews() + 1);

// ĐÚNG: nguyên tử trong DB
@Modifying
@Query("update Post p set p.views = p.views + 1 where p.id = :id")
int incrementViews(long id);
```

## 2. Bộ đếm quá nóng thì sao?

Một bài viral làm **một dòng thành điểm tranh khoá**.

- **Chia slot**: N dòng `(post_id, slot)`, cộng ngẫu nhiên vào một slot, đọc thì `SUM`.
- **Đếm trong Redis** (`INCR`) rồi flush định kỳ xuống DB.

## 3. Vì sao dashboard cần tổng hợp trước?

`COUNT(*)` tăng tuyến tính theo số sự kiện (2 triệu click khoảng 200 ms), mà dashboard mở liên tục.

```sql
-- click_minute(link_id, minute, cnt), upsert theo batch
INSERT INTO click_minute VALUES (?, ?, ?)
ON CONFLICT (link_id, minute) DO UPDATE SET cnt = click_minute.cnt + EXCLUDED.cnt;
-- dashboard một ngày chỉ cộng 1.440 dòng
```

Đổi lại: dữ liệu **trễ tới một phút** và phải xử lý sự kiện đến muộn.

## 4. Đếm số user khác nhau thế nào?

Số user khác nhau **không cộng dồn được** giữa các ngày (cùng một user nhiều ngày), và đếm chính xác tốn bộ nhớ theo số user.

| Cách | Bộ nhớ | Sai số |
|---|---|---|
| Đếm chính xác | Theo số user | 0 |
| HyperLogLog (Redis `PFADD`/`PFMERGE`, `postgresql-hll`, ClickHouse `uniq`) | Vài KB mỗi sketch | ~1% |

Gộp 30 sketch ngày ra ước lượng 30 ngày. Cần chính xác tuyệt đối (tính tiền) thì chạy batch.

## Tóm tắt

- Bộ đếm: `SET cnt = cnt + 1` trong DB, không đọc-sửa-ghi.
- Dòng nóng: chia slot hoặc Redis rồi flush.
- Dashboard: bảng tổng hợp theo phút/giờ.
- Distinct trên dữ liệu lớn: HyperLogLog.

## Câu hỏi nối tiếp

- **Atomic update hay optimistic lock?** Atomic cho bộ đếm đơn thuần; `@Version` khi sửa nhiều trường theo logic.
- **Nên chốt gì trước khi chọn thiết kế?** Độ tươi chấp nhận được (1 phút?); tách luồng ghi sự kiện (append-only, có thể qua Kafka) khỏi luồng đọc thống kê.
- **Bẫy:** "`synchronized` trong Java giải quyết lost update." Không, khi có nhiều instance ứng dụng.
