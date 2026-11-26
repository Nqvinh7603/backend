---
title: "Cập nhật bộ đếm và thống kê click thế nào cho đúng và nhanh?"
level: mid
access: pro
order: 1110
tags: [counter, lost-update, aggregation, hyperloglog]
posts: [data-modeling-case-study-da-ngon-ngu-sap-xep-lich, quy-trinh-data-modeling-va-table-template]
related: [sql-view-vs-materialized-view, btree-lsm-columnar-storage-engines]
---

## Trả lời ngắn

Không read-modify-write trong Java: hai request đọc cùng giá trị, cùng cộng một, cùng ghi, nên mất một lượt (lost update). Dùng cập nhật nguyên tử `UPDATE ... SET cnt = cnt + 1`, hoặc `@Version` để một bên thất bại và thử lại. Dashboard không nên `COUNT(*)` trên bảng sự kiện mỗi lần mở; tổng hợp trước theo phút/giờ. Đếm người dùng khác nhau trên hàng tỷ sự kiện thì dùng HyperLogLog.

## Giải thích sâu

### Lost update

```java
// SAI: hai thread cùng đọc 10, cùng ghi 11
Post p = repo.findById(id).orElseThrow();
p.setViews(p.getViews() + 1);

// ĐÚNG: nguyên tử trong DB
@Modifying
@Query("update Post p set p.views = p.views + 1 where p.id = :id")
int incrementViews(long id);
```

Bộ đếm rất nóng (một bài viral) thì một dòng thành điểm tranh khoá. Giải pháp: chia thành N dòng con `(post_id, slot)` và cộng ngẫu nhiên vào một slot, đọc thì `SUM`; hoặc đếm trong Redis (`INCR`) rồi flush định kỳ xuống DB.

### Tổng hợp trước

`COUNT(*)` tăng tuyến tính theo số sự kiện (2 triệu click ~200 ms) mà dashboard mở liên tục. Bảng `click_minute(link_id, minute, cnt)` cập nhật bằng upsert theo batch: dashboard một ngày chỉ cộng 1.440 dòng. Đổi lại dữ liệu trễ tới một phút và cần xử lý sự kiện đến muộn.

### Đếm khác nhau (distinct)

Số user khác nhau không cộng dồn được giữa các ngày (cùng một user xuất hiện nhiều ngày) và đếm chính xác tốn bộ nhớ theo số user. HyperLogLog: mỗi ngày một sketch vài KB, gộp 30 sketch ra ước lượng 30 ngày với sai số ~1% (Redis `PFADD`/`PFMERGE`, extension `postgresql-hll`, ClickHouse `uniq`). Cần chính xác tuyệt đối (tính tiền) thì chạy batch.

## Mẹo trả lời / Câu hỏi nối tiếp

- Hỏi tiếp: "Optimistic hay atomic update?" — atomic cho bộ đếm đơn thuần; `@Version` khi cập nhật nhiều trường theo logic.
- Ý Senior: tách luồng ghi sự kiện (append-only, có thể qua Kafka) khỏi luồng đọc thống kê.
- Nêu rõ độ tươi chấp nhận được (1 phút?) trước khi chọn thiết kế.
- **Hiểu lầm thường gặp:** `synchronized` trong Java giải quyết lost update — không, khi có nhiều instance ứng dụng.
