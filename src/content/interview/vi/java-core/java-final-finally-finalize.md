---
title: "final, finally và finalize khác nhau thế nào? finally có luôn chạy không?"
level: junior
access: free
order: 410
subtopic: classes-enums-records
tags: [final, exceptions]
posts: [exception-trong-java, bat-bien-equals-hashcode-va-final]
related: [java-checked-vs-unchecked-exceptions, try-with-resources-suppressed-exceptions, java-immutable-class-design]
---

## Trả lời ngắn

Ba thứ chỉ giống tên. **`final`** là từ khoá: không gán lại, không override, không kế thừa. **`finally`** là khối đi kèm `try`, chạy dù có exception hay không, dùng để dọn tài nguyên. **`finalize()`** là method cũ GC gọi trước khi thu hồi object, **deprecated từ Java 9, đánh dấu for removal từ Java 18**.

## 1. `final` khoá cái gì?

| Đặt ở | Ý nghĩa |
|---|---|
| Biến | Không gán lại được |
| Method | Lớp con không override được |
| Class | Không kế thừa được (`String`) |

```java
private final List<String> items = new ArrayList<>();
items.add("a");               // OK: object bên dưới vẫn sửa được
items = new ArrayList<>();    // lỗi biên dịch: không gán lại tham chiếu
```

`final` chỉ khoá **tham chiếu**, không làm object bất biến. Muốn chặn sửa thì dùng `List.copyOf(...)` hoặc `Collections.unmodifiableList`.

## 2. `finally` có luôn chạy không?

Chạy sau `try` bình thường, sau `catch`, kể cả khi `try` có `return`, `break`, `continue`.

**Không chạy** khi:
- `System.exit()`;
- JVM bị kill (`kill -9`, OOM killer của container) hoặc mất điện;
- thread treo vô hạn trong `try`.

## 3. `return` trong `finally` có sao không?

```java
static int f() {
    try { return 1; }
    finally { return 2; }   // trả 2, và nuốt luôn exception nếu có
}
```

Đừng `return` hay `throw` trong `finally`: nó ghi đè giá trị trả về và **nuốt exception gốc**.

## 4. Dùng gì thay `finalize`?

- **try-with-resources** với `AutoCloseable`: dọn tài nguyên đúng lúc, xác định.
- **`java.lang.ref.Cleaner`**: lưới an toàn khi người dùng quên `close()`.

`finalize` bị loại vì không đảm bảo thời điểm chạy, làm chậm GC (object phải qua hàng đợi finalizer) và có thể "hồi sinh" object.

## Tóm tắt

- `final`: khoá gán lại / override / kế thừa; không làm object bất biến.
- `finally`: luôn chạy trừ khi JVM dừng hoặc thread treo.
- Không `return`/`throw` trong `finally`.
- `finalize` đã deprecated; dùng try-with-resources hoặc `Cleaner`.

## Câu hỏi nối tiếp

- **Biến `final` trong method có ích gì?** Rõ ý đồ; lambda và anonymous class chỉ capture được biến (effectively) final.
- **`static final` khác `final`?** Là hằng của class; nếu là compile-time constant thì được inline vào class gọi.
- **Bẫy:** "`final List` là list bất biến." Chỉ tham chiếu bị khoá, nội dung vẫn đổi được.
