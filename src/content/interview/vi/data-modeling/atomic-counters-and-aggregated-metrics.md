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

Để DB tự cộng bằng `SET cnt = cnt + 1`, đừng đọc ra Java rồi ghi lại. Dashboard đọc bảng tổng hợp sẵn; đếm user khác nhau thì dùng HyperLogLog.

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

## 1. Lost update khi cộng `views` trong Java

Cột `views` đang là 100, hai người mở bài cùng lúc. `SELECT` thường không khoá dòng nên cả hai request đều đọc được 100, cùng ghi 101, mất một lượt xem.

```java
Post p = repo.findById(id).orElseThrow();   // SAI: hai request cùng đọc 100
p.setViews(p.getViews() + 1);               // cùng ghi 101

@Modifying @Query("update Post p set p.views = p.views + 1 where p.id = :id")
int incrementViews(long id);                // ĐÚNG: DB tự cộng, không mất lượt
```

`UPDATE` thì khoá dòng: request sau chờ request trước commit, rồi cộng trên giá trị mới và ra 102.

## 2. Chia slot khi mọi `UPDATE` dồn vào một dòng

Bài viral khiến các `UPDATE` xếp hàng chờ khoá của cùng một dòng. Có thể tách counter thành N dòng `(post_id, slot)`, ghi vào một slot ngẫu nhiên và `SUM` lại khi đọc. Với lượt xem, `INCR` trong Redis rồi định kỳ ghi xuống DB nhanh hơn, nhưng Redis sập là có thể mất phần chưa ghi.

## 3. Bảng `click_minute` thay cho `COUNT(*)`

`COUNT(*)` chậm dần khi dữ liệu tăng. Gom click trong bộ nhớ, mỗi phút ghi một lần:

```sql
INSERT INTO click_minute VALUES (?, ?, ?)
ON CONFLICT (link_id, minute) DO UPDATE SET cnt = click_minute.cnt + EXCLUDED.cnt;
```

Biểu đồ một ngày của một link chỉ đọc tối đa 1.440 dòng, đổi lại số liệu trễ khoảng một phút.

## 4. HyperLogLog đếm user khác nhau qua nhiều ngày

Một user click cả thứ Hai lẫn thứ Ba sẽ bị tính hai lần nếu cộng số của hai ngày. Dùng `PFADD` vào mỗi ngày một key, rồi `PFCOUNT` trên cả hai key. Sai số chuẩn 0,81%, mỗi key tối đa khoảng 12 KB.

## Câu hỏi nối tiếp

- **Atomic update hay `@Version`?** Atomic cho counter đơn thuần; `@Version` khi sửa nhiều trường theo logic.
- **Cần chính xác tuyệt đối để tính tiền?** Chạy batch đếm từ dữ liệu gốc, không dùng HyperLogLog.
- **Bẫy:** Bọc `synchronized` quanh đoạn đọc rồi ghi chỉ khoá trong một JVM. Chạy hai instance là vẫn mất lượt.
