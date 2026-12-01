---
title: "Prototype pattern là gì? Shallow copy và deep copy khác nhau thế nào?"
level: junior
access: free
order: 310
subtopic: creational-patterns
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
  why: "Shallow copy dùng chung object con, nên sửa list qua bản này lộ sang bản kia. Copy constructor chỉ an toàn khi nó tự sao chép cả object con (deep copy) hoặc dùng object bất biến."
---

## Trả lời ngắn

**Prototype** tạo object mới bằng cách **sao chép một object mẫu** thay vì dựng lại từ đầu, đáng dùng khi dựng **tốn kém** mà các bản chỉ khác vài field. Phải nói rõ **shallow copy** hay **deep copy**.

```mermaid
flowchart TD
  P["Bản mẫu"] -->|"shallow copy"| S["Bản sao nông"]
  P -->|"deep copy"| D["Bản sao sâu"]
  P --> L["List items gốc"]
  S -->|"dùng chung"| L
  D --> L2["List items mới"]
```

**3 ý phải nói:**

1. Prototype: tạo object mới bằng **sao chép bản mẫu**, khi dựng từ đầu **tốn kém** (đọc cấu hình, parse template).
2. **Shallow copy dùng chung object con**, sửa bản này lộ sang bản kia; **deep copy** sao chép cả object con.
3. Dùng **copy constructor / copy factory**, tránh `clone()`; ưu tiên **object bất biến**.

## 1. Bài toán Prototype giải quyết?

```java
ReportTemplate base = ReportTemplate.load("monthly");   // đọc file, parse: chậm
ReportTemplate forHanoi = base.copy().withTitle("Hà Nội");   // sao chép từ bộ nhớ: nhanh
ReportTemplate forHcm   = base.copy().withTitle("TP.HCM");
```

- Phần nặng chạy **một lần** cho bản mẫu.
- Mỗi bản sao chỉ đổi phần khác biệt.

## 2. Shallow copy khác deep copy thế nào?

| Tiêu chí | Shallow copy | Deep copy |
|---|---|---|
| Field nguyên thuỷ, `String` | sao chép | sao chép |
| Object con (`List`, `Address`) | **dùng chung** tham chiếu | tạo bản mới |
| Sửa bản sao ảnh hưởng bản gốc | có, qua object con | không |
| Chi phí | rẻ | đắt hơn, tuỳ độ sâu |

```java
Order copy = original.shallowCopy();
copy.items().add(item);      // original.items() cũng có item: bug khó thấy
```

## 3. Viết Prototype trong Java thế nào?

```java
public Order(Order other) {                         // copy constructor
    this.id = other.id;
    this.items = new ArrayList<>(other.items);      // copy phần mutable
    this.shipping = other.shipping;                 // Address bất biến: dùng chung được
}
```

- **Copy constructor/factory**: tường minh, chạy qua constructor nên invariant vẫn được kiểm.
- **`Cloneable` + `clone()`**: mặc định là shallow copy, bỏ qua constructor, ném checked exception; Effective Java khuyên tránh.
- **Object bất biến** (record, `List.copyOf`) dùng chung thoải mái, không cần copy.

## 4. Khi nào không cần Prototype?

- Object **rẻ** để tạo: cứ `new`, GC thế hệ trẻ xử lý rất nhanh.
- Object **bất biến**: dùng chung luôn bản gốc.
- Chỉ cần "một bản mới mỗi lần lấy" trong Spring: **prototype scope** là đủ.

## Câu hỏi nối tiếp

- **`@Scope("prototype")` của Spring có phải Prototype pattern?** Không hẳn: Spring tạo bean mới bằng cách chạy lại định nghĩa bean, không sao chép một object mẫu. Chỉ giống ở chỗ mỗi lần lấy là một object mới.
- **Deep copy nhanh bằng serialize rồi deserialize?** Chạy được nhưng chậm, đòi `Serializable` và có rủi ro bảo mật; chỉ dùng cho tool/test.
- **Ví dụ trong JDK?** `new ArrayList<>(other)`, `ArrayList.clone()` (shallow), `Arrays.copyOf`.
- **Bẫy:** "`clone()` tạo bản sao độc lập." Mặc định nó là shallow copy: các collection bên trong vẫn dùng chung.
