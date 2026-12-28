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
    - "Vẫn phải sửa `User`, điều đề bài không cho. Cờ static còn là state toàn cục, hai màn hình sort cùng lúc sẽ đổi cờ của nhau."
---

## Trả lời ngắn

`Comparable` là thứ tự tự nhiên viết ngay trong class, mỗi class một cái. `Comparator` là cách so viết bên ngoài, tạo bao nhiêu cũng được.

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

## 1. `Comparable` cho thứ tự mặc định, `Comparator` cho thứ tự riêng

Màn danh bạ nhân viên lúc nào cũng xếp theo tên, nên thứ tự đó viết vào `compareTo` của `Employee`. Bảng lương lại cần gom theo phòng, trong mỗi phòng lương cao đứng trước. Thứ tự này chỉ màn đó dùng, nên tạo một `Comparator` tại chỗ:

```java
record Employee(String dept, String name, int salary) implements Comparable<Employee> {
    public int compareTo(Employee o) { return name.compareTo(o.name); }
}
list.sort(Comparator.comparing(Employee::dept)
    .thenComparing(Employee::salary, Comparator.reverseOrder()));
```

Danh bạ thì gọi `list.sort(null)` hoặc `Collections.sort(list)`, Java tự dùng `compareTo`.

## 2. Dùng `Comparator` cho class không sửa được

`Comparable` đòi sửa chính class đó, mà class trong file jar thì không sửa được. `Comparator` đứng ngoài nên sắp được mọi class, kể cả class không có `compareTo`.

Class của mình thì xem nó có một thứ tự ai cũng nghĩ tới ngay không, như ngày tháng hay số tiền. Có thì cho implement `Comparable`. Còn phải hỏi "xếp theo gì" thì để `Comparator`.

## 3. `compareTo` nên nhất quán với `equals`

Hai số `BigDecimal` `2.0` và `2.00` được tính là một hay hai phần tử tuỳ loại set:

```java
var a = new BigDecimal("2.0"); var b = new BigDecimal("2.00");
new TreeSet<>(List.of(a, b)).size();   // 1 (compareTo = 0)
new HashSet<>(List.of(a, b)).size();   // 2 (equals khác)
```

`TreeSet` coi `compareTo` ra 0 là trùng và không hề gọi `equals`. Khi tự viết `compareTo`, giữ cho nó ra 0 đúng những lúc `equals` trả `true`. Với `Employee` ở trên, hai người trùng tên khác phòng sẽ bị `TreeSet` bỏ mất một.

## Câu hỏi nối tiếp

- **Phần tử `null` thì sao?** Bọc bằng `Comparator.nullsLast(...)` hoặc `nullsFirst`.
- **Đảo thứ tự?** Gọi `.reversed()` hoặc `Comparator.reverseOrder()`.
- **Bẫy:** Viết `if (a.compareTo(b) == 1)` có lúc chạy đúng, có lúc không, vì `"d".compareTo("a")` trả 3. Luôn so với 0.
