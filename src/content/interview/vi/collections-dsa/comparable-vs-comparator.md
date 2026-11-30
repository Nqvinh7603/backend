---
title: "Comparable và Comparator khác nhau thế nào, khi nào dùng cái nào?"
level: junior
access: free
order: 210
subtopic: sorting-comparing
tags: [collections, sorting, comparator]
posts: [treemap-comparator-va-iterator]
related: [comparator-contract-pitfalls, hash-linked-tree-set-map-choice, merge-sort-vs-quicksort]
---

## Trả lời ngắn

**`Comparable`** định nghĩa **thứ tự tự nhiên** ngay trong class (`compareTo`), mỗi class chỉ có một. **`Comparator`** là cách so sánh **tách rời** (`compare`), tạo bao nhiêu cũng được, dùng cho class không sửa được hoặc khi cần nhiều kiểu sắp xếp. Từ Java 8 nên viết `Comparator` bằng factory như **`comparing`, `thenComparing`**.

## 1. Viết hai loại thế nào?

```java
record Employee(String dept, String name, int salary) implements Comparable<Employee> {
    public int compareTo(Employee o) { return name.compareTo(o.name); }   // thứ tự tự nhiên
}

Comparator<Employee> byDeptThenSalaryDesc =
    Comparator.comparing(Employee::dept)
              .thenComparing(Employee::salary, Comparator.reverseOrder());

list.sort(byDeptThenSalaryDesc);
Comparator<Employee> nullSafe = Comparator.nullsLast(byDeptThenSalaryDesc);
```

## 2. Khi nào chọn cái nào?

| Tình huống | Chọn |
|---|---|
| Thứ tự hiển nhiên, duy nhất (số tiền, ngày, mã version) | `Comparable` |
| Class của thư viện, không sửa được | `Comparator` |
| Nhiều cách sắp: theo tên, theo lương, theo phòng | `Comparator` |
| Thứ tự phụ thuộc ngữ cảnh (locale, yêu cầu UI) | `Comparator` |

## 3. Giá trị trả về nghĩa là gì?

- **Số âm**: `a` đứng trước `b`.
- **0**: ngang nhau.
- **Số dương**: `a` đứng sau `b`.

Chỉ **dấu** quan trọng, không phải độ lớn. `TreeMap`, `TreeSet`, `PriorityQueue`, `Collections.sort` đều dựa vào quy ước này.

## 4. Vì sao nên nhất quán với `equals`?

Nên giữ `compareTo == 0` **khi và chỉ khi** `equals`. Nếu không, `TreeSet` và `HashSet` cho kết quả khác nhau trên cùng dữ liệu.

```java
var a = new BigDecimal("2.0"); var b = new BigDecimal("2.00");
a.compareTo(b);                        // 0
a.equals(b);                           // false
new TreeSet<>(List.of(a, b)).size();   // 1
new HashSet<>(List.of(a, b)).size();   // 2
```

## Tóm tắt

- `Comparable`: một thứ tự tự nhiên, nằm trong class.
- `Comparator`: nhiều chiến lược, nằm ngoài class.
- Dùng `comparing`/`thenComparing`/`reversed`/`nullsLast`.
- Chỉ dấu của kết quả có ý nghĩa; giữ nhất quán với `equals`.

## Câu hỏi nối tiếp

- **Vì sao `(a, b) -> a - b` nguy hiểm?** Tràn số với giá trị lớn; dùng `Integer.compare`.
- **So field nguyên thuỷ mà không boxing?** `Comparator.comparingInt`, `comparingLong`.
- **Bẫy:** "`compareTo` phải trả đúng -1/0/1." Chỉ dấu có ý nghĩa; code gọi phải so với 0, không so với -1.
