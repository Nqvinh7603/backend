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

Lambda chỉ dùng được biến cục bộ **effectively final**: biến **không bị gán lại** sau khi tạo. Lý do: lambda nhận **bản copy** giá trị lúc được tạo.

```mermaid
flowchart TD
  V["int count = 0<br/>trong stack frame"] -->|"lambda capture"| C["bản copy giá trị"]
  V -->|"count++ trong lambda"| E["lỗi biên dịch"]
  C --> L["lambda chạy sau<br/>trên executor"]
  L -->|"this"| O["object class bao ngoài"]
```

**3 ý phải nói:**

1. `count++` bên trong lambda là lỗi biên dịch.
2. Cần đếm thì dùng `count()` hoặc `AtomicInteger`.
3. `this` trong lambda là object của class bao ngoài.

## 1. Effectively final trông thế nào?

```java
int count = 0;
list.forEach(x -> count++);                    // lỗi: count bị gán lại
AtomicInteger counter = new AtomicInteger();
list.forEach(x -> counter.incrementAndGet());  // OK
long total = list.stream().filter(...).count(); // gọn nhất
```

## 2. Vì sao lambda phải copy giá trị?

Giống chụp ảnh tấm bảng rồi mang đi: bạn có bản chụp, không sửa được tấm bảng gốc.

- Biến cục bộ mất khi method kết thúc.
- Lambda có thể chạy sau đó, trên thread khác.
- Nên Java chỉ cho đọc bản copy và cấm gán lại.

## 3. `this` trong lambda trỏ tới đâu?

| | Lambda | Anonymous class |
|---|---|---|
| `this` | class bao ngoài | chính anonymous class |

## Câu hỏi nối tiếp

- **Mẹo `int[] c = {0}` có ổn không?** Qua mặt được compiler nhưng sai khi chạy song song; dùng `count()`.
- **Lambda dùng `this` có rủi ro gì?** Nó giữ cả object bao ngoài; đưa vào chỗ sống lâu thì object đó không được dọn.
- **Bẫy:** "Effectively final nghĩa là object không đổi." Chỉ biến không gán lại; nội dung object vẫn sửa được.
