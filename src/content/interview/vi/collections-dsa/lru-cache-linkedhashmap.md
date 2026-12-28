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

LRU cache đầy thì bỏ phần tử lâu không dùng nhất. Cách nhanh nhất là `LinkedHashMap` bật `accessOrder` và override `removeEldestEntry`.

```mermaid
flowchart TD
  G["get / put key"] --> H["HashMap tra node<br/>O(1)"]
  H -->|"vừa được dùng"| F["Đưa node lên đầu list"]
  F --> C{"size > capacity?"}
  C -->|"Có"| E["Xoá node cuối<br/>entry LRU"]
  C -->|"Không"| K["Giữ nguyên"]
```

**3 ý phải nói:**

1. `get`, `put` đều O(1).
2. Tự viết: `HashMap` và danh sách liên kết hai chiều.
3. Đa luồng trên production thì dùng Caffeine.

## 1. Cài LRU cache bằng `LinkedHashMap`

Tạo `new Lru<>(3)`, put A, B, C rồi gọi `get(A)`. Xếp từ lâu nhất tới mới nhất thì giờ là B, C, A. Put thêm D là map có bốn entry, vượt sức chứa, nên B bị bỏ.

```java
class Lru<K, V> extends LinkedHashMap<K, V> {
    private final int cap;
    Lru(int cap) { super(16, 0.75f, true); this.cap = cap; }   // true = thứ tự truy cập
    protected boolean removeEldestEntry(Map.Entry<K, V> e) { return size() > cap; }
}
```

Thiếu tham số `true` thì map xếp theo thứ tự chèn, và A bị bỏ dù vừa được đọc. Còn `removeEldestEntry` mặc định trả `false`, không override thì map cứ lớn mãi.

## 2. Tự cài bằng `HashMap` và danh sách liên kết

Đề bài cấm `LinkedHashMap` thì cần một `HashMap<K, Node>` để tìm node theo key, cộng một danh sách liên kết để nhớ thứ tự dùng. Mỗi lần đọc hay ghi thì gỡ node ra, gắn lên đầu. Quá sức chứa thì xoá node cuối, và nhớ xoá luôn key của nó trong map.

List phải là hai chiều, vì muốn gỡ một node ở giữa trong O(1) thì phải biết ngay node đứng trước nó.

## 3. LRU cache khi có nhiều thread

Khi bật thứ tự truy cập, mỗi lần `get` là một lần dời node. Hai thread chỉ đọc thôi cũng có thể làm hỏng các liên kết. Trong một server thì dùng Caffeine, nó thread-safe và có hết hạn theo thời gian. Nhiều server cần chung một cache thì chuyển sang Redis.

## Câu hỏi nối tiếp

- **LRU khác LFU thế nào?** LRU bỏ cái lâu không dùng nhất, LFU bỏ cái có số lần dùng ít nhất.
- **`initialCapacity` có giới hạn kích thước không?** Không, đó chỉ là kích thước lúc đầu, map vẫn giãn tiếp.
- **Bẫy:** Bọc `Collections.synchronizedMap` thì hết hỏng dữ liệu, nhưng mọi lần đọc phải xếp hàng qua một khoá, tải cao là chậm thấy rõ.
