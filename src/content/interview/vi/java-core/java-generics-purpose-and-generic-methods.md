---
title: "Generics giải quyết vấn đề gì? Generic class và generic method khác nhau thế nào?"
level: junior
access: free
order: 610
subtopic: generics
tags: [generics, type-safety]
posts: [generics-trong-java]
related: [generics-wildcards-pecs, java-type-erasure-limitations]
quiz:
  question: "So với `List` raw kèm cast tay, dùng `List<String>` mang lại gì chính?"
  options:
    - "Bytecode chạy nhanh hơn vì không còn lệnh cast"
    - "Lưu được primitive trực tiếp, như `List<int>`"
    - "Bắt lỗi sai kiểu lúc biên dịch thay vì `ClassCastException` lúc chạy"
    - "Giữ type argument lúc chạy nên `instanceof List<String>` dùng được"
  answer: 2
  why: "Generics là an toàn kiểu lúc biên dịch và bỏ cast tay; bytecode gần như giống hệt nên không nhanh hơn. Type parameter chỉ nhận kiểu tham chiếu."
---

## Trả lời ngắn

Generics **tham số hoá kiểu** để compiler kiểm tra lúc biên dịch: bỏ cast tay, đẩy `ClassCastException` từ runtime lên **compile time**. **Generic class** khai báo kiểu ở mức class (`Box<T>`); **generic method** khai báo riêng ở method, compiler tự suy luận `T` mỗi lần gọi.

```mermaid
flowchart TD
  R["Raw List chứa Object"] -->|"get rồi cast tay"| E["ClassCastException<br/>lúc runtime"]
  G["List of String"] -->|"add(42)"| C["Lỗi compile<br/>chặn ngay"]
  G -->|"get"| S["Ra String<br/>không cần cast"]
```

**3 ý phải nói:**

1. Generics cho **an toàn kiểu lúc biên dịch**, bỏ cast tay, code dùng lại cho nhiều kiểu; bytecode gần như giống hệt nên không nhanh hơn.
2. Kiểu là **trạng thái của object** → generic class (`Repository<T, ID>`); chỉ liên quan **một lần gọi** → generic method (`List.of`).
3. Type parameter chỉ nhận **kiểu tham chiếu** (không `int`); `var` + `<>` thành `ArrayList<Object>`, nên ghi rõ kiểu.

## 1. Trước khi có generics thì sao?

Trước Java 5, `List` chứa `Object`. Lấy ra phải cast, sai kiểu chỉ lộ khi chạy.

```java
List raw = new ArrayList();
raw.add(42);
String s = (String) raw.get(0);   // ClassCastException lúc runtime

List<String> names = new ArrayList<>();
names.add(42);                    // lỗi compile, chặn ngay
```

## 2. Generic class và generic method khác gì?

```java
class Box<T> {                                       // generic class: T gắn với instance
    private T value;
    T get() { return value; }
}
static <T extends Comparable<T>> T max(T a, T b) {   // generic method
    return a.compareTo(b) >= 0 ? a : b;
}
```

| Tiêu chí | Generic class | Generic method |
|---|---|---|
| Kiểu là | trạng thái của object (field, nhiều method dùng) | chỉ liên quan một lần gọi |
| Ví dụ | `Repository<T, ID>` | `Collections.sort`, `List.of` |
| Static method dùng được? | Không dùng được `T` của class | Có, tự khai báo `<T>` |

## 3. Diamond `<>` và `var` có bẫy gì?

```java
Box<String> b = new Box<>();      // suy luận từ vế trái
var list = new ArrayList<>();     // thành ArrayList<Object>
var ok = new ArrayList<String>(); // ghi rõ khi dùng var
```

Diamond chỉ suy luận được khi có **kiểu đích**.

## 4. Primitive và mảng thì sao?

- Type parameter chỉ nhận **kiểu tham chiếu**: `T` không thể là `int`.
- `<T> void print(T[] arr)` không nhận `int[]`; phải dùng `Integer[]` hoặc overload riêng.
- API công khai nên nhận `List<T>` / `Collection<? extends T>` thay vì mảng: mảng covariant, không an toàn kiểu.

## Câu hỏi nối tiếp

- **Generics có tồn tại lúc runtime không?** Object không giữ type argument (type erasure), nhưng khai báo trong class file thì còn; reflection và `TypeReference` của Jackson đọc từ đó.
- **Bounded type để làm gì?** `<T extends Number>` cho phép gọi method của bound, như `doubleValue()`.
- **Trong dự án hay gặp generics ở đâu?** `JpaRepository<User, Long>`, `ApiResponse<T>` bọc dữ liệu trả về, `Page<T>`, `Optional<T>`, `ResponseEntity<T>`.
- **Đặt tên type parameter thế nào?** Quy ước một chữ hoa: `T` (type), `E` (element), `K`/`V` (key/value), `R` (kết quả), thêm `U`, `S` khi cần nhiều kiểu.
- **Bẫy:** "Generics làm code chạy nhanh hơn." Bytecode gần như giống hệt, chỉ thêm cast do compiler chèn; lợi ích là an toàn kiểu.
