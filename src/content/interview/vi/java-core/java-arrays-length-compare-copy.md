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

Mảng dùng **`length`** (field), `String` dùng `length()`, danh sách dùng `size()`. Mọi cách copy mảng có sẵn đều là **copy nông**.

```mermaid
flowchart TD
  G["grid: int[][]"] --> R0["hàng 0: {1, 2}"]
  G --> R1["hàng 1: {3, 4}"]
  S["grid.clone()"] -->|"chỉ copy vỏ ngoài"| R0
  S -->|"dùng chung hàng"| R1
```

**3 ý phải nói:**

1. Copy nông: chỉ copy vỏ ngoài, phần tử bên trong dùng chung.
2. Mảng 2D là **mảng của mảng**, phải copy từng hàng.
3. In mảng dùng `Arrays.toString`, so dùng `Arrays.equals`.

## 1. `length`, `length()`, `size()` khác gì?

| Dùng cho | Cú pháp | Kích thước |
|---|---|---|
| Mảng | `arr.length` | cố định lúc tạo |
| `String` | `s.length()` | cố định |
| `List`, `Set` | `list.size()` | thay đổi được |

## 2. Copy nông là gì?

Giống photo một bìa hồ sơ: được bìa mới nhưng giấy tờ bên trong vẫn là bản gốc dùng chung.

```java
int[][] grid = {{1, 2}, {3, 4}};
int[][] copy = grid.clone();
copy[0][0] = 9;   // grid[0][0] cũng thành 9
int[][] deep = Arrays.stream(grid).map(int[]::clone).toArray(int[][]::new);
```

Mảng một chiều kiểu `int` thì copy nông là đủ, vì phần tử là giá trị.

## 3. In và so sánh mảng thế nào?

```java
arr.toString();           // [I@1b6d3586 (vô nghĩa)
Arrays.toString(arr);     // [1, 2, 3]
a.equals(b);              // false nếu là hai mảng khác nhau
Arrays.equals(a, b);      // true nếu cùng phần tử
```

## Câu hỏi nối tiếp

- **`Arrays.asList(arr)` khác `List.of` thế nào?** `asList` không thêm bớt được và ghi xuyên vào mảng gốc; `List.of` không sửa được gì.
- **Getter trả thẳng mảng nội bộ có sao không?** Người khác sửa được dữ liệu bên trong; trả bản copy.
- **Bẫy:** "`clone()` mảng 2D là copy sâu." Nó chỉ copy mảng ngoài cùng.
