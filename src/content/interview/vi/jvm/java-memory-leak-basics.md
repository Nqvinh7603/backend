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

GC chỉ dọn object không còn tới được. Leak là khi code đã hết dùng một object mà vẫn giữ tham chiếu tới nó, nên heap đầy dần tới `OutOfMemoryError`.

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

## 1. Những nguyên nhân gây memory leak hay gặp

`static Map<String, User> cache` nhận thêm một user ở mỗi request. Giả sử mỗi user chiếm 1 KB và một ngày có 500.000 user mới, tối đến map đã giữ khoảng 500 MB. Field static luôn tới được từ GC root, nên GC không được phép dọn user nào trong đó.

Ba chỗ khác cũng hay rò:

- Listener, callback đăng ký rồi quên gỡ.
- `ThreadLocal` trong thread pool không `remove()`. Thread sống mãi nên giá trị cũng sống mãi.
- Key của `HashMap` bị sửa sau khi `put`, không tìm lại được nên cũng không xoá được.

## 2. Giới hạn kích thước và thời hạn cache bằng Caffeine

Cache nào cũng cần giới hạn số phần tử và thời hạn. Caffeine có sẵn cả hai:

```java
Cache<String, User> cache = Caffeine.newBuilder()
    .maximumSize(10_000)                       // tối đa 10.000 phần tử
    .expireAfterWrite(Duration.ofMinutes(10))  // tự hết hạn sau 10 phút
    .build();
```

## 3. Nhận biết memory leak qua heap sau GC

App khoẻ có biểu đồ heap hình răng cưa: lên dần, GC chạy, rồi về gần mức cũ. Khi rò thì mức sau GC cứ cao dần. GC phải chạy dày hơn, app chậm đi, cuối cùng là `OutOfMemoryError: Java heap space`.

Thấy vậy thì lấy heap dump, xem loại object nào chiếm nhiều nhất và ai đang giữ nó.

## Câu hỏi nối tiếp

- **Tăng `-Xmx` có hết không?** Không, chỉ hoãn lỗi; heap vẫn đầy, chỉ chậm hơn.
- **Gỡ leak trên production thế nào?** Xem [Heap còn trống mà vẫn OutOfMemoryError thì có thể là gì?](https://steelreed.com/interview/jvm/java-outofmemoryerror-types-memory-leak/).
- **Bẫy:** Thấy heap dùng 90% đã kết luận leak là vội. GC chạy xong mà hạ xuống thì bình thường, chỉ khi mức sau GC tăng mãi mới đáng lo.
