---
title: "final, finally và finalize khác nhau thế nào? finally có luôn chạy không?"
level: junior
access: free
order: 410
subtopic: classes-enums-records
tags: [final, exceptions]
posts: [exception-trong-java, bat-bien-equals-hashcode-va-final]
related: [java-checked-vs-unchecked-exceptions, try-with-resources-suppressed-exceptions, java-immutable-class-design]
quiz:
  question: "`int f() { try { return 1; } finally { return 2; } }` trả về gì?"
  options:
    - "`2`: `return` trong `finally` ghi đè giá trị của `try`"
    - "`1`, vì `try` đã `return` trước"
    - "Lỗi biên dịch: không được `return` trong `finally`"
    - "`1`, và `finally` bị bỏ qua vì đã `return`"
  answer: 0
  why: "`finally` vẫn chạy khi `try` có `return`, và `return` trong `finally` thay giá trị trả về (còn nuốt cả exception). Vì vậy đừng `return`/`throw` trong `finally`."
---

## Trả lời ngắn

Ba thứ chỉ giống tên: **`final`** là từ khoá khoá gán lại / override / kế thừa, **`finally`** là khối dọn dẹp sau `try`, **`finalize()`** là method cũ GC gọi, **deprecated từ Java 9, for removal từ Java 18**.

| | Là gì | Phải nhớ |
|---|---|---|
| `final` | từ khoá | chỉ khoá tham chiếu, không làm object bất biến |
| `finally` | khối đi sau `try` | luôn chạy, trừ `System.exit`, JVM bị kill, thread treo |
| `finalize()` | method GC gọi | đã deprecated; dùng try-with-resources, `Cleaner` |

**3 ý phải nói:**

1. **`final`** chỉ khoá **tham chiếu**: `final List` vẫn `add` được; muốn chặn sửa dùng `List.copyOf`.
2. **`finally`** chạy cả khi `try` có `return`; **đừng `return`/`throw` trong `finally`** vì nó ghi đè giá trị và nuốt exception gốc.
3. **`finalize`** bị loại vì không biết lúc nào chạy và làm chậm GC; thay bằng **try-with-resources** hoặc **`Cleaner`**.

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

## Câu hỏi nối tiếp

- **Biến `final` trong method có ích gì?** Rõ ý đồ; lambda và anonymous class chỉ capture được biến (effectively) final.
- **`static final` khác `final`?** Là hằng của class; nếu là compile-time constant thì được inline vào class gọi.
- **Bẫy:** "`final List` là list bất biến." Chỉ tham chiếu bị khoá, nội dung vẫn đổi được.
