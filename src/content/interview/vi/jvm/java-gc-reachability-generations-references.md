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

GC đi từ **GC roots** (biến local, static), đánh dấu object **tới được**; **còn lại là rác**, kể cả object trỏ vòng. Heap chia **young/old** vì đa số object **chết trẻ**.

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

## 1. GC roots là gì?

Giống thả dây từ cửa hang: chỗ nào dây với tới là còn dùng, chỗ không với tới thì dọn.

- Biến local trên stack của các thread.
- Static field.
- Object đang bị `synchronized`.

Hai object trỏ lẫn nhau nhưng không tới được từ root vẫn là rác.

## 2. Vì sao chia young và old?

Đa số object chỉ sống trong một request (DTO, chuỗi tạm).

| Loại GC | Dọn gì | Đặc điểm |
|---|---|---|
| Minor | young | ngắn, chỉ copy object còn sống |
| Mixed (G1) | young + một phần old | vừa phải |
| Full | cả heap | dừng lâu, cần điều tra |

Object sống qua nhiều lần minor GC (tối đa 15) thì lên old.

## 3. Bốn loại reference khác nhau ra sao?

| Loại | GC thu hồi khi | Dùng cho |
|---|---|---|
| Strong | không bao giờ, khi còn tới được | mặc định |
| Soft | sắp hết bộ nhớ | ít khi nên dùng |
| Weak | lần GC kế tiếp | `WeakHashMap`, key của `ThreadLocal` |
| Phantom | sau khi object chết | dọn resource (`Cleaner`) |

## Câu hỏi nối tiếp

- **Dùng soft reference làm cache được không?** Không nên; dùng Caffeine có giới hạn kích thước.
- **Vì sao `ThreadLocal` rò trong thread pool?** Key weak nhưng value strong, thread sống mãi; nhớ gọi `remove()`.
- **Bẫy:** "Gán `null` cho biến giúp GC nhanh hơn." Hầu như không cần, trừ field sống lâu giữ object lớn.
