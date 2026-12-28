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

Trả `List` thì 2 triệu object nằm hết trong heap. Dùng `Cursor` để đọc dần, đặt `fetchSize`, và giữ transaction mở tới khi đọc xong.

| Cách | Bộ nhớ | Ghi chú |
| --- | --- | --- |
| `List<Order>` | cả 2 triệu dòng | dễ `OutOfMemoryError` |
| `Cursor<Order>` | vài nghìn dòng | cần transaction mở |
| Keyset từng lô 5.000 | một lô | không giữ connection lâu |

**3 ý phải nói:**

1. Cursor đọc dần, không tải hết.
2. `fetchSize` quyết định mỗi lần driver kéo bao nhiêu dòng.
3. PostgreSQL và MySQL cần cấu hình riêng mới thật sự stream.

## 1. Đọc từng dòng bằng `Cursor`, ghi ra file

Job export gọi một mapper trả `List<Order>`, heap leo dần rồi dừng ở `OutOfMemoryError` khi file CSV chưa có dòng nào. Với `Cursor`, mỗi dòng đọc lên được ghi ra file rồi bỏ đi:

```java
@Transactional(readOnly = true)
public void export(Writer out) {
  try (Cursor<Order> c = orderMapper.streamAll()) {
    c.forEach(o -> writeCsv(out, o));   // heap gần như không tăng
  }
}
```

Đừng bỏ `@Transactional`. Thiếu nó, session đóng ngay khi mapper trả về, cursor đóng theo và vòng `forEach` báo lỗi.

## 2. Cấu hình `fetchSize` để driver thật sự stream

Dùng `Cursor` rồi mà heap vẫn đầy thì xem lại driver. Driver PostgreSQL chỉ stream khi đang ở trong transaction (`autoCommit=false`) và `fetchSize > 0`. MySQL cần `fetchSize = Integer.MIN_VALUE`, hoặc `useCursorFetch=true` trên URL cùng một `fetchSize` dương. Đặt ngay trên câu SQL: `@Options(fetchSize = 1000)`.

## 3. Export lâu thì chia lô bằng keyset

Cursor giữ connection và transaction suốt thời gian đọc. Trên PostgreSQL, transaction dài còn làm vacuum không dọn được bản cũ của dòng, bảng phình ra.

Lúc đó đọc từng lô bằng `WHERE id > ? ORDER BY id LIMIT 5000`. Hai triệu dòng thành 400 câu ngắn, đứt giữa chừng thì chạy tiếp từ id cuối. Đổi lại, dữ liệu sửa giữa hai lô có thể lẫn vào.

## Câu hỏi nối tiếp

- **Muốn callback thay vòng lặp?** Dùng `ResultHandler`: MyBatis gọi bạn một lần cho mỗi dòng.
- **Trả file cho người dùng?** Chạy job nền, ghi file lên storage rồi gửi link; không giữ request HTTP 10 phút.
- **Bẫy:** Đổi sang `Cursor` mà quên `fetchSize` thì driver vẫn tải hết, tới bảng lớn trên production mới lộ.
