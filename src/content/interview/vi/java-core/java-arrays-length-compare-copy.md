---
title: "Mảng trong Java: length, length() và size() khác gì nhau? Copy nông là gì, mảng 2D lưu thế nào?"
level: junior
access: free
order: 270
subtopic: types-operators
tags: [arrays, memory]
posts: [mang-va-chuoi-java]
related: [java-double-equals-vs-equals, java-primitive-types-and-default-values]
---

## Trả lời ngắn

**`length` là field của mảng**, `length()` là method của `String`, `size()` là method của `Collection`. `clone()`, `Arrays.copyOf`, `System.arraycopy` đều **copy nông** (chỉ copy tham chiếu). Mảng 2D là **mảng của mảng**, nên copy 2D phải copy từng hàng.

## 1. `length`, `length()`, `size()` khác gì?

| Dùng cho | Cú pháp | Loại |
|---|---|---|
| Mảng | `arr.length` | field, kích thước cố định |
| `String` | `s.length()` | method |
| `List`, `Set`, `Map` | `list.size()` | method, thay đổi được |

Mảng là object trên heap, kích thước chốt lúc tạo.

## 2. Copy nông là gì?

Copy **vỏ ngoài**, phần tử bên trong vẫn dùng chung.

```java
int[][] grid = {{1, 2}, {3, 4}};
int[][] shallow = grid.clone();
shallow[0][0] = 99;     // grid[0][0] cũng thành 99 (cùng mảng hàng)

int[][] deep = Arrays.stream(grid).map(int[]::clone).toArray(int[][]::new);
```

- **Mảng primitive 1 chiều**: copy nông là đủ, phần tử là giá trị.
- **Mảng object** (`Order[]`): hai mảng trỏ tới cùng các `Order`; muốn độc lập thì copy từng object hoặc dùng object bất biến.

## 3. Mảng 2D lưu thế nào?

Mỗi hàng là **một mảng `int[]` riêng**, có thể dài ngắn khác nhau (jagged, mảng răng cưa). Mỗi hàng nằm liền nhau trong bộ nhớ, nhưng các hàng thì không.

Vì vậy **duyệt theo hàng nhanh hơn theo cột**: `j` ở vòng trong tận dụng cache line (64 byte, chứa 16 `int`) và prefetch của CPU. Duyệt theo cột nhảy qua nhiều mảng, gây cache miss; ma trận lớn có thể chậm hơn vài lần.

## 4. In và so sánh mảng thế nào?

```java
arr.toString();                 // [I@1b6d3586 (vô nghĩa)
Arrays.toString(arr);           // [1, 2, 3]
Arrays.deepToString(grid);      // [[1, 2], [3, 4]]
a.equals(b);                    // false nếu khác object (so tham chiếu)
Arrays.equals(a, b);            // true nếu cùng phần tử; 2D dùng deepEquals
```

## Tóm tắt

- Mảng `length`, `String` `length()`, collection `size()`.
- Mọi cách copy có sẵn đều nông; 2D phải copy từng hàng.
- Mảng 2D = mảng của mảng, hàng có thể khác độ dài.
- Duyệt theo hàng thân thiện cache hơn theo cột.

## Câu hỏi nối tiếp

- **`Arrays.sort` dùng thuật toán gì?** Primitive: Dual-Pivot Quicksort (không cần ổn định vì giá trị bằng nhau không phân biệt được). Object: TimSort, ổn định, cần khi sắp theo nhiều tiêu chí.
- **`Arrays.asList(arr)` khác `List.of` thế nào?** `asList` kích thước cố định, ghi xuyên vào mảng gốc; `List.of` bất biến hoàn toàn.
- **Getter trả mảng nội bộ có sao không?** Lộ trạng thái; trả bản copy hoặc `List.copyOf`.
- **Bẫy:** "`clone()` mảng 2D là deep copy." Nó chỉ copy mảng ngoài cùng.
