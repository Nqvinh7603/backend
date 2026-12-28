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

`while` kiểm tra trước nên có thể chạy 0 lần, `do-while` chạy ít nhất 1 lần, `for` dùng khi biết số lần lặp. Muốn dừng giữa chừng thì có `break`, `return`.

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
3. `System.exit` dừng cả JVM, `finally` không chạy.

## 1. Chọn `for`, `while` hay `do-while`

Đọc file tới khi hết dòng thì dùng `while`, vì không biết trước file có bao nhiêu dòng và file rỗng thì không chạy lượt nào. Hỏi người dùng nhập lại tới khi đúng thì dùng `do-while`, vì phải hỏi ít nhất một lần rồi mới có gì để kiểm tra.

Biết số lần lặp hoặc cần chỉ số thì dùng `for`. Chỉ cần đi qua từng phần tử của mảng hay danh sách thì for-each gọn nhất và không lo sai chỉ số.

## 2. `continue` bỏ một lượt, `break` dừng cả vòng

```java
for (int i = 0; i < 5; i++) {
    if (i == 1) continue; // bỏ lượt i = 1
    if (i == 3) break;    // thoát vòng
    System.out.println(i); // in 0, 2
}
```

Lượt `i = 1` nhảy thẳng tới `i++` nên không in. Tới `i = 3` thì vòng lặp kết thúc, giá trị 4 không bao giờ được xét.

## 3. Thoát hai vòng lồng nhau bằng label hoặc `return`

`break` trong vòng trong chỉ thoát vòng trong, vòng ngoài vẫn chạy tiếp. Đặt label cho vòng ngoài thì thoát được cả hai:

```java
outer:
for (int[] row : grid)
    for (int v : row)
        if (v < 0) break outer; // thoát cả hai vòng
```

Nên tách đoạn này thành một method rồi `return` khi tìm thấy, người đọc sau không phải dò label.

## Câu hỏi nối tiếp

- **Xoá phần tử trong for-each được không?** Đừng làm, `ArrayList` thường ném `ConcurrentModificationException` ở lượt kế tiếp. Dùng `removeIf`.
- **Vì sao không gọi `System.exit` trong service?** Nó tắt ứng dụng của mọi request đang chạy. Shutdown hook có chạy, `finally` thì không. Hãy ném exception.
- **Bẫy:** Tưởng `break` thoát hết các vòng lồng nhau. Code vẫn biên dịch, vòng ngoài chạy tiếp và có thể ghi đè kết quả vừa tìm được.
