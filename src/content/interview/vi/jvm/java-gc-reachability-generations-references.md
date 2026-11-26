---
title: "GC xác định object nào là rác thế nào? Vì sao heap chia young/old và các loại reference khác nhau ra sao?"
level: mid
access: free
order: 50
tags: [gc, heap, reference]
posts: [garbage-collector-g1-zgc-va-oom]
related: [g1-vs-zgc-gc-tuning, java-outofmemoryerror-types-memory-leak, jvm-runtime-memory-areas]
---

## Trả lời ngắn

Java không dùng reference counting (không xử lý được vòng tham chiếu) mà dùng **reachability**: GC bắt đầu từ GC roots (biến local trên stack các thread, static field, JNI reference, monitor đang giữ), đánh dấu mọi object đi tới được; phần còn lại là rác. Heap chia young/old theo giả thuyết thế hệ: đa số object chết rất trẻ, nên thu gom young thường xuyên, rẻ (chỉ copy object sống) còn old ít khi phải dọn. Ngoài strong reference còn có soft, weak, phantom để GC được phép thu hồi object ở các mức khác nhau.

## Giải thích sâu

### Minor, major, full GC
- **Minor (young) GC**: dọn Eden + survivor; object sống được copy sang survivor, sống qua đủ số lần (tenuring threshold, tối đa 15) thì được promote lên old. Stop-the-world nhưng ngắn vì tỷ lệ sống thấp.
- **Major/old GC**: dọn old generation; với G1 là các mixed collection dọn cả young lẫn một số region old.
- **Full GC**: dọn toàn bộ heap (và có thể metaspace), compact toàn bộ heap, pause dài; với G1 là dấu hiệu sự cố (promotion failure, humongous, gọi `System.gc()`).

Để minor GC không phải quét cả old, JVM dùng card table/remembered set ghi lại tham chiếu từ old sang young.

### Các loại reference
| Loại | GC thu hồi khi | Dùng cho |
|---|---|---|
| Strong | không bao giờ khi còn reachable | mặc định |
| `SoftReference` | sắp hết bộ nhớ | cache nhạy bộ nhớ (ít khi nên dùng) |
| `WeakReference` | ở lần GC kế tiếp nếu chỉ còn weak | metadata gắn vào object, `WeakHashMap`, `ThreadLocalMap` key |
| `PhantomReference` | sau khi object đã finalize, `get()` luôn `null` | dọn resource (`Cleaner`) thay finalizer |

Bẫy `WeakHashMap`: key là weak nhưng value là strong; nếu value tham chiếu ngược tới key, entry không bao giờ bị xoá. Key là `String` literal hay `Integer` nhỏ (được cache) cũng không bao giờ bị thu hồi. Và nó không thread-safe.

## Mẹo trả lời / Câu hỏi nối tiếp

- Nối tiếp: "Soft reference làm cache tốt không?" → không nên: GC quyết định thời điểm, gây GC pause khó đoán; dùng Caffeine với giới hạn kích thước.
- Ghi điểm: `ThreadLocal` trong thread pool rò rỉ vì value strong dù key weak; nhớ `remove()`.
- Phân biệt "object không reachable" và "object đã bị thu hồi": GC chạy khi nào là do JVM quyết.
- **Hiểu lầm thường gặp:** gán `null` cho biến giúp GC nhanh hơn. Hầu như không cần, trừ khi field sống lâu giữ object lớn.
