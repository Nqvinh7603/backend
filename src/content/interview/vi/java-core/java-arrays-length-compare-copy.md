---
title: "Mảng trong Java: length, length() và size() khác gì nhau? Copy nông là gì, mảng 2D lưu thế nào?"
level: junior
access: pro
order: 270
subtopic: types-operators
tier: extended
tags: [arrays, memory]
posts: [mang-va-chuoi-java]
related: [java-double-equals-vs-equals, java-primitive-types-and-default-values]
quiz:
  question: "`int[][] b = a.clone(); b[0][0] = 9;` thì `a[0][0]` có đổi không?"
  options:
    - "Không: với mảng 2D, `clone()` copy sâu mọi mảng con"
    - "Lỗi biên dịch: mảng 2D không có `clone()`"
    - "Không: `b` là mảng mới, nên mọi phần tử đã được tách riêng"
    - "Có: `clone()` copy nông, hàng trong `b` vẫn là hàng của `a`"
  answer: 3
  why: "Mảng 2D là mảng của mảng; `clone()` chỉ copy mảng ngoài, các hàng vẫn dùng chung. Muốn tách hẳn phải copy từng hàng, ví dụ `map(int[]::clone)`."
  wrong:
    - "`clone()` chỉ copy một tầng: mảng ngoài mới, còn các mảng con vẫn là của `a`."
    - "Mọi mảng đều có `clone()`, và `int[][]` chỉ là mảng chứa các `int[]`."
    - "Chỉ mảng ngoài là mới; phần tử của nó là tham chiếu tới chính các hàng của `a`."
---

## Trả lời ngắn

Mảng dùng `length` (field), `String` dùng `length()`, collection dùng `size()`. Mọi cách copy mảng có sẵn đều là copy nông.

```mermaid
flowchart TD
  G["grid: int[][]"] --> R0["hàng 0: {1, 2}"]
  G --> R1["hàng 1: {3, 4}"]
  S["grid.clone()"] -->|"chỉ copy vỏ ngoài"| R0
  S -->|"dùng chung hàng"| R1
```

**3 ý phải nói:**

1. Copy nông: chỉ copy vỏ ngoài, object bên trong dùng chung.
2. Mảng 2D là mảng của mảng, phải copy từng hàng.
3. In mảng dùng `Arrays.toString`, so dùng `Arrays.equals`.

## 1. `clone()` mảng 2D vẫn dùng chung các hàng

Trong code dưới, `grid` là một mảng có hai phần tử, mỗi phần tử là tham chiếu tới một mảng `int[]`. `clone()` tạo mảng ngoài mới rồi chép hai tham chiếu đó sang. Vì thế sửa `copy[0][0]` là sửa luôn hàng 0 của `grid`.

```java
int[][] grid = {{1, 2}, {3, 4}};
int[][] copy = grid.clone();
copy[0][0] = 9;   // grid[0][0] cũng thành 9
int[][] deep = Arrays.stream(grid).map(int[]::clone).toArray(int[][]::new);
```

Dòng cuối copy từng hàng nên tách hẳn. Mảng `int[]` một chiều thì `clone()` là đủ, vì phần tử là giá trị. `Arrays.copyOf` và `System.arraycopy` cũng copy nông như vậy.

## 2. In và so sánh mảng bằng class `Arrays`

Mảng không ghi đè `toString()` và `equals()`, nên in ra chỉ thấy tên kiểu kèm mã hash, còn `equals` chỉ so tham chiếu.

```java
arr.toString();           // [I@1b6d3586 (vô nghĩa)
Arrays.toString(arr);     // [1, 2, 3]
a.equals(b);              // false nếu là hai mảng khác nhau
Arrays.equals(a, b);      // true nếu cùng phần tử
```

Mảng 2D cần `Arrays.deepToString` và `Arrays.deepEquals`, vì hai method trên chỉ xét tầng ngoài.

## 3. `length` của mảng không đổi được, `size()` thì có

`arr.length` không có ngoặc vì nó là field, chốt từ lúc tạo mảng. `s.length()` là method của `String`, cũng cố định vì `String` không sửa được. `list.size()` thay đổi theo số phần tử, nên khi chưa biết trước số lượng thì chọn `ArrayList`.

## Câu hỏi nối tiếp

- **`Arrays.asList(arr)` khác `List.of` thế nào?** `asList` không thêm bớt được nhưng `set` thì ghi xuyên vào mảng gốc; `List.of` không sửa được gì.
- **Getter trả thẳng mảng nội bộ có sao không?** Bên gọi sửa được dữ liệu bên trong object. Trả về bản copy.
- **Bẫy:** Gọi `clone()` trên mảng 2D rồi yên tâm sửa bản copy. Dữ liệu gốc đổi theo mà không có lỗi nào báo.
