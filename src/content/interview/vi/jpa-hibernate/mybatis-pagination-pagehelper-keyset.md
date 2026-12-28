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

MyBatis không tự phân trang. Bạn viết `LIMIT/OFFSET`, hoặc nhờ plugin PageHelper thêm `LIMIT` và câu `COUNT`. Bảng lớn thì dùng keyset (`WHERE id > ?`).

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

## 1. `OFFSET` lớn đọc thừa dòng, keyset thì không

Mỗi trang 20 dòng thì trang 5.001 thành `OFFSET 100000`. DB phải đi qua đủ 100.000 dòng đầu rồi bỏ hết. Keyset thì nhớ id cuối của trang trước và đi tiếp từ đó:

```sql
SELECT id, name FROM users ORDER BY id LIMIT 20 OFFSET 100000; -- đọc 100.020 dòng
SELECT id, name FROM users WHERE id > ? ORDER BY id LIMIT 20;  -- nhảy thẳng qua index
```

Cái giá của keyset là chỉ đi tới trang kế, không nhảy thẳng tới trang 37 được.

## 2. Return sớm sau `startPage` làm sai câu SQL khác

`PageHelper.startPage(1, 20)` chưa chạy gì cả. Nó cất số trang vào ThreadLocal (biến riêng của từng thread) và chờ. Câu SQL kế tiếp trên thread đó bị plugin chặn lại: chạy `SELECT COUNT(*)`, thêm `LIMIT`, xong thì xoá ThreadLocal.

Giờ thử chen một dòng `if (!active) return List.of();` vào giữa `startPage` và mapper. Không có câu SQL nào chạy nên số trang nằm lại. Thread quay về pool, request sau dùng đúng thread đó và câu truy vấn của họ tự dưng bị cắt còn 20 dòng. Vì vậy `startPage` phải nằm sát ngay trên lời gọi mapper.

## 3. Khi nào dùng `OFFSET`, khi nào dùng keyset

Trang quản trị cần số trang và ít ai đi quá vài trang đầu, dùng PageHelper hoặc `LIMIT/OFFSET` là được. Màn cuộn vô hạn, app mobile, hay bảng hàng chục triệu dòng thì chọn keyset và bỏ luôn tổng số trang.

## Câu hỏi nối tiếp

- **`COUNT(*)` chậm trên bảng lớn?** Hiện "hơn 10.000", hoặc tắt count (`startPage(page, size, false)`).
- **Trang có JOIN collection?** Phân trang bảng cha trước, rồi nạp con bằng `IN`.
- **Bẫy:** Chỉ `ORDER BY created_at` thì các dòng trùng giờ có thể đổi chỗ giữa hai trang, người dùng thấy một dòng hai lần và mất dòng khác. Thêm `id` vào cuối.
