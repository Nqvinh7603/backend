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
  why: "Shallow là kích thước của riêng object. Retained là phần bộ nhớ được giải phóng nếu object đó bị thu hồi, tức những gì chỉ nó giữ sống. Retained lớn, shallow nhỏ là dấu hiệu một cái map hay cache đang ôm dữ liệu."
  wrong:
    - "Hai số đo hai thứ khác nhau: shallow là riêng object, retained là mọi thứ chỉ nó giữ sống."
    - "Retained là phần sẽ được giải phóng nếu nó bị thu, tức hiện giờ nó vẫn sống và đang giữ 1,3 GB."
    - "Retained tính cho từng object, không cộng theo class; tổng theo class xem ở histogram."
---

## Trả lời ngắn

**Retained heap** là bộ nhớ được giải phóng nếu object bị thu hồi. Mở **dominator tree**, sắp theo retained, rồi xem **path to GC roots** để biết **ai đang giữ**.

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

## 1. Shallow và retained khác nhau ra sao?

Giống cái móc chìa khoá: bản thân nó nhẹ, nhưng cầm nó là cầm cả chùm chìa.

| | Shallow heap | Retained heap |
|---|---|---|
| Đo gì | header + field của riêng object | mọi object chỉ sống nhờ object này |
| `HashMap` 2 triệu phần tử | vài chục byte | có thể hàng GB |

**Dominator**: X dominate Y nếu mọi đường từ GC root tới Y đều qua X.

## 2. Các bước trong MAT

1. `jcmd <pid> GC.heap_dump /tmp/app.hprof` (chỉ object còn sống).
2. **Dominator tree**, sắp theo retained: thường thấy một map hoặc list khổng lồ.
3. **Path to GC roots → exclude weak/soft references**: thấy chuỗi giữ, ví dụ `PriceCache` → `static MAP`.
4. Leak chậm: lấy **hai dump cách vài giờ**, so histogram.

## 3. Đường giữ hay gặp

| Path to GC roots | Nguyên nhân |
|---|---|
| `class X` → field `static` | cache không giới hạn |
| `Thread` → `threadLocals` → `Entry.value` | `ThreadLocal` không `remove()` trong thread pool |
| `EventPublisher` → `listeners` | đăng ký listener mà không gỡ |
| `ClassLoader` cũ → class của app | classloader leak sau redeploy |

## Câu hỏi nối tiếp

- **Dump lớn hơn RAM máy mình?** Chạy MAT không giao diện (`ParseHeapDump.sh`) trên máy RAM lớn.
- **Lấy dump có ảnh hưởng prod?** JVM dừng lúc ghi: rút instance khỏi load balancer trước; file chứa dữ liệu nhạy cảm.
- **Bẫy:** "Class có nhiều instance nhất là thủ phạm." Hàng triệu `String`, `byte[]` chỉ là nạn nhân; tìm object **giữ** chúng.
