---
title: "Comparable và Comparator khác nhau thế nào, khi nào dùng cái nào?"
level: junior
access: free
order: 60
tags: [collections, sorting, comparator]
posts: [treemap-comparator-va-iterator]
related: [comparator-contract-pitfalls, hash-linked-tree-set-map-choice, stable-sort]
---

## Trả lời ngắn

`Comparable` định nghĩa **thứ tự tự nhiên** ngay trong class (`compareTo`), mỗi class chỉ có một. `Comparator` là chiến lược so sánh **tách rời** (`compare`), tạo bao nhiêu cũng được, dùng cho class bạn không sửa được hoặc khi cần nhiều cách sắp xếp. Từ Java 8, nên viết `Comparator` bằng các factory như `comparing`, `thenComparing`.

## Giải thích sâu

```java
record Employee(String dept, String name, int salary) implements Comparable<Employee> {
    public int compareTo(Employee o) { return name.compareTo(o.name); } // thứ tự tự nhiên
}

Comparator<Employee> byDeptThenSalaryDesc =
    Comparator.comparing(Employee::dept)
              .thenComparing(Employee::salary, Comparator.reverseOrder());

list.sort(byDeptThenSalaryDesc);
Comparator<Employee> nullSafe = Comparator.nullsLast(byDeptThenSalaryDesc);
```

### Chọn cái nào

| Tình huống | Chọn |
|---|---|
| Thứ tự hiển nhiên, duy nhất (số tiền, ngày, mã version) | `Comparable` |
| Class của thư viện, không sửa được | `Comparator` |
| Nhiều cách sắp: theo tên, theo lương, theo phòng | `Comparator` |
| Thứ tự phụ thuộc ngữ cảnh (locale, yêu cầu UI) | `Comparator` |

### Quy ước giá trị trả về

Số âm nếu `a` đứng trước `b`, 0 nếu ngang nhau, số dương nếu sau. Chỉ dấu quan trọng, không phải độ lớn. `TreeMap`, `TreeSet`, `PriorityQueue`, `Collections.sort` đều dựa vào quy ước này.

Nên giữ `compareTo` **nhất quán với `equals`** (`compareTo == 0` khi và chỉ khi `equals`), nếu không `TreeSet` và `HashSet` sẽ cho kết quả khác nhau với cùng dữ liệu. `BigDecimal` là ví dụ nổi tiếng không nhất quán: `2.0` và `2.00` có `compareTo == 0` nhưng không `equals`.

## Mẹo trả lời / Câu hỏi nối tiếp

- Hỏi tiếp: vì sao `(a, b) -> a - b` nguy hiểm? Tràn số với giá trị lớn; dùng `Integer.compare`.
- Dùng `Comparator.comparingInt` để tránh boxing khi so sánh field nguyên thuỷ.
- **Hiểu lầm thường gặp:** `compareTo` phải trả đúng -1/0/1. Chỉ dấu có ý nghĩa; code gọi phải so với 0, không so với -1.
