---
title: "Garbage collector làm gì? Khi nào một object bị thu gom?"
level: junior
access: free
order: 110
subtopic: jvm-internals
tags: [gc, heap, jvm-memory]
posts: [garbage-collector-g1-zgc-va-oom]
related: [java-gc-reachability-generations-references, jvm-runtime-memory-areas, java-memory-leak-basics]
quiz:
  question: "`Order o = new Order(); o = null;` Ngay sau dòng `o = null`, object `Order` ra sao?"
  options:
    - "Bị xoá ngay khỏi heap vì không còn biến nào trỏ tới"
    - "Đủ điều kiện bị thu gom; GC sẽ dọn ở một lần chạy nào đó sau này"
    - "Sống mãi cho tới khi code gọi `System.gc()`"
    - "Được chuyển sang stack để heap có thêm chỗ trống"
  answer: 1
  why: "Hết tham chiếu chỉ làm object đủ điều kiện bị thu gom; JVM tự quyết khi nào GC chạy. `System.gc()` chỉ là lời gợi ý, không phải lệnh."
  wrong:
    - "Gán `null` chỉ cắt tham chiếu; object vẫn nằm trên heap cho tới lần GC chạy sau đó."
    - "GC tự chạy khi JVM cần bộ nhớ, không chờ `System.gc()`; lời gọi đó chỉ là gợi ý."
    - "Object không bị chuyển từ heap sang stack; stack chỉ chứa frame và biến cục bộ của method đang chạy."
---

## Trả lời ngắn

**GC** tự dọn object trên **heap** mà chương trình **không còn với tới** từ GC root (biến local, static field). Hết tham chiếu chỉ là **đủ điều kiện**; **JVM quyết lúc nào** dọn.

```mermaid
flowchart TD
  R["GC root: biến local, static"] --> A["Object A: còn dùng"]
  A --> B["Object B: còn dùng"]
  C["Object C: không ai trỏ tới"] --> X["GC dọn, trả bộ nhớ"]
```

**3 ý phải nói:**

1. GC dọn object không với tới từ root.
2. Hết tham chiếu chưa bị xoá ngay.
3. `System.gc()` chỉ là gợi ý.

## 1. Thế nào là "không còn với tới"?

Giống bóng bay buộc dây: dây còn nối về tay người cầm (GC root) thì giữ được; dây đứt thì bóng bay mất.

```java
Order a = new Order();   // a trỏ tới object 1
a = new Order();         // object 1 hết ai trỏ: đủ điều kiện bị dọn
List<Order> list = new ArrayList<>();
list.add(a);             // object 2 còn sống: a và list vẫn trỏ tới
```

## 2. Khi nào GC chạy?

- **Heap gần đầy** (thường là vùng young, nơi object mới sinh ra): GC tự chạy.
- Phần lớn object chết trẻ, nên một lần dọn vùng young thường chỉ vài ms.
- **`System.gc()`**: JVM có thể bỏ qua; code thật không gọi.
- Dọn xong vẫn không đủ chỗ thì báo `OutOfMemoryError`.

## 3. Có GC rồi lập trình viên còn phải lo gì?

- Đừng giữ tham chiếu không cần: cache static lớn dần là rò rỉ bộ nhớ.
- GC không đóng file hay connection: dùng try-with-resources.
- `finalize()` đã deprecated, đừng dùng để dọn tài nguyên.

## Câu hỏi nối tiếp

- **GC có làm app dừng không?** Có, những đoạn ngắn gọi là stop-the-world (dừng mọi thread); xem thêm [GC xác định object nào là rác thế nào?](https://steelreed.com/interview/jvm/java-gc-reachability-generations-references/).
- **Hai object trỏ vòng vào nhau có bị dọn không?** Có, nếu cả cụm không với tới từ GC root; Java không đếm tham chiếu.
- **Bẫy:** "Gán `null` là object bị xoá ngay." Chỉ là đủ điều kiện; lúc nào dọn do JVM quyết.
