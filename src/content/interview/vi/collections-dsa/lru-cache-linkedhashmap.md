---
title: "Thiết kế LRU cache bằng Java Collections như thế nào?"
level: senior
access: pro
order: 610
subtopic: design-problems
tags: [cache, lru, linkedhashmap]
posts: [java-collections-ben-trong-jdk]
related: [hash-linked-tree-set-map-choice, hashmap-internals, concurrenthashmap-internals]
---

## Trả lời ngắn

Nhanh nhất: **`LinkedHashMap` với `accessOrder = true`** và override **`removeEldestEntry`** trả `size() > capacity`. `get`/`put` O(1), entry **ít dùng gần đây nhất** (LRU, least recently used) tự bị xoá. Tự cài đặt thì ghép **`HashMap<K, Node>`** (tra cứu O(1)) với **danh sách liên kết hai chiều** (di chuyển/xoá O(1)). Production đa luồng thì **dùng Caffeine** thay vì tự viết.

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

## Tóm tắt

- `LinkedHashMap(accessOrder = true)` + `removeEldestEntry` = LRU trong vài dòng.
- Tự viết: `HashMap` + doubly linked list, mọi thao tác O(1).
- Access order sửa cấu trúc cả khi đọc: không an toàn đa luồng.
- Production: Caffeine; nhiều instance: Redis.

## Câu hỏi nối tiếp

- **LRU khác LFU?** LRU dễ bị "scan" (một lần đọc hàng loạt đẩy hết dữ liệu nóng); LFU giữ thứ dùng nhiều nhưng chậm thích nghi.
- **Giới hạn theo gì ngoài số entry?** Theo **bộ nhớ** (trọng số mỗi entry), và luôn đo hit rate.
- **Bẫy:** "Chỉ `put` mới đổi thứ tự." Với access order, `get` cũng di chuyển entry; vì vậy không an toàn cho đọc đồng thời.
