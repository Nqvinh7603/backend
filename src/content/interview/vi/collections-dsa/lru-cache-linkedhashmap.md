---
title: "Thiết kế LRU cache bằng Java Collections như thế nào?"
level: senior
access: pro
order: 240
tags: [cache, lru, linkedhashmap]
posts: [java-collections-ben-trong-jdk]
related: [hash-linked-tree-set-map-choice, hashmap-internals, concurrenthashmap-internals]
---

## Trả lời ngắn

Cách nhanh nhất: `LinkedHashMap` với `accessOrder = true` và override `removeEldestEntry` trả `size() > capacity` — `get`/`put` O(1), entry ít dùng gần đây nhất tự bị xoá. Tự cài đặt thì ghép `HashMap<K, Node>` (tra cứu O(1)) với doubly linked list (di chuyển/xoá O(1)). Cho môi trường đa luồng trong production, dùng Caffeine thay vì tự viết.

## Giải thích sâu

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

`accessOrder = true` khiến mỗi `get`/`put` đẩy entry về cuối danh sách; đầu danh sách là entry "cũ" nhất. Sau mỗi `put`, `LinkedHashMap` hỏi `removeEldestEntry` để quyết định xoá đầu.

### Tự cài đặt

- `map: HashMap<K, Node>`; list có sentinel `head`/`tail` để khỏi kiểm tra null.
- `get`: tra map → tháo node → gắn về đầu.
- `put`: có rồi thì cập nhật và di chuyển; chưa có thì thêm đầu, nếu vượt capacity thì xoá node ở `tail.prev` và xoá khỏi map.

### Đa luồng và production

- `LinkedHashMap` access-order **sửa cấu trúc cả khi `get`**, nên ngay cả đọc đồng thời cũng hỏng. Bọc `Collections.synchronizedMap` được nhưng một lock cho mọi thao tác thành điểm nghẽn.
- Caffeine dùng thuật toán Window TinyLFU (hit rate tốt hơn LRU thuần với traffic có hot key và scan), ghi nhận truy cập vào ring buffer rồi áp dụng bất đồng bộ nên gần như không tranh chấp, hỗ trợ TTL, giới hạn theo trọng số, refresh và metrics.
- Cache nhiều instance cần nhất quán thì dùng Redis (`maxmemory-policy allkeys-lru`), chấp nhận thêm network hop.

## Mẹo trả lời / Câu hỏi nối tiếp

- Hỏi tiếp: LRU khác LFU? LRU dễ bị "scan" (một lần đọc hàng loạt đẩy hết dữ liệu nóng); LFU giữ thứ dùng nhiều nhưng chậm thích nghi.
- Nói về giới hạn theo **bộ nhớ** chứ không chỉ số entry, và đo hit rate.
- **Hiểu lầm thường gặp:** chỉ `put` mới thay đổi thứ tự. Với access order, `get` cũng di chuyển entry — vì vậy nó không an toàn cho đọc đồng thời.
