---
title: "Comparable và Comparator khác nhau thế nào, khi nào dùng cái nào?"
level: junior
access: pro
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
  wrong:
    - "Một class không implement được cùng interface generic hai lần, và `User` trong thư viện cũng không sửa được."
    - "`equals` chỉ trả lời bằng hay không bằng, không nói ai đứng trước. `sort` cần `compareTo` hoặc `Comparator`."
    - "Vẫn phải sửa `User`, điều đề bài không cho. Cờ static còn là state toàn cục, hai màn sort cùng lúc sẽ đạp nhau."
---

## Trả lời ngắn

**`Comparable`** là **thứ tự tự nhiên** viết trong class, mỗi class một cái. **`Comparator`** là cách so **nằm ngoài class**, tạo bao nhiêu cũng được.

```mermaid
flowchart TD
  C["record Employee"] -->|"bên trong, chỉ một"| A["Comparable<br/>compareTo theo name"]
  C -->|"bên ngoài, nhiều cái"| B["Comparator<br/>compare"]
  B --> B1["comparing(Employee::dept)"]
  B1 --> B2["thenComparing salary<br/>giảm dần"]
```

**3 ý phải nói:**

1. `Comparable`: một thứ tự duy nhất, sửa trong class.
2. `Comparator`: nhiều cách sắp, class nào cũng dùng được.
3. Kết quả chỉ xét dấu: âm, 0, dương.

## 1. Viết hai loại thế nào?

Giống xếp học sinh: "theo số báo danh" là thứ tự tự nhiên; "theo chiều cao" hay "theo điểm" là cách xếp riêng từng lúc.

```java
record Employee(String dept, String name, int salary) implements Comparable<Employee> {
    public int compareTo(Employee o) { return name.compareTo(o.name); }
}
list.sort(Comparator.comparing(Employee::dept)
    .thenComparing(Employee::salary, Comparator.reverseOrder()));
```

## 2. Khi nào chọn cái nào?

| Tình huống | Chọn |
|---|---|
| Thứ tự hiển nhiên, duy nhất (ngày, số tiền) | `Comparable` |
| Class của thư viện, không sửa được | `Comparator` |
| Nhiều cách sắp: theo tên, theo lương | `Comparator` |

## 3. Vì sao nên nhất quán với `equals`?

Nên giữ `compareTo == 0` khi và chỉ khi `equals` đúng; nếu không, `TreeSet` và `HashSet` cho kết quả khác nhau.

```java
var a = new BigDecimal("2.0"); var b = new BigDecimal("2.00");
new TreeSet<>(List.of(a, b)).size();   // 1 (compareTo = 0)
new HashSet<>(List.of(a, b)).size();   // 2 (equals khác)
```

## Câu hỏi nối tiếp

- **Phần tử `null` thì sao?** Bọc bằng `Comparator.nullsLast(...)` hoặc `nullsFirst`.
- **Đảo thứ tự?** Gọi `.reversed()` hoặc `Comparator.reverseOrder()`.
- **Bẫy:** "Kết quả phải đúng -1, 0, 1." Chỉ dấu có nghĩa, nên so với 0.
