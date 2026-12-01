---
title: "Comparable và Comparator khác nhau thế nào, khi nào dùng cái nào?"
level: junior
access: free
order: 210
subtopic: sorting-comparing
tags: [collections, sorting, comparator]
posts: [treemap-comparator-va-iterator]
related: [comparator-contract-pitfalls, hash-linked-tree-set-map-choice, merge-sort-vs-quicksort]
quiz:
  question: "Cần sắp `User` theo tên ở màn này và theo ngày tạo ở màn khác; class `User` nằm trong thư viện, không sửa được. Dùng gì?"
  options:
    - "Cho `User` implement `Comparable` hai lần với hai kiểu"
    - "Hai `Comparator`, ví dụ `Comparator.comparing(User::name)`"
    - "Override `equals` của `User` để `sort` biết thứ tự"
    - "Thêm vào `User` một `Comparable` có cờ static chọn tiêu chí"
  answer: 1
  why: "`Comparator` nằm ngoài class, tạo bao nhiêu cũng được, hợp cho class không sửa được hoặc cần nhiều cách sắp. `Comparable` chỉ cho một thứ tự tự nhiên và phải sửa chính class."
---

## Trả lời ngắn

**`Comparable`** là **thứ tự tự nhiên** nằm trong class (`compareTo`), mỗi class một cái; **`Comparator`** là cách so **tách rời** (`compare`), tạo bao nhiêu cũng được, viết bằng **`comparing`, `thenComparing`**.

```mermaid
flowchart TD
  C["record Employee"] -->|"bên trong, chỉ một"| A["Comparable<br/>compareTo theo name"]
  C -->|"bên ngoài, nhiều cái"| B["Comparator<br/>compare"]
  B --> B1["comparing(Employee::dept)"]
  B1 --> B2["thenComparing salary<br/>giảm dần"]
```

**3 ý phải nói:**

1. **`Comparable`** = một **thứ tự tự nhiên** nằm trong class; hợp với số tiền, ngày, mã version.
2. **`Comparator`** nằm ngoài class, cho class không sửa được hoặc nhiều cách sắp; dùng **`comparing`/`thenComparing`/`reversed`/`nullsLast`**.
3. Chỉ **dấu** của kết quả có nghĩa (so với 0, không so với -1); giữ **nhất quán với `equals`**.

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

## Câu hỏi nối tiếp

- **Vì sao `(a, b) -> a - b` nguy hiểm?** Tràn số với giá trị lớn; dùng `Integer.compare`.
- **So field nguyên thuỷ mà không boxing?** `Comparator.comparingInt`, `comparingLong`.
- **Bẫy:** "`compareTo` phải trả đúng -1/0/1." Chỉ dấu có ý nghĩa; code gọi phải so với 0, không so với -1.
