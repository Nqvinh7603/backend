---
title: "\"Favor composition over inheritance\" nghĩa là gì? Cho ví dụ kế thừa gây hại?"
level: senior
access: free
order: 90
tags: [oop, composition, inheritance]
posts: [ke-thua-dong-goi-va-da-hinh, template-method-va-composition, clean-code-dat-ten-ham-va-luong-dieu-khien]
related: [liskov-substitution-principle, template-method-vs-strategy, oop-four-pillars-java]
---

## Trả lời ngắn

Ưu tiên tái sử dụng bằng cách *chứa* một object khác và uỷ quyền cho nó (has-a) thay vì *kế thừa* (is-a). Kế thừa gắn chặt lớp con vào chi tiết implementation của cha, bị khoá lúc compile và chỉ có một trục; composition cho phép ghép hành vi lúc runtime, test riêng từng mảnh và thay thế dễ. Chỉ kế thừa khi quan hệ is-a thật sự đúng về hành vi (thoả LSP) và lớp cha được thiết kế để kế thừa.

## Giải thích sâu

### Kế thừa gây hại: fragile base class
```java
class CountingSet<E> extends HashSet<E> {
    int added;
    @Override public boolean add(E e) { added++; return super.add(e); }
    @Override public boolean addAll(Collection<? extends E> c) {
        added += c.size(); return super.addAll(c); // addAll gọi add() bên trong
    }
}
// addAll(List.of(1,2,3)) -> added = 6, không phải 3
```
Lớp con phụ thuộc vào việc `HashSet.addAll` tự gọi `add` — chi tiết không được hứa hẹn. Bản sửa: wrapper chứa một `Set` và forward (decorator).

### Kế thừa để tái dùng code làm số lớp con bùng nổ
"Thêm câu lệnh UPDATE bằng cách cho `UpdateBuilder extends SelectBuilder`" là kế thừa vì muốn dùng lại vài method, không phải vì UPDATE *là* SELECT. Hậu quả: `UpdateBuilder` lộ cả `orderBy()`, `limit()` vô nghĩa; mỗi chiều mới (dialect MySQL/Postgres × loại câu lệnh) nhân số lớp. Tách phần chung (render điều kiện `WHERE`, escape tên cột) thành component, mỗi builder chứa component đó.

### Composition thay Template Method
Template Method khoá các bước vào cây kế thừa. Khi các bước biến thiên độc lập (nguồn dữ liệu × định dạng xuất), tiêm từng bước như một strategy: `new ReportJob(reader, formatter, sender)` — số lớp cộng thay vì nhân, và mỗi bước test riêng.

## Mẹo trả lời / Câu hỏi nối tiếp

- Kế thừa vẫn hợp lý: hierarchy nhỏ ổn định trong cùng package, lớp cha thiết kế sẵn cho mở rộng (`AbstractList`), sealed hierarchy.
- Effective Java: "Design and document for inheritance or else prohibit it" — class không định cho kế thừa nên `final`.
- Spring khuyến khích composition sẵn: bean tiêm vào bean khác qua constructor.
- **Hiểu lầm thường gặp:** "Kế thừa là cách chính để tái sử dụng code trong OOP". Nó tạo coupling mạnh nhất giữa hai class.
