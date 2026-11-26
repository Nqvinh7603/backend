---
title: "Vì sao List<Integer> không phải List<Number>? PECS là gì?"
level: mid
access: free
order: 1050
tags: [generics, wildcard, pecs]
posts: [generics-wildcard-va-pecs, generics-trong-java]
related: [java-generics-purpose-and-generic-methods, java-type-erasure-limitations]
---

## Trả lời ngắn

Generics là invariant: `List<Integer>` không phải con của `List<Number>`, vì nếu được thì ta có thể `add(3.14)` vào một list Integer. Mảng thì covariant nên `Integer[]` là `Number[]` và lỗi chỉ lộ ra lúc runtime (`ArrayStoreException`). Wildcard khôi phục sự linh hoạt một cách an toàn theo quy tắc PECS: Producer Extends, Consumer Super. Chỉ đọc ra thì dùng `? extends T`, chỉ ghi vào thì dùng `? super T`.

## Giải thích sâu

| Kiểu | Đọc ra | Ghi vào |
|---|---|---|
| `List<? extends Number>` | `Number` | không được (trừ `null`) |
| `List<? super Integer>` | `Object` | `Integer` |
| `List<?>` | `Object` | không được |
| `List<Object>` | `Object` | mọi thứ, nhưng không nhận `List<String>` làm đối số |
| `List` (raw) | `Object` | mọi thứ, mất kiểm tra kiểu |

Không `add(Integer)` được vào `List<? extends Number>` vì thực tế nó có thể là `List<Double>`.

```java
// JDK áp dụng PECS
static <T> void copy(List<? super T> dest, List<? extends T> src)
default void sort(Comparator<? super E> c)   // Comparator<Object> dùng được cho List<String>
static <T extends Object & Comparable<? super T>> T max(Collection<? extends T> coll)

double total(List<? extends InventoryItem<?>> items) { ... } // nhận cả Item<Integer> lẫn Item<String>
```

`Collections.max`: `Comparable<? super T>` cho phép `T` kế thừa `compareTo` từ lớp cha; `extends Object &` giữ erasure là `Object` để tương thích nhị phân với API trước Java 5.

### Wildcard hay type parameter?
- Type xuất hiện một lần, không cần liên kết giữa các tham số → wildcard (API gọn hơn).
- Cần liên hệ kiểu giữa tham số và kết quả, hoặc phải ghi vào → type parameter.
- Wildcard capture: `List<?>` không ghi được, nên viết helper private `<T> void swapHelper(List<T> l, ...)` để compiler "bắt" kiểu ẩn danh thành `T`.

## Mẹo trả lời / Câu hỏi nối tiếp

- Nêu ví dụ JDK (`Collections.copy`, `List.sort`, `Stream.map(Function<? super T, ? extends R>)`) ghi điểm hơn định nghĩa.
- Quy tắc Effective Java: không dùng wildcard ở kiểu trả về, vì nó đẩy sự phức tạp sang người gọi.
- Nối tiếp: "Tại sao mảng covariant lại là thiết kế lỗi?" → mất an toàn kiểu, phải kiểm tra lúc runtime.
- **Hiểu lầm thường gặp:** `List<?>` giống `List<Object>`. `List<?>` nhận list của bất kỳ kiểu nào nhưng chỉ đọc; `List<Object>` chỉ nhận đúng `List<Object>`.
