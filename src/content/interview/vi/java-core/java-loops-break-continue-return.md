---
title: "while, do-while và for khác nhau thế nào? break, continue, return và System.exit khác nhau ra sao?"
level: junior
access: free
order: 240
subtopic: types-operators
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
  why: "`System.exit` dừng cả JVM ngay, bỏ qua `finally` và graceful shutdown của service. `break`/`return` thì vẫn chạy `finally`."
---

## Trả lời ngắn

**`while` kiểm tra trước** (có thể 0 lần), **`do-while` chạy ít nhất 1 lần**, **`for` gom khởi tạo, điều kiện, bước nhảy** vào một dòng. `continue` bỏ lượt, `break` thoát vòng gần nhất, `return` thoát method, **`System.exit` dừng cả JVM**.

```mermaid
flowchart TD
  C["continue"] -->|"bỏ phần còn lại"| L["Lượt lặp kế tiếp"]
  B["break"] -->|"thoát vòng gần nhất"| M["Lệnh sau vòng lặp"]
  R["return"] -->|"thoát method"| K["Về caller"]
  X["System.exit"] -->|"dừng cả JVM"| J["Shutdown hook chạy<br/>finally không chạy"]
```

**3 ý phải nói:**

1. **`while`** kiểm tra trước (0+ lần), **`do-while`** chạy ít nhất 1 lần (retry, đọc input), **`for`** khi biết số lần lặp.
2. `continue` bỏ lượt (với `for` thì `i++` vẫn chạy); **`break` chỉ thoát vòng gần nhất**, thoát nhiều vòng dùng `break label` hoặc tách method rồi `return`.
3. **`System.exit`** dừng cả JVM, `finally` không chạy; không dùng trong code service vì bỏ qua graceful shutdown.

## 1. Ba kiểu vòng lặp khác gì?

| Vòng | Kiểm tra điều kiện | Số lần tối thiểu | Hợp khi |
|---|---|---|---|
| `while` | trước thân | 0 | không biết trước số lần |
| `do-while` | sau thân | 1 | "làm rồi mới hỏi": đọc input tới khi hợp lệ, retry |
| `for` | trước thân | 0 | biết số lần lặp |
| for-each | tự động | 0 | duyệt mảng hoặc `Iterable` |

## 2. `continue` và `break` chạy thế nào?

```java
for (int i = 0; i < 5; i++) {
    if (i == 1) continue;   // nhảy tới i++ rồi kiểm tra điều kiện
    if (i == 3) break;      // thoát vòng for
    System.out.println(i);  // in 0, 2
}
```

- Với `for`, sau `continue` thì `i++` **vẫn chạy**.
- Với `while`, đặt `continue` trước lệnh tăng biến đếm là dễ **lặp vô hạn**.

## 3. Thoát nhiều vòng lồng nhau thế nào?

```java
outer:
for (int[] row : grid) {
    for (int v : row) {
        if (v < 0) break outer;   // labeled break: thoát cả hai vòng
    }
}
```

Hợp lệ, nhưng thường dễ đọc hơn nếu tách method và dùng `return`.

## 4. `break`, `return`, `System.exit` khác nhau ra sao?

| Lệnh | Phạm vi | `finally` có chạy? |
|---|---|---|
| `continue` | lượt lặp hiện tại | có (nếu nằm trong try) |
| `break` | vòng / switch gần nhất, hoặc label | có |
| `return` | method hiện tại | có |
| `System.exit(n)` | cả JVM, chạy shutdown hook | không |

## Câu hỏi nối tiếp

- **Xoá phần tử trong for-each được không?** Không, dính `ConcurrentModificationException`; dùng `Iterator.remove()` hoặc `removeIf`.
- **Vì sao không gọi `System.exit` trong service?** Nó tắt cả ứng dụng, bỏ qua graceful shutdown của Spring. Ném exception hoặc trả kết quả.
- **Bẫy:** "`break` thoát hết các vòng lồng nhau." Chỉ thoát vòng gần nhất, trừ khi có label.
