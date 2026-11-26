---
title: "while, do-while và for khác nhau thế nào? break, continue, return và System.exit khác nhau ra sao?"
level: junior
access: free
order: 60
tags: [control-flow, loops]
posts: [java-co-ban-phan-2]
related: [java-arithmetic-operators-pitfalls, java-final-finally-finalize]
---

## Trả lời ngắn

`while` kiểm tra điều kiện trước nên có thể chạy 0 lần; `do-while` chạy thân ít nhất 1 lần rồi mới kiểm tra; `for` gom khởi tạo, điều kiện, bước nhảy vào một dòng, hợp khi biết số lần lặp; for-each duyệt mảng hoặc `Iterable`. `continue` bỏ phần còn lại của lượt hiện tại, `break` thoát vòng lặp (hoặc `switch`), `return` thoát cả method, còn `System.exit` dừng cả JVM.

## Giải thích sâu

```java
for (int i = 0; i < 5; i++) {
    if (i == 1) continue;   // nhảy tới i++ rồi kiểm tra điều kiện
    if (i == 3) break;      // thoát vòng for
    System.out.println(i);  // in 0, 2
}

outer:
for (int[] row : grid) {
    for (int v : row) {
        if (v < 0) break outer;   // labeled break: thoát cả hai vòng
    }
}
```

Với `for`, sau `continue` biểu thức bước (`i++`) vẫn chạy. Với `while`, nếu đặt `continue` trước lệnh tăng biến đếm thì dễ thành vòng lặp vô hạn.

| Lệnh | Phạm vi | `finally` có chạy? |
|---|---|---|
| `continue` | lượt lặp hiện tại | có (nếu nằm trong try) |
| `break` | vòng lặp / switch gần nhất hoặc label | có |
| `return` | method hiện tại | có |
| `System.exit(n)` | toàn bộ JVM, chạy shutdown hook | không |

`do-while` hợp cho kiểu "làm rồi mới hỏi": đọc input cho tới khi hợp lệ, retry ít nhất một lần.

## Mẹo trả lời / Câu hỏi nối tiếp

- Không sửa collection (add/remove) trong for-each: dính `ConcurrentModificationException`; dùng `Iterator.remove()` hoặc `removeIf`.
- Ý Senior: không gọi `System.exit` trong code service hay thư viện; nó tắt cả ứng dụng, bỏ qua graceful shutdown của Spring. Hãy ném exception hoặc trả kết quả.
- Labeled break hợp lệ nhưng nếu cần thì thường nên tách method và dùng `return` cho dễ đọc.
- **Hiểu lầm thường gặp:** "`break` thoát hết mọi vòng lồng nhau". Nó chỉ thoát vòng gần nhất, trừ khi có label.
