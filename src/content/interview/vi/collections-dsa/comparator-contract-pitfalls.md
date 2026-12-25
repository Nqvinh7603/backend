---
title: "Những lỗi nào khi viết Comparator gây bug, như (a, b) -> a - b hay lỗi violates its general contract?"
level: mid
access: pro
order: 230
subtopic: sorting-comparing
tier: extended
tags: [comparator, sorting, treeset]
posts: [thuat-toan-co-ban-phan-2, treemap-comparator-va-iterator]
related: [comparable-vs-comparator, java-arrays-sort-timsort, mutable-key-hashmap-treeset]
quiz:
  question: "Comparator `(a, b) -> a - b` trên `Integer` sắp sai khi nào?"
  options:
    - "Không bao giờ, đây là cách viết chuẩn"
    - "Khi list có các phần tử trùng nhau"
    - "Khi hiệu tràn `int`, ví dụ so số âm lớn với số dương lớn"
    - "Khi list hơn 32 phần tử và TimSort chuyển sang merge"
  answer: 2
  why: "`a - b` có thể vượt phạm vi `int` và đổi dấu, làm thứ tự sai hoặc vi phạm contract. Dùng `Integer.compare` hoặc `Comparator.naturalOrder()`; phần tử trùng thì `a - b` vẫn trả 0 đúng."
  wrong:
    - "Cách viết này phổ biến nhưng có bug: `a - b` tràn khi hai số trái dấu và cách nhau quá xa."
    - "Phần tử trùng cho `a - b` bằng 0, đúng nghĩa là bằng nhau, nên sort vẫn đúng."
    - "Kích thước list không làm comparator sai. Kết quả sai đến từ giá trị của `a` và `b`, list 2 phần tử cũng dính."
---

## Trả lời ngắn

Comparator phải **đối xứng, bắc cầu, ổn định**. Viết **`a - b`** dễ **tràn số**; vi phạm thì sort ném lỗi **"violates its general contract"**.

```mermaid
flowchart TD
  B["Comparator sai"] --> O["a - b tràn số"]
  B --> T["Không bắc cầu<br/>hoặc không ổn định"]
  O --> X["TimSort ném<br/>IllegalArgumentException"]
  T --> X
  B --> Z["Chỉ so một field"]
  Z -->|"compare == 0"| S["TreeSet nuốt phần tử"]
```

**3 ý phải nói:**

1. Dùng `Integer.compare`, không dùng `a - b`.
2. Vi phạm contract thì sort thỉnh thoảng ném lỗi.
3. `TreeSet` coi `compare == 0` là trùng.

## 1. `a - b` sai ở đâu?

Giống đồng hồ 12 giờ: quá 12 lại quay về 1. Số `int` cũng vậy, vượt giới hạn thì quay sang số âm.

```java
Comparator<Integer> bad = (a, b) -> a - b;
bad.compare(Integer.MIN_VALUE, 1);   // tràn thành số dương: sai
Comparator<Integer> good = Integer::compare;
```

## 2. Ba tính chất phải giữ là gì?

- **Đối xứng**: `compare(a, b)` và `compare(b, a)` trái dấu nhau.
- **Bắc cầu**: a > b và b > c thì a > c.
- **Ổn định**: cùng hai phần tử luôn cho cùng kết quả (không dùng random, không so field đang đổi).

## 3. Vì sao `TreeSet` chỉ còn 1 phần tử?

`TreeSet` không gọi `equals`, nó coi `compare == 0` là trùng.

```java
var set = new TreeSet<>(Comparator.comparing(Employee::dept));
set.add(new Employee("IT", "An"));
set.add(new Employee("IT", "Bình"));
set.size();   // 1 → thêm .thenComparing(Employee::name)
```

## Câu hỏi nối tiếp

- **Debug lỗi contract thế nào?** Viết test kiểm ba tính chất trên dữ liệu thật, log cặp phần tử vi phạm.
- **Phần tử trùng có làm `a - b` sai không?** Không, trùng thì vẫn ra 0 đúng; lỗi nằm ở tràn số.
- **Bẫy:** "Lỗi contract lần nào cũng xuất hiện." Nó chỉ lộ với một số dữ liệu, nên dễ lọt qua test.
