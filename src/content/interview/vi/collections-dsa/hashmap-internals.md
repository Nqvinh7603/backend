---
title: "HashMap trong Java 8+ hoạt động bên trong như thế nào?"
level: mid
access: free
order: 310
subtopic: hashmap-inside
tags: [collections, hashmap, internals]
posts: [java-collections-ben-trong-jdk]
related: [equals-hashcode-contract, concurrenthashmap-internals, mutable-key-hashmap-treeset]
---

## Trả lời ngắn

`HashMap` là **mảng bucket** kích thước **lũy thừa của 2** (mặc định 16). Hash của key được trộn rồi lấy **`hash & (n - 1)`** làm index; key trùng bucket nối thành linked list, list **từ 8 node** (và table ≥ 64) thì chuyển thành **cây đỏ-đen**. Số phần tử vượt **`capacity × 0.75`** thì table **gấp đôi**. `get`/`put` trung bình **O(1)**, worst case **O(log n)** nhờ treeify nếu key `Comparable`; `hashCode` trùng hệt mà key không `Comparable` thì vẫn có thể về **O(n)**.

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

## Tóm tắt

- Mảng bucket lũy thừa 2, index = `hash & (n - 1)`.
- Va chạm: list, từ 8 node thành cây.
- Vượt 0,75 × capacity thì gấp đôi; node ở nguyên hoặc dời `oldCap`.
- O(1) trung bình; worst case O(log n) nếu key `Comparable`, không thì có thể O(n).

## Câu hỏi nối tiếp

- **Vì sao load factor 0,75?** Cân bằng bộ nhớ và độ dài chuỗi va chạm; với hàm băm tốt, xác suất một bucket có 8 node khoảng 6 × 10⁻⁸ (theo phân phối Poisson, ghi trong mã nguồn JDK).
- **Dùng object của mình làm key cần gì?** Override cả `equals` và `hashCode` trên cùng các field, và các field đó không được đổi sau khi `put`.
- **Vì sao treeify ở 8, untreeify ở 6?** Khoảng trễ tránh chuyển đổi qua lại liên tục.
- **Bẫy:** "`HashMap` luôn O(1)." Đó là trung bình với hàm băm tốt; `hashCode` tệ đẩy về O(log n), hoặc O(n) nếu key không `Comparable`, cộng thêm chi phí resize.
