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

**Prototype** tạo object mới bằng cách **sao chép một object mẫu**, khi dựng từ đầu **tốn kém**. Phải rõ là **shallow copy** (dùng chung object con) hay **deep copy** (chép cả object con).

```mermaid
flowchart TD
  P["Bản mẫu"] -->|"shallow copy"| S["Bản sao nông"]
  P -->|"deep copy"| D["Bản sao sâu"]
  P --> L["List items gốc"]
  S -->|"dùng chung"| L
  D --> L2["List items mới"]
```

**3 ý phải nói:**

1. Sao chép bản mẫu thay vì dựng lại.
2. Shallow copy dùng chung object con.
3. Dùng copy constructor, tránh `clone()`.

## 1. Prototype giải quyết gì?

Giống in thiệp cưới: thiết kế mẫu một lần, rồi in ra nhiều bản chỉ đổi tên khách.

```java
ReportTemplate base = ReportTemplate.load("monthly");        // đọc file, parse: chậm
ReportTemplate forHanoi = base.copy().withTitle("Hà Nội");   // chép trong bộ nhớ: nhanh
```

## 2. Shallow copy khác deep copy thế nào?

| | Shallow copy | Deep copy |
|---|---|---|
| Object con (`List`, `Address`) | dùng chung tham chiếu | tạo bản mới |
| Sửa bản sao ảnh hưởng bản gốc | có | không |
| Chi phí | rẻ | đắt hơn |

```java
Order copy = original.shallowCopy();
copy.items().add(item);   // original.items() cũng có item: bug khó thấy
```

## 3. Viết thế nào cho đúng?

```java
public Order(Order other) {                       // copy constructor
    this.items = new ArrayList<>(other.items);    // chép phần đổi được
    this.shipping = other.shipping;               // Address bất biến: dùng chung được
}
```

- `clone()` mặc định copy nông và bỏ qua constructor: nên tránh.
- Object immutable (record, `List.copyOf`) dùng chung thoải mái, khỏi cần copy.

## Câu hỏi nối tiếp

- **`@Scope("prototype")` của Spring có phải Prototype pattern?** Không hẳn: Spring tạo bean mới từ định nghĩa, không chép object mẫu.
- **Khi nào không cần?** Object rẻ thì cứ `new`; object immutable thì dùng chung.
- **Bẫy:** "`clone()` tạo bản sao độc lập." Mặc định nó copy nông: collection bên trong vẫn dùng chung.
