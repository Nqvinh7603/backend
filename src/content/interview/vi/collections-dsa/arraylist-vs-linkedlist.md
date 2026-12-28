---
title: "ArrayList và LinkedList khác nhau thế nào? Khi nào dùng cái nào?"
level: junior
access: pro
order: 130
subtopic: choose-collection
tags: [collections, list]
posts: [java-collections-ben-trong-jdk, cau-truc-du-lieu, java-collections-list-set-map]
related: [big-o-complexity, stack-queue-arraydeque, fail-fast-iterator-cme, array-vs-arraylist]
quiz:
  question: "Cần chèn phần tử vào giữa một list 1 triệu phần tử bằng `list.add(500_000, x)`. Nhận định nào đúng?"
  options:
    - "`LinkedList` chèn O(1) nên luôn nhanh hơn hẳn `ArrayList`"
    - "`ArrayList` chèn O(1) vì chỉ cần ghi đè vào đúng một ô của mảng"
    - "Cả hai O(n): `LinkedList` đi tới node, `ArrayList` dời phần tử"
    - "`LinkedList` chèn O(log n) nhờ đi từ đầu gần vị trí cần chèn hơn"
  answer: 2
  why: "Chèn O(1) của `LinkedList` chỉ đúng khi đã đứng sẵn ở node; tìm tới index vẫn O(n). `ArrayList` dời bằng `System.arraycopy`, thân thiện cache nên thực tế thường nhanh hơn."
  wrong:
    - "Chèn chỉ O(1) khi đã đứng sẵn ở node. `add(500_000, x)` phải đi qua nửa triệu node trước đã."
    - "Ghi đè một ô là `set`. `add` vào giữa phải dời nửa triệu phần tử phía sau sang phải."
    - "Đi từ đầu gần hơn chỉ giảm tối đa một nửa số bước, vẫn là O(n). List nối phải đi qua từng node."
---

## Trả lời ngắn

`ArrayList` là một mảng liền nhau nên `get(i)` tốn O(1). `LinkedList` là các node trỏ tới nhau, `get(i)` phải đi từng node, tốn O(n). Gần như luôn chọn `ArrayList`.

```mermaid
flowchart TD
  N["Cần một danh sách"] --> Q{"Thêm/xoá<br/>ở hai đầu?"}
  Q -->|"Có"| D["ArrayDeque"]
  Q -->|"Không"| A["ArrayList"]
  A --> W["Mảng liền nhau<br/>đọc nhanh"]
```

**3 ý phải nói:**

1. `ArrayList`: `get(i)` O(1), thêm cuối O(1).
2. `LinkedList` phải tìm tới node, O(n).
3. Hàng đợi hai đầu dùng `ArrayDeque`.

## 1. `get(i)`: `ArrayList` O(1), `LinkedList` O(n)

Gọi `get(500_000)` trên list một triệu phần tử. `ArrayList` lấy địa chỉ đầu mảng cộng với 500.000 × kích thước một ô rồi đọc thẳng. `LinkedList` lần theo gần nửa triệu node từ đầu gần hơn.

Vì thế vòng `for (int i = 0; …)` gọi `list.get(i)` trên `LinkedList` thành O(n²). Dùng for-each thì còn O(n).

## 2. Chèn vào giữa, cả hai đều O(n)

`LinkedList` nối một node mới chỉ mất O(1), nhưng `add(500_000, x)` phải đi tới đúng chỗ đã, và đoạn đi đó là O(n). `ArrayList` tới nơi ngay rồi dời nửa triệu phần tử phía sau sang phải một ô.

Cùng bậc O(n) nhưng `ArrayList` thường nhanh hơn. Nó dời cả khối nhớ liền nhau bằng `System.arraycopy`, CPU làm rất nhanh, còn node của `LinkedList` nằm rải rác trong heap.

## 3. Khi nào nên dùng `LinkedList`

Thêm vào cuối thì hai bên ngang nhau: `LinkedList` O(1), `ArrayList` O(1) tính trung bình cả những lần giãn mảng. Bộ nhớ thì `LinkedList` thua, mỗi phần tử tốn khoảng 24–32 byte cho node, còn `ArrayList` tốn 4–8 byte.

Thêm và lấy ở hai đầu thì `ArrayDeque` làm được và nhẹ hơn. `LinkedList` chỉ đáng dùng khi iterator đang đứng sẵn giữa list và cần chèn, xoá ngay tại đó.

## Câu hỏi nối tiếp

- **`ArrayList` giãn thế nào?** Đầy thì cấp mảng mới lớn khoảng 1,5 lần rồi copy; chia đều cho nhiều lần thêm thì mỗi lần O(1).
- **`list.remove(1)` trên `List<Integer>` xoá gì?** Phần tử ở index 1; xoá giá trị 1 thì gọi `remove(Integer.valueOf(1))`.
- **Bẫy:** Chọn `LinkedList` vì nghe nói chèn O(1) thì code thường chậm đi. Con số đó chưa tính đoạn đi tìm vị trí.
