---
title: "Những lỗi nào khi viết Comparator gây bug, như (a, b) -> a - b hay lỗi violates its general contract?"
level: mid
access: pro
order: 160
tags: [comparator, sorting, treeset]
posts: [thuat-toan-co-ban-phan-2, treemap-comparator-va-iterator]
related: [comparable-vs-comparator, java-arrays-sort-timsort, mutable-key-hashmap-treeset]
---

## Trả lời ngắn

Comparator phải là một thứ tự toàn phần nhất quán: đối xứng về dấu, bắc cầu, và cho cùng kết quả mỗi lần gọi. `(a, b) -> a - b` tràn số khi hai giá trị trái dấu và lớn, làm dấu kết quả sai. TimSort phát hiện vi phạm và ném `IllegalArgumentException: Comparison method violates its general contract!`. Còn `TreeSet`/`TreeMap` coi `compare == 0` là trùng, nên comparator chỉ so một field sẽ âm thầm "nuốt" phần tử.

## Giải thích sâu

### Tràn số

```java
Comparator<Integer> bad = (a, b) -> a - b;
bad.compare(Integer.MIN_VALUE, 1);   // MIN_VALUE - 1 tràn thành MAX_VALUE: dương, sai!
Comparator<Integer> good = Integer::compare;           // hoặc Comparator.naturalOrder()
```

### Vi phạm hợp đồng

Các nguyên nhân hay gặp:

- Không đối xứng: `return a.x < b.x ? -1 : 1;` — không bao giờ trả 0, nên `compare(a, a)` = 1.
- Không bắc cầu: so sánh "gần bằng" với ngưỡng (`abs(a - b) < 0.01 → 0`), hoặc trộn nhiều tiêu chí lộn xộn.
- Không ổn định theo thời gian: dùng `Math.random()`, `System.currentTimeMillis()`, hoặc field bị thread khác sửa trong lúc sort.
- Xử lý `null` hoặc `NaN` không nhất quán.

Debug: viết test kiểm tra ba tính chất trên tập dữ liệu thật (property-based test với jqwik rất hợp), log cặp phần tử vi phạm, rồi viết lại bằng `Comparator.comparing(...).thenComparing(...)`.

### TreeSet size vẫn là 1

```java
Set<Employee> set = new TreeSet<>(Comparator.comparing(Employee::dept));
set.add(new Employee("IT", "An"));
set.add(new Employee("IT", "Bình"));
set.size(); // 1 — compare == 0 nên coi là trùng
```

`TreeSet` không gọi `equals`. Sửa bằng cách thêm khoá phụ duy nhất: `.thenComparing(Employee::id)`.

## Mẹo trả lời / Câu hỏi nối tiếp

- Hỏi tiếp: vì sao lỗi contract chỉ xuất hiện thỉnh thoảng? TimSort chỉ phát hiện khi gặp đúng mẫu dữ liệu khi merge run, thường với hơn 32 phần tử.
- Ý ghi điểm: so sánh `double` thì dùng `Double.compare` để xử lý `NaN` và `-0.0` đúng.
- **Hiểu lầm thường gặp:** `a - b` an toàn vì "số không lớn tới vậy". ID, timestamp, số tiền dạng `long` ép về `int` đều dễ tràn.
