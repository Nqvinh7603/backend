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

Mảng có số ô cố định lúc tạo và chứa thẳng được `int`. `ArrayList` tự giãn khi thêm, nhưng chỉ chứa object nên mỗi số phải bọc thành `Integer` (boxing).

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

## 1. Mảng có size cố định, `ArrayList` tự giãn

`new int[3]` có các ô 0, 1, 2. Ghi vào ô 3 là nhận exception ngay, muốn rộng hơn thì phải tạo mảng khác rồi chép sang:

```java
int[] arr = new int[3];
arr[3] = 1;                    // ArrayIndexOutOfBoundsException
arr = Arrays.copyOf(arr, 6);   // muốn to hơn: tạo mảng mới rồi copy
List<Integer> list = new ArrayList<>();
list.add(1);                   // tự giãn, không cần biết trước
```

`ArrayList` cũng giữ một mảng bên trong và làm đúng việc chép đó hộ bạn, mỗi lần đầy thì mảng mới to hơn khoảng 1,5 lần.

## 2. Bộ nhớ của `int[]` và `ArrayList<Integer>`

Mỗi `int` chiếm 4 byte, nên `int[]` một triệu số tốn khoảng 4 MB và các số nằm liền nhau.

Generics không nhận primitive type, viết `ArrayList<int>` là không compile. Phải dùng `ArrayList<Integer>`, và mỗi số thành một object riêng thường 16 byte, cộng 4 byte tham chiếu trỏ tới nó. Tổng khoảng 20 MB, gấp năm lần. Lúc cộng dồn CPU còn phải lần theo từng tham chiếu để lấy số ra.

## 3. Khi nào dùng `ArrayList`, khi nào dùng mảng

Danh sách đơn hàng, user, dòng trong file đều không biết trước bao nhiêu phần tử, và `ArrayList` có sẵn `add`, `remove`, `contains`. Mảng thì chỉ có `arr.length`, việc khác phải nhờ class `Arrays`.

Đổi sang mảng khi giữ rất nhiều số nguyên thuỷ, khi số ô thật sự cố định, hoặc khi API làm việc với mảng, như `String.split` trả về `String[]`.

## Câu hỏi nối tiếp

- **Đổi mảng thành list?** `Arrays.asList(arr)` cho mảng object; `int[]` thì `Arrays.stream(arr).boxed().toList()`.
- **`list` chứa `null` rồi unbox thì sao?** Ném `NullPointerException`.
- **Bẫy:** Gọi `Arrays.asList` trên `int[]` ba số thì `size()` ra 1. Cả mảng bị coi là một phần tử, kiểu trả về là `List<int[]>`.
