---
title: "Thiết kế LRU cache bằng Java Collections như thế nào?"
level: mid
access: pro_only
order: 610
subtopic: design-problems
tags: [cache, lru, linkedhashmap]
posts: [java-collections-ben-trong-jdk]
related: [hash-linked-tree-set-map-choice, hashmap-internals, concurrenthashmap-internals]
quiz:
  question: "Làm LRU cache sức chứa cố định bằng `LinkedHashMap`. Cần cấu hình gì?"
  options:
    - "Không cần gì: `LinkedHashMap` mặc định đã tự bỏ phần tử cũ nhất"
    - "Đặt `initialCapacity` bằng sức chứa để map không lớn quá mức đó"
    - "`accessOrder = true`, `removeEldestEntry` trả `size() > capacity`"
    - "Bọc bằng `Collections.synchronizedMap` để nó tự giới hạn kích thước"
  answer: 2
  why: "`accessOrder = true` đưa phần tử vừa đọc về cuối, còn `removeEldestEntry` bỏ phần tử ít dùng nhất khi vượt sức chứa. `initialCapacity` chỉ là kích thước ban đầu, map vẫn giãn tiếp."
  wrong:
    - "Mặc định `removeEldestEntry` trả `false` nên map không bỏ gì, và thứ tự mặc định là thứ tự chèn chứ không phải thứ tự dùng."
    - "`initialCapacity` chỉ là kích thước table ban đầu; map vẫn resize và nhận thêm entry không giới hạn."
    - "`synchronizedMap` chỉ thêm khoá cho thread-safety, không giới hạn số entry."
---

## Trả lời ngắn

**LRU cache** bỏ phần tử **lâu không dùng nhất** khi đầy. Nhanh nhất: **`LinkedHashMap` với `accessOrder = true`** và override **`removeEldestEntry`**.

```mermaid
flowchart TD
  G["get / put key"] --> H["HashMap tra node<br/>O(1)"]
  H -->|"vừa được dùng"| F["Đưa node lên đầu list"]
  F --> C{"size > capacity?"}
  C -->|"Có"| E["Xoá node cuối<br/>entry LRU"]
  C -->|"Không"| K["Giữ nguyên"]
```

**3 ý phải nói:**

1. `get`/`put` đều O(1).
2. Tự viết: `HashMap` + danh sách liên kết hai chiều.
3. Đa luồng, production dùng Caffeine.

## 1. Cài bằng `LinkedHashMap` thế nào?

Giống chồng áo trong tủ: áo vừa mặc đặt lên trên cùng, tủ đầy thì bỏ cái dưới đáy, cái lâu không mặc nhất.

```java
class Lru<K, V> extends LinkedHashMap<K, V> {
    private final int cap;
    Lru(int cap) { super(16, 0.75f, true); this.cap = cap; }   // true = thứ tự truy cập
    protected boolean removeEldestEntry(Map.Entry<K, V> e) { return size() > cap; }
}
```

## 2. Tự cài đặt thì gồm gì?

- **`HashMap<K, Node>`**: tìm node theo key O(1).
- **Danh sách liên kết hai chiều**: đưa node vừa dùng lên đầu, xoá node cuối, đều O(1).
- Đầy thì xoá node cuối và key của nó trong map.

## 3. Vì sao không dùng thẳng cho đa luồng?

Với access order, **cả `get` cũng sửa cấu trúc** (dời node), nên nhiều thread đọc cùng lúc là hỏng. Production dùng Caffeine (thread-safe, có hết hạn theo thời gian); nhiều server dùng chung thì dùng Redis.

## Câu hỏi nối tiếp

- **LRU khác LFU thế nào?** LRU bỏ cái lâu không dùng; LFU bỏ cái ít được dùng nhất.
- **`initialCapacity` có giới hạn kích thước không?** Không, nó chỉ là kích thước ban đầu, map vẫn giãn.
- **Bẫy:** "Bọc bằng `synchronizedMap` là xong." Đúng nhưng mọi thao tác dùng chung một khoá, rất chậm khi tải cao.
