---
title: "final, finally và finalize khác nhau thế nào? finally có luôn chạy không?"
level: junior
access: pro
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
  wrong:
    - "Giá trị `1` đã được tính, nhưng `finally` chạy trước khi method thoát và `return 2` thay nó."
    - "Java cho phép `return` trong `finally`; cùng lắm `javac -Xlint` cảnh báo."
    - "`return` trong `try` không bỏ qua được `finally`; `finally` vẫn chạy trước khi method trả về."
---

## Trả lời ngắn

Ba từ này chỉ giống nhau cái tên. `final` khoá biến, `finally` là khối dọn dẹp sau `try`, `finalize()` là method cũ đang chờ xoá.

| | Là gì | Phải nhớ |
|---|---|---|
| `final` | từ khoá | chỉ khoá tham chiếu, không làm object immutable |
| `finally` | khối đi sau `try` | luôn chạy, trừ `System.exit`, JVM bị kill, thread treo |
| `finalize()` | method GC gọi | đã deprecated; dùng try-with-resources, `Cleaner` |

**3 ý phải nói:**

1. `final List` vẫn thêm phần tử được.
2. `finally` chạy cả khi `try` có `return`.
3. Đừng `return` trong `finally`: nó nuốt lỗi gốc.

## 1. `final` khoá tham chiếu, không khoá nội dung

Dòng `items = new ArrayList<>()` ở dưới bị `javac` chặn, còn `items.add("a")` ngay trên nó chạy bình thường. `final` chỉ giữ cho `items` trỏ mãi vào một list, còn list chứa gì thì nó không quản.

```java
final List<String> items = new ArrayList<>();
items.add("a");              // OK
items = new ArrayList<>();   // lỗi biên dịch
```

Đặt ở method, `final` cấm lớp con override. Đặt ở class thì không ai kế thừa được, như `String`.

## 2. `return` trong `finally` ghi đè `return` của `try`

`return 1` đã tính xong giá trị, nhưng `finally` phải chạy trước khi method thoát. Ở đây `finally` lại có `return` của riêng nó, nên 2 đè lên 1.

```java
int f() {
    try { return 1; }
    finally { return 2; }  // trả 2, và nuốt luôn exception nếu có
}
```

Nếu `try` ném exception thì exception cũng mất y như vậy, không còn stack trace để xem. `finally` chỉ bị bỏ qua khi gọi `System.exit()`, JVM bị kill, hoặc `try` treo mãi.

## 3. Dùng try-with-resources thay cho `finalize`

Không ai biết GC gọi `finalize()` lúc nào, và trong lúc chờ thì file vẫn mở. Nó còn làm GC chậm đi, nên Java 18 (JEP 421) đánh dấu sẽ xoá. Hãy dùng try-with-resources, ra khỏi khối là đóng ngay.

## Câu hỏi nối tiếp

- **`static final` khác `final` thế nào?** Nó thuộc về class, mọi object dùng chung, nên hay làm hằng số.
- **Muốn list không sửa được thì làm sao?** Dùng `List.copyOf(...)`; gọi `add` vào đó sẽ ném `UnsupportedOperationException`.
- **Bẫy:** Khai `private final List` rồi trả thẳng ra getter, tưởng vậy là an toàn. Nơi gọi vẫn `clear()` được list bên trong object của bạn.
