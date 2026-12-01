---
title: "Những lỗi nào khi viết Comparator gây bug, như (a, b) -> a - b hay lỗi violates its general contract?"
level: mid
access: pro
order: 230
subtopic: sorting-comparing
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
---

## Trả lời ngắn

Comparator phải là **thứ tự toàn phần nhất quán**: đối xứng về dấu, bắc cầu, ổn định. **`a - b` tràn số**, TimSort gặp vi phạm thì ném **`Comparison method violates its general contract!`**, còn `TreeSet` coi **`compare == 0` là trùng**.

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

1. Không dùng **`(a, b) -> a - b`** (tràn số khi giá trị lớn, trái dấu); dùng **`Integer.compare`**, **`Comparator.comparing`**.
2. Comparator phải **đối xứng, bắc cầu, ổn định**; vi phạm thì **TimSort** ném lỗi contract, thường chỉ thỉnh thoảng.
3. **`TreeSet`/`TreeMap`** coi **`compare == 0` là trùng**: thêm **khoá phụ duy nhất** để không mất phần tử.

## 1. `a - b` sai ở đâu?

```java
Comparator<Integer> bad = (a, b) -> a - b;
bad.compare(Integer.MIN_VALUE, 1);   // MIN_VALUE - 1 tràn thành MAX_VALUE: dương, sai!
Comparator<Integer> good = Integer::compare;   // hoặc Comparator.naturalOrder()
```

ID, timestamp, số tiền dạng `long` ép về `int` đều dễ tràn.

## 2. Những gì gây "violates its general contract"?

- **Không đối xứng**: `return a.x < b.x ? -1 : 1;` không bao giờ trả 0, nên `compare(a, a)` = 1.
- **Không bắc cầu**: so "gần bằng" với ngưỡng (`abs(a - b) < 0.01 → 0`), hoặc trộn nhiều tiêu chí lộn xộn.
- **Không ổn định theo thời gian**: dùng `Math.random()`, `System.currentTimeMillis()`, hoặc field bị thread khác sửa trong lúc sort.
- **`null` hoặc `NaN`** xử lý không nhất quán.

## 3. Debug thế nào?

1. Viết test kiểm tra ba tính chất (đối xứng, bắc cầu, nhất quán) trên dữ liệu thật; property-based test với jqwik rất hợp.
2. Log cặp phần tử vi phạm.
3. Viết lại bằng `Comparator.comparing(...).thenComparing(...)`.

## 4. Vì sao `TreeSet` chỉ còn 1 phần tử?

```java
Set<Employee> set = new TreeSet<>(Comparator.comparing(Employee::dept));
set.add(new Employee("IT", "An"));
set.add(new Employee("IT", "Bình"));
set.size();   // 1 (compare == 0 nên coi là trùng)
```

`TreeSet` **không gọi `equals`**. Sửa bằng khoá phụ duy nhất: `.thenComparing(Employee::id)`.

## Câu hỏi nối tiếp

- **Vì sao lỗi contract chỉ thỉnh thoảng xuất hiện?** TimSort chỉ phát hiện khi gặp đúng mẫu dữ liệu lúc merge run, thường với hơn 32 phần tử.
- **So `double` thế nào?** `Double.compare`, xử lý đúng `NaN` và `-0.0`.
- **Bẫy:** "`a - b` an toàn vì số không lớn tới vậy." Giá trị `long` ép về `int` và dữ liệu thật vượt giả định rất nhanh.
