---
title: "Generics giải quyết vấn đề gì? Generic class và generic method khác nhau thế nào?"
level: junior
access: free
order: 1000
tags: [generics, type-safety]
posts: [generics-trong-java]
related: [generics-wildcards-pecs, java-type-erasure-limitations]
---

## Trả lời ngắn

Generics cho phép tham số hoá kiểu để compiler kiểm tra kiểu lúc biên dịch: không cần cast thủ công, lỗi `ClassCastException` bị đẩy từ runtime lên compile time, và code tái sử dụng được cho nhiều kiểu. Generic class khai báo type parameter ở mức class (`Box<T>`), dùng chung cho mọi method của instance; generic method khai báo riêng ở method (`<T> T first(List<T>)`), compiler tự suy luận `T` theo từng lần gọi.

## Giải thích sâu

Trước Java 5, `List` chứa `Object`, mỗi lần lấy ra phải cast và sai kiểu chỉ phát hiện khi chạy. Với `List<String>`, compiler chặn `add(42)` ngay.

```java
class Box<T> {                    // generic class: T gắn với instance
    private T value;
    T get() { return value; }
}
static <T extends Comparable<T>> T max(T a, T b) {   // generic method
    return a.compareTo(b) >= 0 ? a : b;
}
Box<String> b = new Box<>();      // diamond: suy luận từ vế trái
var list = new ArrayList<>();     // bẫy: thành ArrayList<Object>
```

### Khi nào đặt ở class, khi nào ở method
- Đặt ở class khi kiểu là **trạng thái** của object: field, nhiều method cùng dùng (`Repository<T, ID>`).
- Đặt ở method khi kiểu chỉ liên quan tới một lần gọi, nhất là static utility (`Collections.sort`, `List.of`). Static method không dùng được type parameter của class.

### Primitive và mảng
Type parameter chỉ nhận kiểu tham chiếu. `<T> void print(T[] arr)` không nhận `int[]` vì `int[]` không phải `T[]` (T không thể là `int`); bạn phải dùng `Integer[]` hoặc overload riêng. Với API công khai, nên nhận `List<T>`/`Collection<? extends T>` thay vì mảng: mảng covariant, không an toàn kiểu và khó kết hợp với generics.

## Mẹo trả lời / Câu hỏi nối tiếp

- Nối tiếp hay gặp: "Generics tồn tại lúc runtime không?" → object không giữ type argument (type erasure), nhưng khai báo trong class file thì còn; reflection và `TypeReference` của Jackson đọc từ đó.
- Diamond `<>` chỉ suy luận được khi có kiểu đích; `var x = new ArrayList<>()` cho `ArrayList<Object>`, hãy ghi rõ `new ArrayList<String>()` khi dùng `var`.
- Ghi điểm: nhắc bounded type (`<T extends Number>`) để gọi được method của bound.
- **Hiểu lầm thường gặp:** generics làm code chạy nhanh hơn. Thực tế bytecode gần như giống hệt, chỉ có thêm cast do compiler chèn; lợi ích là an toàn kiểu.
