---
title: "\"Favor composition over inheritance\" nghĩa là gì? Cho ví dụ kế thừa gây hại?"
level: mid
access: pro
order: 180
subtopic: oop-basics
tags: [oop, composition, inheritance]
posts: [ke-thua-dong-goi-va-da-hinh, template-method-va-composition, clean-code-dat-ten-ham-va-luong-dieu-khien]
related: [liskov-substitution-principle, template-method-vs-strategy, oop-four-pillars-java]
quiz:
  question: "`CountingSet extends HashSet` override `add` và `addAll` để đếm; `HashSet.addAll` lại gọi `add` bên trong, nên `addAll` 3 phần tử đếm ra 6. Đây là vấn đề gì?"
  options:
    - "Vi phạm ISP vì `Set` có quá nhiều method"
    - "Lỗi đa hình: lớp cha không gọi được method override của con"
    - "Diamond problem vì `HashSet` implement nhiều interface"
    - "Fragile base class: lớp con dựa vào chi tiết implementation của cha"
  answer: 3
  why: "Lớp con phụ thuộc vào việc `addAll` tự gọi `add`, một chi tiết không được hứa hẹn. Đa hình vẫn hoạt động, chính vì thế mới đếm đôi; sửa bằng wrapper chứa một `Set`."
  wrong:
    - "Số method của `Set` không liên quan; đếm đôi là do `addAll` của cha tự gọi `add`."
    - "Ngược lại: `HashSet.addAll` gọi đúng `add` đã override của lớp con, nên mới đếm hai lần."
    - "Diamond là xung đột khi thừa kế cùng một method từ hai nguồn. Ở đây chỉ có một lớp cha và không có xung đột nào."
---

## Trả lời ngắn

**Ưu tiên chứa object khác và uỷ quyền cho nó** (has-a) thay vì **kế thừa** (is-a). Kế thừa **gắn chặt lớp con vào bên trong lớp cha**.

```mermaid
flowchart TD
  N["Cần dùng lại hành vi"] --> Q["is-a đúng hành vi<br/>và cha thiết kế để kế thừa?"]
  Q -->|"Có"| I["Kế thừa"]
  Q -->|"Không"| C["Composition:<br/>chứa và uỷ quyền"]
```

**3 ý phải nói:**

1. Kế thừa là ràng buộc chặt nhất.
2. Lớp con vỡ khi cha đổi bên trong.
3. Class không định cho kế thừa thì để `final`.

## 1. Kế thừa gây hại thế nào?

Giống thuê nhà mà đóng đinh vào tường của chủ: chủ sửa tường là đồ của mình rơi. Đây là **fragile base class**.

```java
class CountingSet<E> extends HashSet<E> {
    int added;
    public boolean add(E e) { added++; return super.add(e); }
    public boolean addAll(Collection<? extends E> c) { added += c.size(); return super.addAll(c); }
}
// addAll(List.of(1,2,3)) → added = 6: HashSet.addAll gọi add() bên trong
```

Sửa: class bọc chứa một `Set` và chuyển tiếp lời gọi.

## 2. Kế thừa để dùng lại code thì sao?

`UpdateBuilder extends SelectBuilder` chỉ để mượn vài method:
- lộ cả `orderBy()`, `limit()` vô nghĩa;
- thêm một chiều mới (MySQL/Postgres) là **nhân đôi** số lớp.

Tách phần chung thành component, mỗi builder **chứa** nó.

## 3. Khi nào kế thừa vẫn hợp lý?

- Is-a đúng về hành vi (lớp con thay được cha ở mọi chỗ).
- Lớp cha **thiết kế sẵn để mở rộng** (`AbstractList`), hoặc sealed hierarchy nhỏ.

## Câu hỏi nối tiếp

- **Template Method thay bằng gì?** Tiêm từng bước như strategy: `new ReportJob(reader, formatter, sender)`.
- **Spring khuyến khích gì?** Composition sẵn: bean tiêm vào bean khác qua constructor.
- **Bẫy:** "Kế thừa là cách chính để tái sử dụng code." Nó tạo ràng buộc chặt nhất giữa hai class.
