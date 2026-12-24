---
title: "Java có garbage collector rồi, sao vẫn bị rò rỉ bộ nhớ (memory leak)?"
level: junior
access: pro
order: 310
subtopic: production-troubleshooting
tags: [memory-leak, gc, heap]
posts: [garbage-collector-g1-zgc-va-oom]
related: [jvm-garbage-collector-basics, java-outofmemoryerror-types-memory-leak, thread-dump-heap-dump-basics]
quiz:
  question: "`static Map<String, User> cache = new HashMap<>();` mỗi request `put` thêm một user, không bao giờ xoá. Chạy vài ngày thì sao?"
  options:
    - "GC tự xoá các user cũ khi heap gần đầy nên không sao"
    - "Map tự giới hạn ở 16 phần tử nên không lớn thêm"
    - "Static field nằm ngoài heap nên không ảnh hưởng tới GC"
    - "Heap đầy dần rồi `OutOfMemoryError`: map static vẫn trỏ tới mọi user"
  answer: 3
  why: "GC chỉ dọn object không còn với tới. Map static luôn với tới được, nên mọi user trong đó sống mãi; 16 chỉ là dung lượng ban đầu, map vẫn lớn thêm."
  wrong:
    - "GC chỉ thu object không còn tới được; map static vẫn trỏ tới mọi user nên không cái nào bị thu."
    - "16 chỉ là capacity ban đầu; `HashMap` tự resize gấp đôi và lớn không giới hạn."
    - "Cả map lẫn các `User` đều nằm trên heap, và static field còn là GC root giữ chúng sống."
---

## Trả lời ngắn

GC chỉ dọn object **không còn ai trỏ tới**. **Memory leak** trong Java là object **hết dùng nhưng vẫn bị giữ tham chiếu**, nên GC không dọn được; heap đầy dần tới `OutOfMemoryError`.

```mermaid
flowchart TD
  A["Request thêm object vào cache"] --> B["Cache static giữ tham chiếu"]
  B --> C["GC: còn với tới, không dọn"]
  C --> D["Heap sau GC tăng dần"]
  D --> E["OutOfMemoryError"]
```

**3 ý phải nói:**

1. Leak: còn giữ thứ đã hết dùng.
2. Hay gặp: cache static, listener, ThreadLocal.
3. Dấu hiệu: heap sau GC tăng mãi.

## 1. Leak hay gặp ở đâu?

Giống tủ đồ thất lạc: không ai đến lấy mà cũng không ai dám vứt, tủ đầy dần.

- **Collection static** chỉ thêm không xoá (cache tự viết).
- **Listener, callback** đăng ký mà quên gỡ.
- **ThreadLocal** trong thread pool không `remove()`: thread sống mãi nên giá trị cũng sống mãi.
- **Key của HashMap bị sửa** sau khi `put`: không tìm lại, không xoá được.

## 2. Sửa thế nào?

Thay map tự viết bằng cache có giới hạn, ví dụ Caffeine:

```java
Cache<String, User> cache = Caffeine.newBuilder()
    .maximumSize(10_000)                       // tối đa 10.000 phần tử
    .expireAfterWrite(Duration.ofMinutes(10))  // tự hết hạn sau 10 phút
    .build();
```

## 3. Nhận ra leak thế nào?

- Biểu đồ heap **sau mỗi lần GC** cứ cao dần, không về mức cũ.
- GC chạy dày hơn, app chậm dần rồi `OutOfMemoryError: Java heap space`.
- Lấy heap dump, xem object nào chiếm nhiều nhất và ai đang giữ nó.

## Câu hỏi nối tiếp

- **Tăng `-Xmx` có hết không?** Không, chỉ hoãn lỗi; heap vẫn đầy, chỉ chậm hơn.
- **Gỡ leak trên production thế nào?** Xem [Heap còn trống mà vẫn OutOfMemoryError thì có thể là gì?](https://steelreed.com/interview/jvm/java-outofmemoryerror-types-memory-leak/).
- **Bẫy:** "Heap dùng cao là leak." Heap lên rồi GC hạ xuống là bình thường; leak là mức **sau GC** tăng mãi.
