---
title: "Phân trang trong MyBatis: tự viết LIMIT/OFFSET, dùng PageHelper hay keyset? Bẫy hay gặp là gì?"
level: mid
access: pro
order: 660
subtopic: mybatis
tags: [mybatis, pagination, pagehelper, keyset]
posts: [mybatis-nang-cao-dynamic-sql-cache-batch]
related: [offset-vs-keyset-pagination, mybatis-n-plus-one-nested-select, spring-data-pagination-pageable]
quiz:
  question: "Code gọi `PageHelper.startPage(1, 20)`, rồi `if (!active) return List.of();`, rồi mới gọi mapper. Chuyện gì có thể xảy ra?"
  options:
    - "Không sao: PageHelper tự huỷ khi method kết thúc"
    - "Lỗi biên dịch vì thiếu mapper ngay sau `startPage`"
    - "Mapper được gọi hai lần: một lần đếm, một lần lấy trang"
    - "Trang 1 bị gắn nhầm vào câu SQL khác chạy sau trên cùng thread"
  answer: 3
  why: "`startPage` lưu thông tin trang trong ThreadLocal và chỉ xoá khi câu SQL kế tiếp chạy. Return sớm thì thông tin còn lại, và câu khác chạy sau trên thread đó bị thêm LIMIT."
  wrong:
    - "PageHelper không biết method đã kết thúc: thông tin trang nằm trong ThreadLocal tới khi có một câu SQL chạy."
    - "`startPage` chỉ là một lời gọi static bình thường; compiler không kiểm tra câu lệnh nào đứng sau nó."
    - "Chạy `COUNT` rồi lấy trang là việc PageHelper vẫn làm khi mapper được gọi. Ở đây return sớm nên mapper chưa hề chạy."
---

## Trả lời ngắn

MyBatis không tự phân trang. Ba cách: tự viết **`LIMIT/OFFSET`**, plugin **PageHelper** tự thêm `LIMIT` và câu `COUNT`, hoặc **keyset** (`WHERE id > ?`) cho bảng lớn.

```mermaid
flowchart TD
  Q{"Cần gì?"} -->|"số trang, vài trang đầu"| O["LIMIT/OFFSET hoặc PageHelper"]
  Q -->|"cuộn vô hạn, bảng lớn"| K["Keyset: WHERE id > ? LIMIT 20"]
  O --> C["Thêm một câu COUNT"]
  K --> N["Không COUNT, không nhảy trang"]
```

**3 ý phải nói:**

1. `OFFSET` càng sâu càng chậm.
2. PageHelper dùng ThreadLocal: `startPage` đặt ngay trước mapper.
3. `ORDER BY` phải theo một cột duy nhất.

## 1. Vì sao trang sâu chậm?

Giống đếm 100.000 tờ giấy rồi mới lấy 20 tờ. `OFFSET 100000` đọc rồi bỏ 100.000 dòng.

```sql
SELECT id, name FROM users ORDER BY id LIMIT 20 OFFSET 100000; -- đọc 100.020 dòng
SELECT id, name FROM users WHERE id > ? ORDER BY id LIMIT 20;  -- nhảy thẳng qua index
```

## 2. PageHelper hoạt động thế nào?

- `PageHelper.startPage(page, size)` lưu thông tin trang vào **ThreadLocal** (biến riêng của từng thread).
- Câu SQL kế tiếp bị plugin chặn lại: thêm `LIMIT`, chạy thêm `SELECT COUNT(*)`.
- Chạy xong thì xoá ThreadLocal.

Nếu không có câu SQL nào chạy sau `startPage`, thông tin trang còn đó và gắn vào câu khác.

## 3. Chọn cách nào?

| Màn hình | Cách |
| --- | --- |
| Trang quản trị, ít trang | PageHelper hoặc `LIMIT/OFFSET` |
| Cuộn vô hạn, app mobile | keyset |
| Bảng hàng chục triệu dòng | keyset, bỏ tổng số trang |

## Câu hỏi nối tiếp

- **`COUNT(*)` chậm trên bảng lớn?** Hiện "hơn 10.000", hoặc tắt count (`startPage(page, size, false)`).
- **Trang có JOIN collection?** Phân trang bảng cha trước, rồi nạp con bằng `IN`.
- **Bẫy:** "`ORDER BY created_at` là đủ." Hai dòng trùng giờ thì đổi chỗ giữa các trang; thêm `id`.
