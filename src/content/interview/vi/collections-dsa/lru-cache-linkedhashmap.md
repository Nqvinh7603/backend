---
title: "Thiết kế LRU cache bằng Java Collections như thế nào?"
level: mid
access: pro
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
---

## Trả lời ngắn

Nhanh nhất: **`LinkedHashMap` với `accessOrder = true`** và override **`removeEldestEntry`** trả `size() > capacity`. Tự cài thì ghép **`HashMap<K, Node>`** với **danh sách liên kết hai chiều**; production đa luồng dùng **Caffeine**.

```mermaid
flowchart TD
  G["get / put key"] --> H["HashMap tra node<br/>O(1)"]
  H -->|"vừa được dùng"| F["Đưa node lên đầu list"]
  F --> C{"size > capacity?"}
  C -->|"Có"| E["Xoá node cuối<br/>entry LRU"]
  C -->|"Không"| K["Giữ nguyên"]
```

**3 ý phải nói:**

1. **`LinkedHashMap(accessOrder = true)`** + **`removeEldestEntry`** = LRU trong vài dòng, `get`/`put` **O(1)**.
2. Tự viết: **`HashMap`** (tra cứu O(1)) + **danh sách liên kết hai chiều** (di chuyển/xoá O(1)).
3. Access order **sửa cấu trúc cả khi đọc** nên không an toàn đa luồng; production dùng **Caffeine**, nhiều instance dùng **Redis**.

## 1. Cài bằng `LinkedHashMap` thế nào?

```java
class LruCache<K, V> extends LinkedHashMap<K, V> {
    private final int capacity;
    LruCache(int capacity) {
        super(16, 0.75f, true);            // accessOrder = true
        this.capacity = capacity;
    }
    @Override
    protected boolean removeEldestEntry(Map.Entry<K, V> eldest) {
        return size() > capacity;
    }
}
```

- **`accessOrder = true`**: mỗi `get`/`put` đẩy entry về cuối danh sách; đầu danh sách là entry cũ nhất.
- **`removeEldestEntry`**: sau mỗi `put`, map hỏi hàm này để quyết định xoá đầu.

## 2. Tự cài đặt thì gồm gì?

- **`map: HashMap<K, Node>`**; list có sentinel `head`/`tail` để khỏi kiểm tra null.
- **`get`**: tra map → tháo node → gắn về đầu.
- **`put`**: có rồi thì cập nhật và di chuyển; chưa có thì thêm đầu, vượt capacity thì xoá node ở `tail.prev` và xoá khỏi map.

## 3. Vì sao không dùng thẳng cho đa luồng?

- `LinkedHashMap` access-order **sửa cấu trúc cả khi `get`**, nên đọc đồng thời cũng hỏng.
- Bọc `Collections.synchronizedMap` được, nhưng một lock cho mọi thao tác thành điểm nghẽn.

## 4. Production nên dùng gì?

| Lựa chọn | Khi nào |
|---|---|
| **Caffeine** | cache trong process: Window TinyLFU (hit rate tốt hơn LRU thuần khi có hot key và scan), ghi nhận truy cập vào ring buffer rồi áp dụng bất đồng bộ nên gần như không tranh chấp, có TTL, giới hạn theo trọng số, refresh, metrics |
| **Redis** (`maxmemory-policy allkeys-lru`) | nhiều instance cần chung một cache, chấp nhận thêm network hop |

## Câu hỏi nối tiếp

- **LRU khác LFU?** LRU dễ bị "scan" (một lần đọc hàng loạt đẩy hết dữ liệu nóng); LFU giữ thứ dùng nhiều nhưng chậm thích nghi.
- **Giới hạn theo gì ngoài số entry?** Theo **bộ nhớ** (trọng số mỗi entry), và luôn đo hit rate.
- **Bẫy:** "Chỉ `put` mới đổi thứ tự." Với access order, `get` cũng di chuyển entry; vì vậy không an toàn cho đọc đồng thời.
