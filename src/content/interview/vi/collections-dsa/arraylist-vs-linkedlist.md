---
title: "ArrayList và LinkedList khác nhau thế nào? Khi nào dùng cái nào?"
level: junior
access: free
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
---

## Trả lời ngắn

**`ArrayList`** là **mảng liên tục** (`get(i)` O(1)), **`LinkedList`** là **node nối hai chiều** (`get(i)` O(n)). Thực tế **gần như luôn chọn `ArrayList`**; cần hàng đợi hai đầu thì **`ArrayDeque`**.

```mermaid
flowchart TD
  N["Cần một danh sách"] --> Q{"Thêm/xoá<br/>ở hai đầu?"}
  Q -->|"Có"| D["ArrayDeque"]
  Q -->|"Không"| A["ArrayList"]
  A --> W["Mảng liền nhau<br/>cache locality tốt"]
```

**3 ý phải nói:**

1. **`ArrayList`**: `get(i)` **O(1)**, thêm cuối **O(1) khấu hao**, thân thiện **cache**.
2. Chèn **O(1)** của **`LinkedList`** chỉ đúng khi đã đứng ở node; tìm tới vị trí vẫn **O(n)**, mỗi node lại tốn ~24–32 byte.
3. Mặc định **`ArrayList`**; cần thêm/xoá ở hai đầu thì dùng **`ArrayDeque`**.

## 1. Vì sao `get(i)` khác nhau?

- **Mảng**: phần tử nằm liền nhau, địa chỉ = base + i × kích thước phần tử. Một phép tính, O(1).
- **Linked list**: không có địa chỉ tính sẵn, phải đi từ đầu (hoặc cuối) qua từng `next`, O(n).

## 2. `ArrayList` tăng kích thước thế nào?

Mảng đầy thì cấp mảng mới **lớn gấp ~1,5 lần** (`old + (old >> 1)`) rồi copy bằng `System.arraycopy`.

- Dung lượng tăng theo cấp số nhân, nên tổng chi phí copy cho n lần add là O(n): **mỗi add O(1) khấu hao**.
- `new ArrayList<>()` **chưa cấp mảng**; lần `add` đầu tiên mới cấp 10 ô.
- Biết trước kích thước thì truyền `initialCapacity` để tránh copy.

## 3. So sánh hai bên?

| Tiêu chí | `ArrayList` | `LinkedList` |
|---|---|---|
| `get(i)` | O(1) | O(n) |
| Thêm cuối | O(1) khấu hao | O(1) |
| Chèn/xoá giữa | O(n) dịch mảng | O(n) tìm + O(1) nối |
| Bộ nhớ/phần tử | ~4–8 byte tham chiếu | ~24–32 byte node |
| Cache locality | tốt | kém |

## 4. Khi nào `LinkedList` thắng?

- Chèn/xoá liên tục qua **`ListIterator` đang đứng đúng vị trí**.
- Xoá đầu nhiều lần, nhưng việc này **`ArrayDeque` làm tốt hơn**.

Với n vài nghìn, chèn giữa `ArrayList` vẫn hay thắng: `arraycopy` trên vùng nhớ liền nhau nhanh hơn duyệt node rải rác.

## Câu hỏi nối tiếp

- **Thao tác ở hai đầu thì sao?** Từ Java 21 (`SequencedCollection`) cả hai có `addFirst`/`getLast`/`removeLast`. Với `ArrayList`, thao tác ở cuối O(1) nhưng ở đầu O(n) vì phải dịch mảng; `LinkedList` O(1) cả hai đầu vì nó cài `Deque`.
- **Singly và doubly linked list khác gì?** Doubly có thêm `prev`, xoá node O(1) khi đã có tham chiếu, đổi lại tốn bộ nhớ hơn.
- **Mảng thường `int[]` khác `ArrayList` ở đâu?** Kích thước cố định, giữ được kiểu nguyên thuỷ, không boxing.
- **`list.remove(1)` trên `List<Integer>` xoá gì?** Phần tử ở index 1; muốn xoá giá trị 1 phải gọi `list.remove(Integer.valueOf(1))`.
- **Bẫy:** "`LinkedList` chèn O(1) nên chèn giữa nhanh hơn." Phải tìm tới vị trí trước, mất O(n).
