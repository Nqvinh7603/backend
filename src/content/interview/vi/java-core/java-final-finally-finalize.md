---
title: "final, finally và finalize khác nhau thế nào? finally có luôn chạy không?"
level: junior
access: free
order: 120
tags: [final, exceptions]
posts: [exception-trong-java, bat-bien-equals-hashcode-va-final]
related: [java-checked-vs-unchecked-exceptions, try-with-resources-suppressed-exceptions, java-immutable-class-design]
---

## Trả lời ngắn

Ba thứ chỉ giống nhau ở tên. `final` là từ khoá: biến không gán lại được, method không override được, class không kế thừa được. `finally` là khối đi kèm `try`, chạy dù có exception hay không, dùng để dọn tài nguyên. `finalize()` là method cũ GC gọi trước khi thu hồi object, không đảm bảo thời điểm, đã deprecated từ Java 9 và đánh dấu for removal từ Java 18.

## Giải thích sâu

### `final` với tham chiếu

```java
private final List<String> items = new ArrayList<>();
items.add("a");               // OK: object bên dưới vẫn sửa được
// items = new ArrayList<>(); // lỗi biên dịch: không gán lại được tham chiếu
```

`final` chỉ khoá tham chiếu, không làm object bất biến. Muốn chặn sửa thì dùng `List.copyOf(...)` hoặc `Collections.unmodifiableList`.

### `finally` chạy khi nào

`finally` chạy sau `try` bình thường, sau `catch`, kể cả khi `try` có `return`, `break`, `continue`. Không chạy khi: `System.exit()`, JVM bị kill (`kill -9`, OOM killer của container), mất điện, hoặc thread treo vô hạn trong `try`.

```java
static int f() {
    try { return 1; }
    finally { return 2; }   // trả 2, và nuốt luôn exception nếu có: đừng làm thế
}
```

Không `return` hay `throw` trong `finally`: nó ghi đè giá trị trả về và nuốt exception gốc.

### Thay thế `finalize`

Dùng try-with-resources với `AutoCloseable` để dọn tài nguyên xác định; trường hợp cần lưới an toàn thì dùng `java.lang.ref.Cleaner`.

## Mẹo trả lời / Câu hỏi nối tiếp

- Hỏi tiếp: "Biến `final` trong method có ích gì?" → rõ ý đồ, và lambda/anonymous class chỉ capture được biến (effectively) final.
- Hỏi tiếp: "`static final` khác `final`?" → hằng của class; nếu là compile-time constant thì được inline vào class gọi.
- Ý Senior: `finalize` làm chậm GC (object phải qua hàng đợi finalizer) và có thể "hồi sinh" object; đó là lý do bị loại bỏ.
- **Hiểu lầm thường gặp:** "`final List` là list bất biến". Chỉ tham chiếu bị khoá, nội dung vẫn đổi được.
