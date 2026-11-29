---
title: "\"Favor composition over inheritance\" nghĩa là gì? Cho ví dụ kế thừa gây hại?"
level: senior
access: free
order: 180
subtopic: oop-basics
tags: [oop, composition, inheritance]
posts: [ke-thua-dong-goi-va-da-hinh, template-method-va-composition, clean-code-dat-ten-ham-va-luong-dieu-khien]
related: [liskov-substitution-principle, template-method-vs-strategy, oop-four-pillars-java]
---

## Trả lời ngắn

**Ưu tiên tái sử dụng bằng cách chứa một object khác và uỷ quyền cho nó** (has-a, "có một") thay vì **kế thừa** (is-a, "là một"). Kế thừa **gắn chặt lớp con vào chi tiết implementation của cha**, bị khoá lúc compile và chỉ có một trục; composition cho **ghép hành vi lúc runtime, test riêng từng mảnh, thay thế dễ**. Chỉ kế thừa khi is-a **thật sự đúng về hành vi** (thoả LSP) và lớp cha **được thiết kế để kế thừa**.

## 1. Kế thừa gây hại thế nào: fragile base class?

```java
class CountingSet<E> extends HashSet<E> {
    int added;
    @Override public boolean add(E e) { added++; return super.add(e); }
    @Override public boolean addAll(Collection<? extends E> c) {
        added += c.size(); return super.addAll(c);   // addAll gọi add() bên trong
    }
}
// addAll(List.of(1,2,3)) -> added = 6, không phải 3
```

Lớp con phụ thuộc vào việc `HashSet.addAll` tự gọi `add`: **chi tiết không được hứa hẹn**. Sửa: wrapper chứa một `Set` và forward lời gọi (decorator).

## 2. Kế thừa để dùng lại code thì sao?

`UpdateBuilder extends SelectBuilder` chỉ để dùng lại vài method, không phải vì UPDATE **là** SELECT.
- `UpdateBuilder` lộ cả `orderBy()`, `limit()` vô nghĩa.
- Mỗi chiều mới (dialect MySQL/Postgres × loại câu lệnh) **nhân** số lớp.
- **Sửa**: tách phần chung (render `WHERE`, escape tên cột) thành component, mỗi builder chứa component đó.

## 3. Composition thay Template Method thế nào?

Template Method khoá các bước vào cây kế thừa. Các bước biến thiên độc lập (nguồn dữ liệu × định dạng xuất) thì **tiêm từng bước như strategy**:

```java
new ReportJob(reader, formatter, sender);   // số lớp cộng thay vì nhân, mỗi bước test riêng
```

## 4. Khi nào kế thừa vẫn hợp lý?

- Hierarchy **nhỏ, ổn định**, trong cùng package.
- Lớp cha **thiết kế sẵn cho mở rộng** (`AbstractList`).
- **Sealed hierarchy**.

## Tóm tắt

- Composition = chứa và uỷ quyền; kế thừa = coupling mạnh nhất.
- Fragile base class: lớp con dựa vào chi tiết của cha.
- Kế thừa để dùng lại code làm số lớp bùng nổ.
- Chỉ kế thừa khi is-a đúng về hành vi và cha được thiết kế cho nó.

## Câu hỏi nối tiếp

- **Class không định cho kế thừa nên làm gì?** `final`. Effective Java: "Design and document for inheritance or else prohibit it".
- **Spring khuyến khích gì?** Composition sẵn: bean tiêm vào bean khác qua constructor.
- **Bẫy:** "Kế thừa là cách chính để tái sử dụng code trong OOP." Nó tạo coupling mạnh nhất giữa hai class.
