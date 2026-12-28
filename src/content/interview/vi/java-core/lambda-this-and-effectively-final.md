---
title: "Effectively final là gì, vì sao lambda chỉ dùng được biến cục bộ effectively final? this trong lambda trỏ tới đâu?"
level: mid
access: pro
order: 730
subtopic: lambda-streams
tier: extended
tags: [lambda, closures]
posts: [nested-class-va-lambda, java-co-ban-phan-2]
related: [java-nested-inner-anonymous-classes, inner-class-lambda-memory-leak, java-race-condition]
quiz:
  question: "`int count = 0; list.forEach(x -> count++);` Kết quả?"
  options:
    - "Chạy được, `count` bằng số phần tử"
    - "Lỗi biên dịch: `count` không effectively final"
    - "Chạy được, nhưng `count` vẫn bằng 0 vì lambda sửa bản copy"
    - "Ném `ConcurrentModificationException`"
  answer: 1
  why: "Lambda chỉ capture bản copy của biến cục bộ effectively final, nên không được sửa nó. Cần đếm thì dùng `count()` của stream hoặc `AtomicInteger`."
  wrong:
    - "Code không biên dịch được, vì lambda không được gán lại biến cục bộ mà nó capture."
    - "Lambda đúng là nhận bản copy, và chính vì vậy compiler cấm sửa luôn thay vì để sửa âm thầm trên bản copy."
    - "Exception đó dành cho việc sửa cấu trúc list khi đang duyệt; ở đây lỗi xảy ra từ lúc biên dịch."
---

## Trả lời ngắn

Biến cục bộ mà lambda dùng phải effectively final, tức là không bị gán lại. Lambda chỉ giữ bản copy giá trị lúc nó được tạo.

```mermaid
flowchart TD
  V["int count = 0<br/>trong stack frame"] -->|"lambda capture"| C["bản copy giá trị"]
  V -->|"count++ trong lambda"| E["lỗi biên dịch"]
  C --> L["lambda chạy sau<br/>trên executor"]
  L -->|"this"| O["object class bao ngoài"]
```

**3 ý phải nói:**

1. `count++` trong lambda là lỗi biên dịch.
2. Cần đếm thì dùng `count()` hoặc `AtomicInteger`.
3. `this` trong lambda là object bao ngoài.

## 1. `count++` trong lambda không biên dịch được

Đoạn đếm phần tử dưới đây dừng ở dòng thứ hai. `javac` báo `local variables referenced from a lambda expression must be final or effectively final`, vì `count` bị gán lại.

```java
int count = 0;
list.forEach(x -> count++);                    // lỗi: count bị gán lại
AtomicInteger counter = new AtomicInteger();
list.forEach(x -> counter.incrementAndGet());  // OK
long total = list.stream().filter(...).count(); // gọn nhất
```

`AtomicInteger` dùng được vì biến `counter` luôn trỏ tới một object, chỉ con số bên trong thay đổi. Nếu chỉ cần đếm thì chọn `count()`, không phải giữ biến nào bên ngoài.

## 2. Lambda có thể chạy sau khi biến cục bộ đã mất

Biến cục bộ nằm trong stack frame và mất khi method trả về. Lambda thì có thể được đưa vào executor, chạy sau đó trên thread khác. Vì vậy Java copy giá trị vào lambda ngay lúc tạo.

Nếu được gán lại, bản copy và biến gốc sẽ lệch nhau mà không có lỗi nào. Compiler cấm luôn từ đầu. Field của object thì vẫn sửa được trong lambda, vì lambda giữ `this` và truy cập field qua đó.

## 3. `this` trong lambda khác `this` trong anonymous class

Lambda viết trong `OrderService` thì `this` là chính object `OrderService` đó. Đổi sang anonymous class, `this` trở thành object của anonymous class, và muốn trỏ ra ngoài phải viết `OrderService.this`.

## Câu hỏi nối tiếp

- **Mẹo `int[] c = {0}` có ổn không?** Biên dịch được, nhưng nhiều thread cùng `c[0]++` thì đếm thiếu. Dùng `count()`.
- **Lambda dùng `this` có rủi ro gì?** Nó giữ cả object bao ngoài. Lambda nằm trong một `static` list thì object đó không được GC dọn.
- **Bẫy:** Effectively final chỉ ràng buộc biến. `ArrayList` được capture vẫn `add` được, nên hai thread cùng thêm vào vẫn có thể mất phần tử.
