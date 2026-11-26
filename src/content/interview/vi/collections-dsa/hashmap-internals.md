---
title: "HashMap trong Java 8+ hoạt động bên trong như thế nào?"
level: mid
access: free
order: 130
tags: [collections, hashmap, internals]
posts: [java-collections-ben-trong-jdk]
related: [equals-hashcode-contract, concurrenthashmap-internals, mutable-key-hashmap-treeset]
---

## Trả lời ngắn

`HashMap` là mảng bucket có kích thước lũy thừa của 2 (mặc định 16). Hash của key được trộn rồi lấy `hash & (n - 1)` làm index; các key trùng bucket nối thành linked list, list dài từ 8 node (và table ≥ 64) thì chuyển thành cây đỏ-đen. Khi số phần tử vượt `capacity × 0.75`, table gấp đôi và phân bố lại. `get`/`put` trung bình O(1), worst case O(log n) nhờ treeify.

## Giải thích sâu

### Đường đi của put

1. `hash = h ^ (h >>> 16)`: trộn 16 bit cao xuống thấp, vì index chỉ dùng vài bit thấp.
2. `index = hash & (n - 1)`: tương đương `hash % n` nhưng nhanh hơn, chỉ đúng khi n là lũy thừa 2.
3. Bucket rỗng: đặt node. Có rồi: duyệt, so `hash` trước rồi `==` / `equals`; trùng key thì ghi đè value.
4. Bucket có ≥ 8 node: treeify (nếu table < 64 thì resize thay vì treeify). Giảm còn ≤ 6 thì về lại list.
5. `++size > threshold`: resize.

### Resize

Table gấp đôi. Vì n là lũy thừa 2, mỗi node hoặc ở nguyên index, hoặc dời sang `index + oldCap`, quyết định bởi đúng một bit — không cần tính lại hash. Resize là O(n), nên biết trước số phần tử thì khởi tạo `new HashMap<>(expected / 0.75 + 1)` hoặc `HashMap.newHashMap(expected)` (Java 19+).

### Khi mọi key cùng hashCode

Tất cả vào một bucket. Trước Java 8 thành list, O(n) mỗi thao tác — từng là vector tấn công DoS ("hash flooding") qua tham số HTTP. Từ Java 8 bucket thành cây, O(log n), và nếu key là `Comparable` thì cây dùng `compareTo` để sắp xếp hiệu quả hơn.

### Đặc điểm khác

- Cho phép một key `null` (luôn ở bucket 0) và nhiều value `null`.
- Không thread-safe; không đảm bảo thứ tự duyệt.

## Mẹo trả lời / Câu hỏi nối tiếp

- Hỏi tiếp: vì sao load factor 0.75? Cân bằng giữa bộ nhớ và độ dài chuỗi va chạm; với hàm băm tốt, xác suất một bucket có 8 node là ~10⁻⁸.
- Hỏi tiếp: vì sao ngưỡng treeify là 8 và untreeify là 6? Khoảng trễ tránh chuyển đổi qua lại liên tục.
- Senior: nhắc nhiều thread cùng ghi `HashMap` gây mất dữ liệu, và Java 7 còn có thể tạo vòng lặp vô hạn khi resize.
- **Hiểu lầm thường gặp:** `HashMap` luôn O(1). Đó là trung bình với hàm băm tốt; `hashCode` tệ đẩy về O(log n), cộng thêm chi phí resize.
