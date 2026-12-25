---
title: "while, do-while và for khác nhau thế nào? break, continue, return và System.exit khác nhau ra sao?"
level: junior
access: pro
order: 240
subtopic: types-operators
tier: extended
tags: [control-flow, loops]
posts: [java-co-ban-phan-2]
related: [java-arithmetic-operators-pitfalls, java-final-finally-finalize]
quiz:
  question: "`try { System.exit(0); } finally { cleanup(); }`: `cleanup()` có chạy không?"
  options:
    - "Không: `System.exit` dừng cả JVM nên `finally` không chạy"
    - "Có, vì `finally` luôn chạy, bất kể `try` làm gì"
    - "Có, nhưng chỉ khi exit code khác 0"
    - "Lỗi biên dịch: code sau `exit` không bao giờ tới được"
  answer: 0
  why: "`System.exit` bắt đầu tắt JVM và không bao giờ trả về: shutdown hook chạy, còn `finally` thì không. `break`/`return` thì vẫn chạy `finally`."
  wrong:
    - "`finally` chỉ chạy khi luồng điều khiển rời khỏi `try`; `System.exit` không bao giờ trả về nên không có lúc đó."
    - "Exit code chỉ là con số báo cho hệ điều hành; số nào thì JVM cũng tắt mà không chạy `finally`."
    - "Compiler coi `System.exit` như mọi lời gọi method khác, không biết nó không trả về, nên code vẫn biên dịch."
---

## Trả lời ngắn

**`while`** kiểm tra trước, có thể chạy 0 lần; **`do-while`** chạy ít nhất 1 lần; **`for`** dùng khi biết số lần lặp.

```mermaid
flowchart TD
  C["continue"] -->|"bỏ phần còn lại"| L["Lượt lặp kế tiếp"]
  B["break"] -->|"thoát vòng gần nhất"| M["Lệnh sau vòng lặp"]
  R["return"] -->|"thoát method"| K["Về caller"]
  X["System.exit"] -->|"dừng cả JVM"| J["Shutdown hook chạy<br/>finally không chạy"]
```

**3 ý phải nói:**

1. `continue` bỏ lượt, `break` thoát vòng gần nhất.
2. `return` thoát cả method, `finally` vẫn chạy.
3. `System.exit` dừng cả JVM, `finally` **không** chạy.

## 1. Ba kiểu vòng lặp khác gì?

| Vòng | Tối thiểu | Hợp khi |
|---|---|---|
| `while` | 0 lần | chưa biết số lần |
| `do-while` | 1 lần | làm rồi mới hỏi: nhập lại tới khi đúng |
| `for` | 0 lần | biết số lần |
| for-each | 0 lần | duyệt mảng, danh sách |

## 2. `continue` và `break` chạy thế nào?

`continue` như bỏ qua một bài hát, `break` như tắt cả playlist.

```java
for (int i = 0; i < 5; i++) {
    if (i == 1) continue; // bỏ lượt i = 1
    if (i == 3) break;    // thoát vòng
    System.out.println(i); // in 0, 2
}
```

## 3. Thoát nhiều vòng lồng nhau thế nào?

`break` chỉ thoát vòng gần nhất; muốn thoát hết thì dùng label, hoặc tách method rồi `return` cho dễ đọc.

```java
outer:
for (int[] row : grid)
    for (int v : row)
        if (v < 0) break outer; // thoát cả hai vòng
```

## Câu hỏi nối tiếp

- **Xoá phần tử trong for-each được không?** Không, sẽ lỗi `ConcurrentModificationException`; dùng `removeIf`.
- **Vì sao không gọi `System.exit` trong service?** Một dòng code tắt cả ứng dụng của mọi request; chỉ shutdown hook chạy, `finally` thì không. Hãy ném exception.
- **Bẫy:** "`break` thoát hết các vòng lồng nhau." Chỉ thoát vòng gần nhất, trừ khi có label.
