---
title: "Prototype pattern là gì? Shallow copy và deep copy khác nhau thế nào?"
level: junior
access: free
order: 310
subtopic: creational-patterns
tags: [design-pattern, creational, copy]
posts: [tao-object-static-factory-builder-singleton]
related: [java-clone-finalize-serialization, static-factory-vs-builder, java-immutable-class-design, spring-bean-scopes-singleton-thread-safety]
---

## Trả lời ngắn

**Prototype** tạo object mới bằng cách **sao chép một object mẫu có sẵn** thay vì dựng lại từ đầu. Đáng dùng khi dựng object **tốn kém** (đọc cấu hình, parse template, tính toán nặng) mà các bản chỉ khác nhau vài field. Điểm cần nói rõ: **shallow copy** dùng chung object con, **deep copy** sao chép cả object con. Trong Java hiện đại nên viết **copy constructor / copy factory** thay vì `clone()`.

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

## Tóm tắt

- Prototype = tạo object mới bằng cách sao chép bản mẫu.
- Dùng khi dựng từ đầu tốn kém.
- Shallow copy dùng chung object con; deep copy thì không.
- Dùng copy constructor; tránh `clone()`; ưu tiên object bất biến.

## Câu hỏi nối tiếp

- **`@Scope("prototype")` của Spring có phải Prototype pattern?** Không hẳn: Spring tạo bean mới bằng cách chạy lại định nghĩa bean, không sao chép một object mẫu. Chỉ giống ở chỗ mỗi lần lấy là một object mới.
- **Deep copy nhanh bằng serialize rồi deserialize?** Chạy được nhưng chậm, đòi `Serializable` và có rủi ro bảo mật; chỉ dùng cho tool/test.
- **Ví dụ trong JDK?** `new ArrayList<>(other)`, `ArrayList.clone()` (shallow), `Arrays.copyOf`.
- **Bẫy:** "`clone()` tạo bản sao độc lập." Mặc định nó là shallow copy: các collection bên trong vẫn dùng chung.
