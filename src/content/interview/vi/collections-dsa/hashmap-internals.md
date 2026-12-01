---
title: "HashMap trong Java 8+ hoạt động bên trong như thế nào?"
level: mid
access: free
order: 310
subtopic: hashmap-inside
tags: [collections, hashmap, internals]
posts: [java-collections-ben-trong-jdk]
related: [equals-hashcode-contract, concurrenthashmap-internals, mutable-key-hashmap-treeset]
quiz:
  question: "`new HashMap<>()` có capacity mặc định 16, load factor 0,75. Table được resize khi nào?"
  options:
    - "Khi có va chạm đầu tiên giữa hai key"
    - "Khi đủ 16 entry, tức table đã đầy"
    - "Khi số entry vượt 12, tức lúc thêm entry thứ 13"
    - "Không bao giờ; va chạm chỉ nối thêm vào list"
  answer: 2
  why: "Ngưỡng là 0,75 × 16 = 12; thêm entry thứ 13 thì table gấp đôi lên 32. Table không chờ đầy hẳn mới giãn, để giữ các bucket ngắn."
---

## Trả lời ngắn

`HashMap` là **mảng bucket**: băm key ra index, trùng index thì nối thành list, list dài thì thành cây. `get`/`put` trung bình **O(1)**.

```mermaid
flowchart TD
  K["put('cat', 1)"] -->|"hash & (n - 1)"| B["bucket 5"]
  B --> L["list: cat → dog"]
  L -->|"≥ 8 node, table ≥ 64"| T["cây đỏ-đen"]
  K -->|"size > 0,75 × capacity"| R["gấp đôi table"]
```

**3 ý phải nói:**

1. **Index = `hash & (n - 1)`**, n luôn là lũy thừa của 2 (mặc định 16).
2. **Va chạm** nối thành list; bucket **≥ 8 node và table ≥ 64** thì thành **cây đỏ-đen**.
3. Vượt **0,75 × capacity** thì table **gấp đôi** (resize tốn O(n)).

## 1. `put` đi qua những bước nào?

1. **Trộn hash**: `hash = h ^ (h >>> 16)`, đưa 16 bit cao xuống thấp vì index chỉ dùng vài bit thấp.
2. **Tính index**: `hash & (n - 1)`, tương đương `hash % n` nhưng nhanh hơn, chỉ đúng khi n là lũy thừa 2.
3. **Đặt vào bucket**: rỗng thì đặt node; có rồi thì duyệt, so `hash` trước rồi `==`/`equals`; trùng key thì ghi đè value.
4. **Treeify**: bucket ≥ 8 node thì thành cây (table < 64 thì resize thay vì treeify); giảm còn ≤ 6 thì về lại list.
5. **Resize**: `++size > threshold` thì gấp đôi table.

## 2. Resize diễn ra thế nào?

- Table **gấp đôi**.
- Vì n là lũy thừa 2, mỗi node **ở nguyên index** hoặc **dời sang `index + oldCap`**, quyết định bởi đúng một bit; không cần tính lại hash.
- Resize là **O(n)**: biết trước số phần tử thì khởi tạo `HashMap.newHashMap(expected)` (Java 19+) hoặc `new HashMap<>((int) (expected / 0.75f) + 1)`.

## 3. Mọi key cùng `hashCode` thì sao?

Tất cả vào **một bucket**.

| Phiên bản | Bucket thành | Mỗi thao tác |
|---|---|---|
| Trước Java 8 | linked list | O(n), từng bị dùng tấn công DoS ("hash flooding") qua tham số HTTP |
| Java 8+ | cây đỏ-đen | O(log n) khi hash khác nhau hoặc key `Comparable` (cây dùng `compareTo`); hash trùng hệt và key không `Comparable` thì tìm kiếm vẫn có thể O(n) |

## 4. Còn đặc điểm nào cần nhớ?

- **Key `null`**: cho phép một cái (luôn ở bucket 0), value `null` thì nhiều.
- **Không thread-safe**: nhiều thread cùng ghi làm mất dữ liệu; Java 7 còn có thể tạo vòng lặp vô hạn khi resize.
- **Không đảm bảo thứ tự duyệt**.

## Câu hỏi nối tiếp

- **Vì sao load factor 0,75?** Cân bằng bộ nhớ và độ dài chuỗi va chạm; với hàm băm tốt, xác suất một bucket có 8 node khoảng 6 × 10⁻⁸ (theo phân phối Poisson, ghi trong mã nguồn JDK).
- **Dùng object của mình làm key cần gì?** Override cả `equals` và `hashCode` trên cùng các field, và các field đó không được đổi sau khi `put`.
- **Vì sao treeify ở 8, untreeify ở 6?** Khoảng trễ tránh chuyển đổi qua lại liên tục.
- **Bẫy:** "`HashMap` luôn O(1)." Đó là trung bình với hàm băm tốt; `hashCode` tệ đẩy về O(log n), hoặc O(n) nếu key không `Comparable`, cộng thêm chi phí resize.
