---
title: "Array và ArrayList khác nhau thế nào? Khi nào dùng mảng thường?"
level: junior
access: free
order: 120
subtopic: choose-collection
tags: [collections, arrays, list]
posts: [mang-va-chuoi-java, java-collections-list-set-map]
related: [arraylist-vs-linkedlist, java-collections-framework-overview, java-arrays-length-compare-copy, java-wrapper-autoboxing-integer-cache]
quiz:
  question: "Cần giữ 10 triệu số `int` đo được trong bộ nhớ. So `int[]` với `ArrayList<Integer>`, điều gì đúng?"
  options:
    - "Như nhau: JVM tự lưu `ArrayList<Integer>` thành mảng `int`"
    - "`ArrayList<Integer>` tốn bộ nhớ hơn nhiều vì mỗi số bị boxing"
    - "`int[]` chậm hơn vì mảng không truy cập ngẫu nhiên O(1) được"
    - "Nên dùng `ArrayList<int>`, vừa tự giãn vừa gọn như mảng"
  answer: 1
  why: "`ArrayList` chỉ chứa object nên mỗi `int` thành một `Integer` riêng trên heap, cộng thêm một tham chiếu. Generic Java không nhận primitive type, nên `ArrayList<int>` không biên dịch."
  wrong:
    - "JVM không làm vậy: `ArrayList<Integer>` giữ mảng tham chiếu, mỗi phần tử trỏ tới một object `Integer` riêng."
    - "Mảng truy cập theo index là O(1), và `int[]` còn nhanh hơn vì dữ liệu nằm liền nhau, không phải unboxing."
    - "Generic Java không nhận primitive type, nên `ArrayList<int>` không compile."
---

## Trả lời ngắn

**Mảng** có **size cố định**, chứa được `int`. **`ArrayList`** **tự giãn** nhưng **chỉ chứa object**, nên số bị **boxing** (bọc thành `Integer`).

```mermaid
flowchart TD
  Q["Cần lưu một dãy"] --> P{"Nhiều số<br/>nguyên thuỷ?"}
  P -->|"Có"| A["int[] / long[]"]
  P -->|"Không"| F{"Size cố định<br/>hoặc API đòi mảng?"}
  F -->|"Có"| B["Mảng thường"]
  F -->|"Không"| L["ArrayList"]
```

**3 ý phải nói:**

1. Mảng: size cố định, gọn bộ nhớ.
2. `ArrayList`: tự giãn, số bị boxing.
3. Mặc định `ArrayList`; nhiều số thì dùng mảng.

## 1. Khác nhau ở đâu?

Mảng giống hộp trứng đúng 10 ô: đầy là phải mua hộp mới. `ArrayList` giống túi tự nới rộng khi bỏ thêm đồ.

| Tiêu chí | Mảng | `ArrayList` |
|---|---|---|
| Kích thước | cố định khi tạo | tự giãn ~1,5 lần |
| Primitive type | có (`int[]`) | không, phải là `Integer` |
| Độ dài | `arr.length` | `list.size()` |
| Method | dùng class `Arrays` | `add`, `remove`, `contains` |

## 2. Boxing tốn kém thế nào?

- `int[]` 1 triệu số: khoảng **4 MB**, các số nằm liền nhau.
- `ArrayList<Integer>` 1 triệu số: mỗi số là một object `Integer` riêng trên heap, thường **gấp 4–5 lần** bộ nhớ.
- `ArrayList<int>` không biên dịch được: generics không nhận primitive type.

## 3. Kích thước cố định nghĩa là sao?

```java
int[] arr = new int[3];
arr[3] = 1;                    // ArrayIndexOutOfBoundsException
arr = Arrays.copyOf(arr, 6);   // muốn to hơn: tạo mảng mới rồi copy
List<Integer> list = new ArrayList<>();
list.add(1);                   // tự giãn, không cần biết trước
```

## Câu hỏi nối tiếp

- **Đổi mảng thành list?** `Arrays.asList(arr)` cho mảng object; `int[]` thì `Arrays.stream(arr).boxed().toList()`.
- **`list` chứa `null` rồi unbox thì sao?** Ném `NullPointerException`.
- **Bẫy:** "`Arrays.asList(intArray)` cho list các số." Nó cho `List<int[]>` chỉ một phần tử.
