---
title: "GC xác định object nào là rác thế nào? Vì sao heap chia young/old và các loại reference khác nhau ra sao?"
level: mid
access: pro
order: 150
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
  wrong:
    - "Java không đếm tham chiếu; object trỏ vòng lẫn nhau mà không tới được từ GC roots vẫn là rác."
    - "GC tự chạy khi JVM cần bộ nhớ; `System.gc()` chỉ là gợi ý, không phải điều kiện để thu."
    - "`WeakReference` chỉ cần khi object vẫn còn tới được từ roots; ở đây không còn đường nào nên thu được luôn."
---

## Trả lời ngắn

GC đi từ các GC root như biến local, static và giữ object tới được, còn lại là rác. Heap chia young/old vì đa số object chết sớm.

```mermaid
flowchart TD
  R["GC roots<br/>biến local, static"] --> A["A: sống"]
  A --> B["B: sống"]
  C["C: rác"] -->|"trỏ tới"| D["D: rác"]
  D -->|"vòng tham chiếu"| C
```




**3 ý phải nói:**

1. Rác là thứ roots không tới được.
2. Young dọn thường; full GC là sự cố.
3. Soft, weak, phantom: mức thu hồi khác.

## 1. GC tìm object còn sống từ GC root

Trong hình trên, C và D trỏ lẫn nhau nhưng không root nào dẫn tới chúng, nên cả hai là rác. GC của Java không đếm tham chiếu. Nó đi từ các root, gặp gì thì giữ nấy. Root thường gặp:

- Biến local trên stack của các thread.
- Static field.
- Object đang bị `synchronized`.

## 2. Vì sao heap chia young và old

Mỗi request tạo ra DTO, chuỗi JSON, list tạm, rồi bỏ hết. JVM đặt object mới ở vùng young và dọn riêng vùng này thường xuyên. Minor GC chỉ copy số ít object còn sống nên dừng ngắn. Object qua được nhiều lần (tối đa 15) thì chuyển sang old.

G1 còn có mixed GC, dọn young kèm một phần old. Full GC dọn cả heap và dừng lâu, thấy trong log là phải điều tra.

## 3. Bốn loại reference: strong, soft, weak, phantom

Biến bình thường là strong. Ba loại còn lại nằm trong `java.lang.ref`, không cấm GC thu object:

| Loại | GC thu hồi khi | Dùng cho |
|---|---|---|
| Strong | không bao giờ, khi còn tới được | mặc định |
| Soft | sắp hết bộ nhớ | ít khi nên dùng |
| Weak | lần GC kế tiếp | `WeakHashMap`, key của `ThreadLocal` |
| Phantom | sau khi object chết | dọn resource (`Cleaner`) |

## Câu hỏi nối tiếp

- **Dùng soft reference làm cache được không?** Không nên; dùng Caffeine có giới hạn kích thước.
- **Vì sao `ThreadLocal` rò trong thread pool?** Key weak nhưng value strong, thread sống mãi; nhớ gọi `remove()`.
- **Bẫy:** Rải `x = null` khắp method chỉ làm code rối, method xong là biến local cũng hết. Chỉ đáng làm với field sống lâu giữ object lớn.
