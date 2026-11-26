---
title: "Mảng trong Java: length, length() và size() khác gì nhau? Copy nông là gì, mảng 2D lưu thế nào?"
level: mid
access: free
order: 110
tags: [arrays, memory]
posts: [mang-va-chuoi-java]
related: [java-double-equals-vs-equals, java-primitive-types-and-default-values]
---

## Trả lời ngắn

`length` là field của mảng, `length()` là method của `String`, `size()` là method của `Collection`. Mảng có kích thước cố định, là object trên heap. `Arrays.copyOf`, `clone()` và `System.arraycopy` đều copy nông: với mảng object chỉ copy tham chiếu, hai mảng vẫn chia sẻ các phần tử. Mảng 2D là "mảng của mảng": mỗi hàng là một mảng riêng, có thể dài ngắn khác nhau (jagged), nên copy 2D phải copy từng hàng.

## Giải thích sâu

### Copy nông

```java
int[][] grid = {{1, 2}, {3, 4}};
int[][] shallow = grid.clone();
shallow[0][0] = 99;           // grid[0][0] cũng thành 99: cùng mảng hàng

int[][] deep = new int[grid.length][];
for (int i = 0; i < grid.length; i++) deep[i] = grid[i].clone();
// hoặc: Arrays.stream(grid).map(int[]::clone).toArray(int[][]::new);
```

Với mảng primitive 1 chiều, copy nông là đủ vì phần tử là giá trị. Với mảng object (ví dụ `Order[]`), copy nông nghĩa là hai mảng trỏ tới cùng các `Order`; muốn độc lập thì phải copy từng object hoặc dùng object bất biến.

### Vì sao duyệt theo hàng nhanh hơn

Mỗi hàng `int[]` nằm liên tục trong bộ nhớ. Duyệt `grid[i][j]` với `j` ở vòng trong tận dụng cache line (64 byte, chứa 16 `int`) và prefetch của CPU. Duyệt theo cột nhảy qua nhiều mảng hàng khác nhau, gây cache miss; với ma trận lớn có thể chậm hơn vài lần.

### Sắp xếp

`Arrays.sort` cho mảng primitive dùng Dual-Pivot Quicksort (nhanh, không cần ổn định vì giá trị giống nhau không phân biệt được); cho mảng object dùng TimSort, ổn định, cần thiết khi sắp xếp theo nhiều tiêu chí.

## Mẹo trả lời / Câu hỏi nối tiếp

- In mảng: `Arrays.toString` / `Arrays.deepToString`, vì `toString()` mặc định chỉ in `[I@1b6d3586`.
- `Arrays.asList(arr)` trả list kích thước cố định, ghi xuyên vào mảng gốc; `List.of` thì bất biến hoàn toàn.
- Ý Senior: trả mảng nội bộ ra ngoài từ getter làm lộ trạng thái; trả bản copy hoặc `List.copyOf`.
- **Hiểu lầm thường gặp:** "`clone()` một mảng 2D là deep copy". Nó chỉ copy mảng ngoài cùng.
