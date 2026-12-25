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
  wrong:
    - "Một va chạm chỉ thêm entry vào cùng bucket, table vẫn 16 ô."
    - "Table giãn sớm hơn, ngay khi vượt 12. Và 16 entry cũng chưa chắc kín 16 ô, vì nhiều key có thể rơi chung một ô."
    - "Nối vào list chỉ để xử lý va chạm. Số entry vượt ngưỡng thì table vẫn gấp đôi."
---

## Trả lời ngắn

`HashMap` là **mảng bucket**: băm key ra index, trùng index thì nối thành list, list dài thì thành cây. `get`/`put` trung bình **O(1)**.

```mermaid
flowchart TD
  K["put('cat', 1)"] -->|"hash & (n - 1)"| B["bucket 5"]
  B --> L["list: cat → dog"]
  L -->|"quá 8 node, table ≥ 64"| T["cây đỏ-đen"]
  K -->|"size > 0,75 × capacity"| R["gấp đôi table"]
```

**3 ý phải nói:**

1. Index = `hash & (n - 1)`, n là lũy thừa của 2.
2. Bucket dài quá 8 node thì thành cây.
3. Vượt 0,75 × capacity thì table gấp đôi.

## 1. `put` đi qua những bước nào?

Giống tủ thư nhiều ngăn: tên người nhận được đổi thành số ngăn; hai thư cùng ngăn thì xếp chồng trong ngăn đó.

- Gọi `hashCode()`, trộn bit cao xuống bit thấp.
- Lấy index = `hash & (n - 1)` để chọn bucket.
- Bucket rỗng: đặt node vào. Có node: duyệt, key `equals` thì thay value, không thì nối thêm.

## 2. Resize diễn ra khi nào?

Ngưỡng = capacity × 0,75. Mặc định 16 × 0,75 = 12: thêm entry thứ 13 thì table gấp đôi lên 32 và chia lại các node, tốn O(n).

```java
new HashMap<>(16);                // resize khi có entry thứ 13
HashMap.newHashMap(2_000);        // Java 19+: đủ chỗ cho 2.000 entry, không resize
```

## 3. Mọi key cùng `hashCode` thì sao?

Tất cả rơi vào một bucket. Từ Java 8, bucket quá 8 node (khi table ≥ 64; nhỏ hơn thì resize) đổi thành cây đỏ-đen, nên tệ nhất là O(log n) thay vì O(n).

## Câu hỏi nối tiếp

- **Hai key khác `hashCode` có va chạm không?** Có, khi cùng index. Table 16 ô: key `1` và `17` (`Integer`) đều vào bucket 1.
- **Vì sao capacity là lũy thừa của 2?** Để `hash & (n - 1)` thay cho phép chia lấy dư, nhanh hơn.
- **`HashMap` có cho key `null` không?** Có, một key `null` nằm ở bucket 0.
- **Bẫy:** "Table đầy hẳn mới resize." Nó resize khi vượt 75%, để bucket luôn ngắn.
