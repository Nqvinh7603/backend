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
    - "Đi từ đầu gần hơn chỉ giảm tối đa một nửa số bước, vẫn là O(n). List nối không nhảy cóc được."
---

## Trả lời ngắn

**`ArrayList`** là **mảng liền nhau**, `get(i)` **O(1)**. **`LinkedList`** là **node nối nhau**, `get(i)` **O(n)**. Thực tế **gần như luôn chọn `ArrayList`**.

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

## 1. Vì sao `get(i)` khác nhau?

`ArrayList` giống dãy nhà đánh số liền: biết số nhà là đi thẳng tới. `LinkedList` giống chuỗi mật thư: muốn tới tờ thứ 100 phải đọc lần lượt 99 tờ trước.

- **Mảng**: địa chỉ = đầu mảng + i × kích thước, một phép tính.
- **Linked list**: đi từng `next` từ đầu (hoặc cuối).

## 2. So sánh nhanh?

| Tiêu chí | `ArrayList` | `LinkedList` |
|---|---|---|
| `get(i)` | O(1) | O(n) |
| Thêm cuối | O(1) khấu hao | O(1) |
| Chèn giữa | O(n) dời phần tử | O(n) tìm + O(1) nối |
| Bộ nhớ mỗi phần tử | ~4–8 byte | ~24–32 byte |

## 3. Chèn vào giữa thì cái nào nhanh hơn?

Cả hai đều O(n). `ArrayList` dời phần tử bằng `System.arraycopy` trên vùng nhớ liền nhau, CPU đọc rất nhanh; `LinkedList` phải nhảy qua từng node rải rác. Vì vậy thực tế `ArrayList` thường thắng.

## Câu hỏi nối tiếp

- **`ArrayList` giãn thế nào?** Đầy thì cấp mảng mới lớn ~1,5 lần rồi copy; tính trên nhiều lần thêm thì mỗi lần O(1).
- **`list.remove(1)` trên `List<Integer>` xoá gì?** Phần tử ở index 1; xoá giá trị 1 thì gọi `remove(Integer.valueOf(1))`.
- **Bẫy:** "`LinkedList` chèn O(1) nên chèn giữa nhanh hơn." Phải tìm tới vị trí trước, mất O(n).
