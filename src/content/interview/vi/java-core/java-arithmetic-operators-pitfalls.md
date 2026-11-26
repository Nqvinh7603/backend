---
title: "Những bẫy hay gặp với toán tử Java: chia nguyên, %, a++ với ++a, && với &, toán tử bit?"
level: junior
access: free
order: 50
tags: [operators, basics]
posts: [toan-tu-va-re-nhanh-java, hello-world-va-ba-loai-loi-java]
related: [java-type-casting-widening-narrowing, java-integer-overflow, java-race-condition]
---

## Trả lời ngắn

Chia hai số nguyên cho kết quả nguyên, cắt về phía 0: `7 / 2 == 3`, `-7 / 2 == -3`; muốn `3.5` thì một vế phải là số thực (`7 / 2.0`). Dấu của `%` theo số bị chia: `7 % -2 == 1`, `-7 % 2 == -1`. `a++` trả giá trị trước khi tăng, `++a` trả giá trị sau khi tăng. `&&` ngắn mạch, `&` luôn tính cả hai vế.

## Giải thích sâu

### Chia và chia lấy dư

```java
System.out.println(7 / 2);          // 3
System.out.println(7 / 2.0);        // 3.5
System.out.println((double) 7 / 2); // 3.5
System.out.println((double) (7 / 2)); // 3.0: chia nguyên xong mới ép
System.out.println(-7 % 2);         // -1
System.out.println(Math.floorMod(-7, 2)); // 1: luôn không âm khi số chia dương
```

Dùng `Math.floorMod` khi tính bucket, shard hay chỉ số vòng (`hash % n` với hash âm sẽ ra chỉ số âm). Chia nguyên cho 0 ném `ArithmeticException`, còn `1.0 / 0` ra `Infinity`.

### Tăng/giảm

```java
int a = 5;
int x = a++;   // x = 5, a = 6
int y = ++a;   // y = 7, a = 7
a = a++;       // a vẫn 7: giá trị cũ ghi đè lên giá trị đã tăng
```

### Logic và bit

- `obj != null && obj.isActive()` an toàn nhờ ngắn mạch; dùng `&` sẽ ném `NullPointerException`.
- Bit: `5 & 3 = 1`, `5 | 3 = 7`, `5 ^ 3 = 6`, `5 << 2 = 20`, `5 >> 2 = 1`, `~5 = -6` (đảo cả 32 bit nên bit dấu thành 1; với bù hai, `~x == -x - 1`).
- `>>` giữ dấu, `>>>` điền 0 từ trái, hữu ích khi xử lý hash.

## Mẹo trả lời / Câu hỏi nối tiếp

- Hỏi tiếp: "Tính trung bình `(a + b) / 2` có vấn đề gì?" → có thể tràn; dùng `a + (b - a) / 2` hoặc `(a + b) >>> 1`.
- Ứng dụng bit thực tế: cờ quyền (permission flags), `HashMap` dùng `(n - 1) & hash` thay cho `%` vì n là luỹ thừa của 2.
- Code production nên tránh `a++` lồng trong biểu thức phức tạp, khó đọc và dễ sai.
- **Hiểu lầm thường gặp:** "`%` là phép mod toán học". Trong Java nó là remainder, có thể âm.
