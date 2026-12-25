---
title: "Cập nhật counter và thống kê click thế nào cho đúng và nhanh?"
level: mid
access: pro
order: 410
subtopic: domain-cases
tier: extended
tags: [counter, lost-update, aggregation, hyperloglog]
posts: [data-modeling-case-study-da-ngon-ngu-sap-xep-lich, quy-trinh-data-modeling-va-table-template]
related: [sql-view-vs-materialized-view, btree-lsm-columnar-storage-engines]
quiz:
  question: "Hai request cùng đọc `views = 100`, mỗi cái tính `views + 1` trong Java rồi `save()`. Kết quả cuối cùng?"
  options:
    - "`views = 102`, vì mỗi request đã cộng đúng 1 lượt"
    - "Một request lỗi deadlock và Spring tự retry nên ra 102"
    - "`views = 101`: mất một lượt (lost update); nên dùng `SET views = views + 1`"
    - "`views = 102`, vì transaction mặc định đã khoá dòng khi đọc"
  answer: 2
  why: "Đọc-sửa-ghi trong Java để hai request ghi đè nhau. Transaction mặc định không khoá dòng khi `SELECT`, nên phải cập nhật atomic trong DB hoặc dùng `@Version`."
  wrong:
    - "Cả hai đều tính từ 100 nên cùng ghi 101; lượt ghi sau đè lên lượt ghi trước."
    - "Không có deadlock: `SELECT` thường không khoá dòng, hai `UPDATE` chạy lần lượt. Spring cũng không tự retry."
    - "Transaction mặc định không khoá dòng khi đọc; muốn khoá phải viết `SELECT ... FOR UPDATE`."
---

## Trả lời ngắn

**Đừng đọc-sửa-ghi trong Java** (mất lượt vì **lost update**): cập nhật **nguyên tử** `SET cnt = cnt + 1`. Dashboard đọc **bảng tổng hợp sẵn**; đếm user khác nhau dùng **HyperLogLog**.

```mermaid
flowchart TD
  E["Sự kiện click"] --> C["UPDATE cnt = cnt + 1"]
  C -->|"dòng quá nóng"| S["Chia slot / Redis<br/>rồi flush"]
  E --> R["Tổng hợp theo phút/giờ"]
  R --> D["Dashboard"]
  E -->|"đếm user khác nhau"| H["HyperLogLog"]
```

**3 ý phải nói:**

1. Cộng nguyên tử ngay trong DB.
2. Dòng quá nóng thì chia slot hoặc dùng Redis.
3. Dashboard đọc bảng tổng hợp.

## 1. Lost update xảy ra thế nào?

Giống hai người cùng xem bảng điểm ghi 100, mỗi người tự cộng 1 rồi ghi đè "101": mất một lượt.

```java
Post p = repo.findById(id).orElseThrow();   // SAI: hai request cùng đọc 100
p.setViews(p.getViews() + 1);               // cùng ghi 101

@Modifying @Query("update Post p set p.views = p.views + 1 where p.id = :id")
int incrementViews(long id);                // ĐÚNG: DB tự cộng, không mất lượt
```

## 2. Counter quá nóng thì sao?

Bài viral làm **một dòng thành điểm tranh khoá**.
- **Chia slot**: N dòng `(post_id, slot)`, cộng vào một slot ngẫu nhiên, đọc thì `SUM`.
- **Đếm trong Redis** (`INCR`) rồi ghi xuống DB định kỳ.

## 3. Vì sao dashboard cần bảng tổng hợp?

`COUNT(*)` trên hàng triệu click chậm dần theo dữ liệu. Gom theo phút:

```sql
INSERT INTO click_minute VALUES (?, ?, ?)
ON CONFLICT (link_id, minute) DO UPDATE SET cnt = click_minute.cnt + EXCLUDED.cnt;
```

Dashboard một ngày chỉ cộng 1.440 dòng; đổi lại số liệu trễ tối đa một phút. Đếm user khác nhau không cộng dồn được giữa các ngày: dùng HyperLogLog (Redis `PFADD`), sai số khoảng 1%, vài KB bộ nhớ.

## Câu hỏi nối tiếp

- **Atomic update hay `@Version`?** Atomic cho counter đơn thuần; `@Version` khi sửa nhiều trường theo logic.
- **Cần chính xác tuyệt đối (tính tiền)?** Chạy batch đếm chính xác, không dùng HyperLogLog.
- **Bẫy:** "`synchronized` trong Java giải quyết lost update." Không, khi có nhiều instance ứng dụng.
