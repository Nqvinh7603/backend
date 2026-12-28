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

Muốn dùng lại hành vi, ưu tiên giữ object khác trong field rồi gọi nó hơn là kế thừa. Kế thừa buộc lớp con vào chi tiết lớp cha.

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

## 1. `CountingSet` kế thừa `HashSet` nên đếm đôi

Thêm ba phần tử bằng `addAll`, bộ đếm lại ra 6:

```java
class CountingSet<E> extends HashSet<E> {
    int added;
    public boolean add(E e) { added++; return super.add(e); }
    public boolean addAll(Collection<? extends E> c) { added += c.size(); return super.addAll(c); }
}
// addAll(List.of(1,2,3)) → added = 6: HashSet.addAll gọi add() bên trong
```

`addAll` của lớp con cộng 3. Sau đó `HashSet.addAll` gọi `add` cho từng phần tử, mà `add` đã bị override nên cộng thêm 3 nữa. Lỗi này có tên là fragile base class: lớp con dựa vào một chi tiết mà lớp cha không hứa giữ nguyên.

Cách sửa là viết class giữ một `Set` trong field và chuyển tiếp lời gọi. `addAll` của `Set` bên trong chỉ gọi `add` của chính nó, bộ đếm không bị cộng lần hai.

## 2. Kế thừa để mượn code làm lộ method thừa

Cho `UpdateBuilder extends SelectBuilder` để mượn phần dựng `WHERE` thì người dùng cũng gọi được `groupBy()`, `having()` trên một câu UPDATE. Thêm biến thể MySQL và PostgreSQL bằng kế thừa nữa thì hai builder thành bốn class.

Tách phần `WHERE` thành một class riêng, mỗi builder giữ một object của class đó. Builder nào cần gì thì chỉ mở ra đúng method ấy.

## 3. Trường hợp vẫn nên kế thừa

Lớp con phải thay được lớp cha ở mọi chỗ, và lớp cha được viết ra để người khác mở rộng, như `AbstractList`. Một sealed hierarchy nhỏ cũng ổn, vì mọi lớp con đều do bạn kiểm soát.

## Câu hỏi nối tiếp

- **Template Method thay bằng gì?** Tiêm từng bước như strategy: `new ReportJob(reader, formatter, sender)`.
- **Spring khuyến khích gì?** Composition sẵn: bean tiêm vào bean khác qua constructor.
- **Bẫy:** Đừng trả lời là cấm kế thừa. Khi quan hệ is-a đúng thật, tránh nó bằng mọi giá chỉ sinh thêm code chuyển tiếp.
