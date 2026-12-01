---
title: "GC xác định object nào là rác thế nào? Vì sao heap chia young/old và các loại reference khác nhau ra sao?"
level: mid
access: free
order: 130
subtopic: jvm-internals
tags: [gc, heap, reference]
posts: [garbage-collector-g1-zgc-va-oom]
related: [g1-vs-zgc-gc-tuning, java-outofmemoryerror-types-memory-leak, jvm-runtime-memory-areas]
quiz:
  question: "Hai object A và B trỏ lẫn nhau, nhưng không còn đường nào từ GC roots tới chúng. GC xử lý thế nào?"
  options:
    - "Giữ lại cả hai vì mỗi cái vẫn có một tham chiếu trỏ tới"
    - "Thu cả hai, vì không tới được từ GC roots là rác"
    - "Chỉ thu được khi gọi `System.gc()` một cách tường minh"
    - "Chỉ thu được nếu một trong hai là `WeakReference`"
  answer: 1
  why: "Java không đếm tham chiếu mà đi từ GC roots; cái gì không tới được là rác, kể cả khi chúng trỏ vòng lẫn nhau. Reference counting mới bị kẹt với vòng tham chiếu."
---

## Trả lời ngắn

Java không đếm tham chiếu mà dùng **reachability**: đi từ **GC roots**, đánh dấu mọi object tới được, **phần còn lại là rác**. Heap chia **young/old** vì **đa số object chết rất trẻ**; ngoài strong còn có **soft, weak, phantom** reference.

```mermaid
flowchart TD
  R["GC roots<br/>biến local, static"] --> A["A: sống"]
  A --> B["B: sống"]
  C["C: rác"] -->|"trỏ tới"| D["D: rác"]
  D -->|"vòng tham chiếu"| C
```

**3 ý phải nói:**

1. Rác = **không đi tới được từ GC roots**, kể cả khi các object **tham chiếu vòng** lẫn nhau.
2. **Young** dọn thường và rẻ vì **đa số object chết trẻ**; old ít dọn; **full GC** là dấu hiệu sự cố.
3. **Soft**: thu khi sắp hết RAM; **weak**: lần GC kế; **phantom**: dọn resource; `ThreadLocal` trong pool vẫn rò dù key weak, nhớ **`remove()`**.

## 1. GC roots là gì?

- **Biến local** trên stack của các thread.
- **Static field**.
- **JNI reference** (tham chiếu từ code native).
- **Monitor đang bị giữ** (object đang `synchronized`).

Object không đi tới được từ root nào là rác, kể cả khi chúng tham chiếu vòng lẫn nhau.

## 2. Vì sao chia young và old?

**Giả thuyết thế hệ**: đa số object chết rất trẻ (DTO của request, chuỗi tạm).

| Loại GC | Dọn gì | Đặc điểm |
|---|---|---|
| Minor (young) | Eden + survivor | ngắn, chỉ copy object sống; sống đủ số lần (tối đa 15) thì lên old |
| Major/old | old generation | với G1 là mixed collection: young + một số region old |
| Full | toàn bộ heap, có thể cả metaspace | compact cả heap, pause dài; với G1 là dấu hiệu sự cố |

Để minor GC không phải quét cả old, JVM dùng **card table / remembered set** ghi lại tham chiếu từ old sang young.

## 3. Bốn loại reference khác nhau thế nào?

| Loại | GC thu hồi khi | Dùng cho |
|---|---|---|
| Strong | không bao giờ, khi còn reachable | mặc định |
| `SoftReference` | sắp hết bộ nhớ | cache nhạy bộ nhớ (ít khi nên dùng) |
| `WeakReference` | lần GC kế tiếp nếu chỉ còn weak | metadata gắn object, `WeakHashMap`, key của `ThreadLocalMap` |
| `PhantomReference` | sau khi object đã finalize; `get()` luôn `null` | dọn resource (`Cleaner`) thay finalizer |

## 4. `WeakHashMap` có bẫy gì?

- **Value là strong**: value tham chiếu ngược tới key thì entry không bao giờ bị xoá.
- **Key được cache** (`String` literal, `Integer` nhỏ) không bao giờ bị thu hồi.
- **Không thread-safe**.

## Câu hỏi nối tiếp

- **Soft reference làm cache có tốt không?** Không nên: GC quyết thời điểm, pause khó đoán; dùng Caffeine có giới hạn kích thước.
- **Vì sao `ThreadLocal` rò trong thread pool?** Key weak nhưng value strong, mà thread trong pool sống mãi.
- **Object không reachable là đã bị thu hồi?** Chưa chắc: GC chạy khi nào là JVM quyết.
- **Bẫy:** "Gán `null` cho biến giúp GC nhanh hơn." Hầu như không cần, trừ field sống lâu giữ object lớn.
