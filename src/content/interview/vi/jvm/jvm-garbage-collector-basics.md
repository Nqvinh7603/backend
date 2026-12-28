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

GC dọn object trên heap mà chương trình không còn đường đi tới từ GC root (biến local, static field). Hết tham chiếu mới là đủ điều kiện, JVM quyết lúc dọn.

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

## 1. Khi nào object được coi là rác

```java
Order a = new Order();   // a trỏ tới object 1
a = new Order();         // object 1 hết ai trỏ: đủ điều kiện bị dọn
List<Order> list = new ArrayList<>();
list.add(a);             // object 2 còn sống: a và list vẫn trỏ tới
```

Biến `a` là một GC root. Sau dòng thứ hai, đi từ `a` chỉ tới được object 2, nên object 1 thành rác, dù còn nằm trên heap thêm một lúc. Giờ có gán `a = null` thì object 2 vẫn sống, vì đi qua `list` vẫn tới.

## 2. Khi nào JVM chạy GC

Object mới sinh ra ở vùng young. Vùng này hết chỗ, JVM tự chạy GC, chép các object còn sống sang chỗ khác rồi lấy lại phần còn lại. Đa số object chết rất sớm nên thường ít thứ phải chép, và lần dọn này ngắn.

Gọi `System.gc()` thì JVM có quyền bỏ qua, code thật không nên dựa vào. Dọn rồi vẫn thiếu chỗ thì bạn nhận `OutOfMemoryError`.

## 3. GC không xử lý memory leak, file, connection

Một `static Map` làm cache mà chỉ thêm không xoá sẽ giữ mọi object bên trong sống mãi. GC thấy vẫn có người trỏ nên để yên, và đó là rò rỉ bộ nhớ.

File và connection cũng phải tự đóng bằng try-with-resources. Đừng trông vào `finalize()`, nó đã deprecated từ Java 9.

## Câu hỏi nối tiếp

- **GC có làm app dừng không?** Có, những đoạn ngắn gọi là stop-the-world, mọi thread của app đứng lại. Xem [GC xác định object nào là rác thế nào?](https://steelreed.com/interview/jvm/java-gc-reachability-generations-references/).
- **Hai object trỏ vòng vào nhau có bị dọn không?** Có, nếu từ GC root không tới được chúng. Java không đếm tham chiếu.
- **Bẫy:** Gán `null` khắp nơi để "giải phóng bộ nhớ" chỉ làm code rối. Object vẫn nằm đó chờ GC, còn biến local thì method xong là hết.
