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

`HashMap` giữ một mảng các ô (bucket). Băm key ra số ô, trùng ô thì nối thành list, list dài thì thành cây. `get`, `put` trung bình O(1).

```mermaid
flowchart TD
  K["put('cat', 1)"] -->|"hash & (n - 1)"| B["bucket 7"]
  B --> L["list: cat → fish"]
  L -->|"quá 8 node, table ≥ 64"| T["cây đỏ-đen"]
  K -->|"size > 0,75 × capacity"| R["gấp đôi table"]
```

**3 ý phải nói:**

1. Index = `hash & (n - 1)`, n là lũy thừa của 2.
2. Bucket dài quá 8 node thì thành cây.
3. Vượt 0,75 × capacity thì table gấp đôi.

## 1. Đường đi của `put("cat", 1)` trong `HashMap`

`HashMap` gọi `hashCode()` của `"cat"`, trộn 16 bit cao xuống bit thấp rồi lấy `hash & 15`, vì table đang có 16 ô. Ra 7 thì vào ô số 7. Ô trống thì đặt node vào là xong.

Tới lượt `"fish"`, tính ra cũng 7. Lúc này `HashMap` đi dọc list trong ô, gặp key nào `equals` thì thay value, hết list mà chưa gặp thì nối thêm vào cuối.

## 2. Entry thứ 13 làm table của `HashMap` gấp đôi

Table 16 ô không đợi đầy. Ngưỡng của nó là 16 × 0,75 = 12, nên thêm entry thứ 13 là lên 32 ô và chia lại toàn bộ node, tốn O(n). Biết trước số lượng thì khai luôn từ đầu:

```java
new HashMap<>(16);                // resize khi có entry thứ 13
HashMap.newHashMap(2_000);        // Java 19+: đủ chỗ cho 2.000 entry, không resize
```

## 3. Khi mọi key cùng một `hashCode`

Tất cả dồn vào một ô và `get` phải dò từng node. Từ Java 8, ô nào quá 8 node thì đổi thành cây đỏ-đen, nên chậm nhất là O(log n) chứ không còn O(n). Table dưới 64 ô thì chưa đổi thành cây vội, nó gấp đôi table trước.

## Câu hỏi nối tiếp

- **Hai key khác `hashCode` có va chạm không?** Có, khi cùng index. Table 16 ô: key `1` và `17` (`Integer`) đều vào bucket 1.
- **Vì sao capacity là lũy thừa của 2?** Để `hash & (n - 1)` thay cho phép chia lấy dư, nhanh hơn.
- **`HashMap` có cho key `null` không?** Có, một key `null` nằm ở bucket 0.
- **Bẫy:** Nói "table đầy mới resize" là hụt điểm. Vượt 75% đã resize rồi, để ô nào cũng ngắn.
