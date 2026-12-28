---
title: "Prototype pattern là gì? Shallow copy và deep copy khác nhau thế nào?"
level: junior
access: pro
order: 310
subtopic: creational-patterns
tier: extended
tags: [design-pattern, creational, copy]
posts: [tao-object-static-factory-builder-singleton]
related: [java-clone-finalize-serialization, static-factory-vs-builder, java-immutable-class-design, spring-bean-scopes-singleton-thread-safety]
quiz:
  question: "Copy constructor `new Order(original)` chỉ copy tham chiếu tới list `items`. Sau đó gọi `copy.getItems().add(x)`. Điều gì xảy ra?"
  options:
    - "Chỉ `copy` có thêm `x`, vì đã dùng copy constructor"
    - "Lỗi compile vì hai object không được dùng chung list"
    - "`original` cũng thấy `x`, vì shallow copy dùng chung list"
    - "Ném `ConcurrentModificationException` ngay khi `add`"
  answer: 2
  why: "Shallow copy dùng chung object con, nên sửa list qua bản này lộ sang bản kia. Copy constructor chỉ an toàn khi nó tự sao chép cả object con (deep copy) hoặc dùng object immutable."
  wrong:
    - "Copy constructor chỉ an toàn khi nó tự chép list. Ở đây nó chép tham chiếu, nên hai order dùng chung một list."
    - "Java cho nhiều object cùng giữ tham chiếu tới một list; compiler không kiểm tra chuyện này."
    - "`ConcurrentModificationException` chỉ xảy ra khi list bị sửa trong lúc đang duyệt bằng iterator. Ở đây không có vòng duyệt nào."
---

## Trả lời ngắn

Prototype tạo object mới bằng cách chép một object mẫu, dùng khi dựng từ đầu tốn kém. Shallow copy dùng chung object con với bản gốc, deep copy chép cả object con.

```mermaid
flowchart TD
  P["Bản mẫu"] -->|"shallow copy"| S["Bản sao nông"]
  P -->|"deep copy"| D["Bản sao sâu"]
  P --> L["List items gốc"]
  S -->|"dùng chung"| L
  D --> L2["List items mới"]
```

**3 ý phải nói:**

1. Chép bản mẫu thay vì dựng lại.
2. Shallow copy dùng chung object con.
3. Dùng copy constructor, tránh `clone()`.

## 1. Chép mẫu báo cáo trong bộ nhớ thay vì parse lại file

Hàm `ReportTemplate.load("monthly")` phải đọc file rồi parse cả mẫu. Nếu cần báo cáo cho nhiều chi nhánh thì chỉ load một lần, giữ kết quả làm bản mẫu, mỗi chi nhánh lấy một bản copy rồi đổi tiêu đề.

```java
ReportTemplate base = ReportTemplate.load("monthly");        // đọc file, parse: chậm
ReportTemplate forHanoi = base.copy().withTitle("Hà Nội");   // chép trong bộ nhớ: nhanh
```

## 2. Shallow copy làm đơn gốc bị sửa theo

```java
Order copy = original.shallowCopy();
copy.items().add(item);   // original.items() cũng có item: bug khó thấy
```

Shallow copy chỉ chép tham chiếu, nên hai đơn cùng trỏ vào một `List`. Deep copy tạo list mới nên hai bên tách hẳn, đổi lại tốn thêm thời gian và bộ nhớ. Object con có thể bị sửa thì chọn deep copy. Object con immutable thì shallow copy là đủ.

## 3. Copy constructor chép riêng phần thay đổi được

```java
public Order(Order other) {                       // copy constructor
    this.items = new ArrayList<>(other.items);    // chép phần đổi được
    this.shipping = other.shipping;               // Address immutable: dùng chung được
}
```

`new ArrayList<>(...)` tạo list mới nhưng vẫn chứa các item cũ. Nếu chính `Item` cũng sửa được thì phải chép từng `Item`.

Tránh `clone()`, vì nó mặc định copy nông và không chạy constructor, nên các bước kiểm tra trong constructor bị bỏ qua.

## Câu hỏi nối tiếp

- **`@Scope("prototype")` của Spring có phải Prototype pattern?** Không hẳn: Spring tạo bean mới từ định nghĩa, không chép object mẫu.
- **Khi nào không cần?** Object rẻ thì cứ `new`; object immutable thì dùng chung.
- **Bẫy:** `clone()` chạy không báo lỗi nên dễ tưởng đã có bản độc lập, trong khi list bên trong vẫn chung với bản gốc.
