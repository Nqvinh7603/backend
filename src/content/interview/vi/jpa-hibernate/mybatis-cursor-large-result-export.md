---
title: "Xuất báo cáo 2 triệu dòng bằng MyBatis mà không hết bộ nhớ: Cursor, fetchSize hay keyset?"
level: senior
access: max
order: 690
subtopic: mybatis
tags: [mybatis, cursor, fetch-size, memory, export]
posts: [mybatis-nang-cao-dynamic-sql-cache-batch]
related: [mybatis-pagination-pagehelper-keyset, mybatis-spring-transaction-sqlsessiontemplate]
quiz:
  question: "Mapper trả `Cursor<Order>` để xuất 2 triệu dòng, nhưng service gọi nó không có `@Transactional`. Chuyện gì xảy ra?"
  options:
    - "Chạy bình thường, chỉ chậm hơn một chút"
    - "Cursor bị đóng ngay khi mapper trả về, đọc tiếp sẽ lỗi"
    - "MyBatis tự chuyển sang tải hết vào `List`"
    - "DB tự mở transaction mới cho mỗi dòng đọc"
  answer: 1
  why: "Không có transaction, `SqlSessionTemplate` đóng session ngay sau lời gọi, kéo theo cursor. Cần `@Transactional(readOnly = true)` để session sống suốt vòng đọc."
  wrong:
    - "Không có transaction thì session đóng ngay sau lời gọi mapper, cursor đóng theo, nên vòng đọc lỗi chứ không chỉ chậm."
    - "MyBatis không đổi kiểu trả về: mapper khai báo `Cursor` thì nhận `Cursor`, chỉ là nó đã bị đóng."
    - "DB không tự mở transaction cho từng dòng; cursor cần một connection giữ mở suốt lúc đọc, và connection đó đã bị trả."
---

## Trả lời ngắn

Trả `List` thì 2 triệu object nằm hết trong heap. Dùng **`Cursor`** (đọc dần), đặt **`fetchSize`**, giữ transaction mở khi đọc.

| Cách | Bộ nhớ | Ghi chú |
| --- | --- | --- |
| `List<Order>` | cả 2 triệu dòng | dễ `OutOfMemoryError` |
| `Cursor<Order>` | vài nghìn dòng | cần transaction mở |
| Keyset từng lô 5.000 | một lô | không giữ connection lâu |

**3 ý phải nói:**

1. Cursor đọc dần, không tải hết.
2. `fetchSize` quyết định mỗi lần driver kéo bao nhiêu dòng.
3. PostgreSQL và MySQL cần cấu hình riêng mới thật sự stream.

## 1. Cursor dùng thế nào?

Giống đọc sách từng trang thay vì photo cả cuốn.

```java
@Transactional(readOnly = true)
public void export(Writer out) {
  try (Cursor<Order> c = orderMapper.streamAll()) {
    c.forEach(o -> writeCsv(out, o));   // heap gần như không tăng
  }
}
```

## 2. Vì sao vẫn hết bộ nhớ dù đã dùng Cursor?

Driver có thể vẫn kéo cả kết quả về trước:

- **PostgreSQL**: chỉ stream khi có transaction (`autoCommit=false`) và `fetchSize > 0`, ví dụ 1.000.
- **MySQL**: cần `fetchSize = Integer.MIN_VALUE`, hoặc `useCursorFetch=true` với `fetchSize` dương.

Đặt trên câu SQL: `@Options(fetchSize = 1000)`.

## 3. Khi nào chọn keyset thay Cursor?

- Export chạy hàng chục phút: cursor giữ connection và transaction suốt thời gian đó.
- Transaction dài làm PostgreSQL không dọn được bản cũ, bảng phình.
- Keyset đọc lô 5.000 bằng `WHERE id > ?`: mỗi lô một câu ngắn, lỗi thì chạy tiếp từ id cuối.

## Câu hỏi nối tiếp

- **Muốn callback thay vòng lặp?** Dùng `ResultHandler`: MyBatis gọi bạn một lần cho mỗi dòng.
- **Trả file cho người dùng?** Chạy job nền, ghi file lên storage, gửi link; không giữ request HTTP 10 phút.
- **Bẫy:** "Có `Cursor` là chắc chắn stream." Driver chưa cấu hình `fetchSize` vẫn tải hết.
