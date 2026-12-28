---
title: "Mở heap dump bằng Eclipse MAT: shallow heap, retained heap, dominator tree là gì, và bạn lần ra thứ đang rò bộ nhớ thế nào?"
level: mid
access: pro
order: 330
subtopic: production-troubleshooting
tier: extended
tags: [memory-leak, heap-dump, eclipse-mat, troubleshooting]
posts: [garbage-collector-g1-zgc-va-oom, jvm-vung-nho-va-classloader]
related: [thread-dump-heap-dump-basics, java-memory-leak-basics, java-outofmemoryerror-types-memory-leak, inner-class-lambda-memory-leak]
quiz:
  question: "Trong MAT, object `PriceCache` có shallow heap 24 byte nhưng retained heap 1,3 GB. Nghĩa là gì?"
  options:
    - "MAT đo sai, vì một object 24 byte không thể chiếm 1,3 GB"
    - "Nếu `PriceCache` được thu hồi, 1,3 GB object mà chỉ nó giữ cũng được giải phóng: nghi phạm số một"
    - "`PriceCache` đã bị GC nhưng chưa kịp trả bộ nhớ cho hệ điều hành"
    - "1,3 GB là tổng mọi object cùng class `PriceCache`"
  answer: 1
  why: "Shallow là kích thước của riêng object. Retained là phần bộ nhớ được giải phóng nếu object đó bị thu hồi, tức những gì chỉ nó giữ sống. Retained lớn, shallow nhỏ là dấu hiệu một map hay cache đang giữ nhiều dữ liệu."
  wrong:
    - "Hai số đo hai thứ khác nhau: shallow là riêng object, retained là mọi thứ chỉ nó giữ sống."
    - "Retained là phần sẽ được giải phóng nếu nó bị thu, tức hiện giờ nó vẫn sống và đang giữ 1,3 GB."
    - "Retained tính cho từng object, không cộng theo class; tổng theo class xem ở histogram."
---

## Trả lời ngắn

Retained heap là bộ nhớ được giải phóng nếu object bị thu hồi. Mở dominator tree, sắp theo retained, rồi xem path to GC roots để biết ai đang giữ object đó.

```mermaid
flowchart TD
  D["Heap dump .hprof"] --> L["Leak Suspects:<br/>gợi ý nhanh"]
  D --> T["Dominator tree<br/>sắp theo retained"]
  T --> P["Path to GC roots<br/>bỏ weak, soft ref"]
  P --> F["Thấy chủ: static map,<br/>ThreadLocal, listener"]
```

**3 ý phải nói:**

1. Nhìn retained, không nhìn shallow.
2. Dominator tree tìm object giữ nhiều nhất.
3. Path to GC roots chỉ ra vì sao.

## 1. `PriceCache` có shallow 24 byte, retained 1,3 GB

Shallow heap là header và field của riêng object. `PriceCache` chỉ có vài tham chiếu nên rất nhỏ. Retained heap tính cả `HashMap` nó giữ cùng mọi giá trị bên trong, miễn là chúng chỉ sống nhờ `PriceCache`. Thu hồi được `PriceCache` thì lấy lại 1,3 GB.

Dominator tree xếp object theo quan hệ này: X dominate Y khi mọi đường từ GC root tới Y đều đi qua X.

## 2. Các bước tìm leak trong MAT

1. Chạy `jcmd <pid> GC.heap_dump /tmp/app.hprof`, mặc định chỉ lấy object còn sống.
2. Mở dominator tree, sắp theo retained. Đứng đầu thường là một map hoặc list rất lớn.
3. Chuột phải vào nó, chọn Path to GC Roots, exclude weak/soft references để thấy chuỗi tham chiếu đang giữ.
4. Nếu leak chậm, lấy hai dump cách nhau vài giờ rồi so histogram xem class nào tăng.

## 3. Đọc path to GC roots để ra nguyên nhân

| Path to GC roots | Nguyên nhân |
|---|---|
| `class X` → field `static` | cache không giới hạn |
| `Thread` → `threadLocals` → `Entry.value` | `ThreadLocal` không `remove()` trong thread pool |
| `EventPublisher` → `listeners` | đăng ký listener mà không gỡ |
| `ClassLoader` cũ → class của app | classloader leak sau redeploy |

## Câu hỏi nối tiếp

- **Dump lớn hơn RAM máy mình?** Chạy MAT không giao diện (`ParseHeapDump.sh`) trên máy RAM lớn.
- **Lấy dump có ảnh hưởng prod?** JVM dừng trong lúc ghi, nên rút instance khỏi load balancer trước. File chứa dữ liệu nhạy cảm.
- **Bẫy:** Histogram gần như lúc nào cũng có `String` và `byte[]` đứng đầu. Dừng ở đó thì không biết sửa gì, phải tìm object đang giữ chúng.
