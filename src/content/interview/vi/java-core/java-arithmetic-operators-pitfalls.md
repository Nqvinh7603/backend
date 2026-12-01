---
title: "Những bẫy hay gặp với toán tử Java: chia nguyên, %, a++ với ++a, && với &, toán tử bit?"
level: junior
access: free
order: 230
subtopic: types-operators
tags: [operators, basics]
posts: [toan-tu-va-re-nhanh-java, hello-world-va-ba-loai-loi-java]
related: [java-type-casting-widening-narrowing, java-integer-overflow, java-race-condition]
quiz:
  question: "`int x = -7 % 2; int y = 7 / 2;` cho ra gì?"
  options:
    - "`x = 1`, `y = 4`"
    - "`x = 1`, `y = 3`"
    - "`x = -1`, `y = 3`"
    - "`x = -1`, `y = 4`"
  answer: 2
  why: "Chia nguyên cắt về 0 nên `7 / 2` là `3`, không làm tròn lên. `%` là remainder theo dấu số bị chia nên `-7 % 2` là `-1`; cần số không âm thì dùng `Math.floorMod`."
---

## Trả lời ngắn

**Chia hai số nguyên ra số nguyên**, cắt về phía 0; **dấu của `%` theo số bị chia**; `a++` trả giá trị **trước** khi tăng, `++a` trả giá trị **sau**; `&&` **ngắn mạch**, `&` luôn tính cả hai vế.

| Biểu thức | Kết quả | Vì sao |
|---|---|---|
| `7 / 2` | `3` | chia nguyên, cắt về 0 |
| `-7 % 2` | `-1` | `%` là remainder, theo dấu số bị chia |
| `int x = a++;` (a = 5) | `x = 5`, `a = 6` | trả giá trị cũ rồi mới tăng |
| `obj != null & obj.isActive()` | NPE khi `obj` null | `&` không ngắn mạch |

**3 ý phải nói:**

1. **Chia nguyên cắt về 0**; cần số thực thì một vế phải là số thực (`7 / 2.0`). Chia nguyên cho 0 ném `ArithmeticException`.
2. **`%` là remainder, có thể âm**; tính bucket, shard thì dùng **`Math.floorMod`**.
3. **`&&`/`||` ngắn mạch**, `&`/`|` tính cả hai vế; `a++` trả giá trị cũ, `++a` trả giá trị mới.

## 1. Chia nguyên bẫy ở đâu?

```java
7 / 2;               // 3
-7 / 2;              // -3 (cắt về phía 0)
7 / 2.0;             // 3.5
(double) 7 / 2;      // 3.5
(double) (7 / 2);    // 3.0 (chia nguyên xong mới ép)
```

- **Chia nguyên cho 0**: ném `ArithmeticException`.
- **Chia số thực cho 0**: `1.0 / 0` ra `Infinity`, không ném lỗi.

## 2. `%` có phải phép mod toán học?

Không. Trong Java nó là **remainder** (phần dư), có thể âm.

```java
7 % -2;                  // 1
-7 % 2;                  // -1
Math.floorMod(-7, 2);    // 1 (luôn không âm khi số chia dương)
```

Tính bucket, shard, chỉ số vòng thì dùng `Math.floorMod`: `hash % n` với hash âm ra chỉ số âm.

## 3. `a++` và `++a` khác gì?

```java
int a = 5;
int x = a++;   // x = 5, a = 6
int y = ++a;   // y = 7, a = 7
a = a++;       // a vẫn 7 (giá trị cũ ghi đè lên giá trị đã tăng)
```

Code production tránh `a++` lồng trong biểu thức phức tạp: khó đọc, dễ sai.

## 4. `&&` với `&`, và các toán tử bit?

```java
obj != null && obj.isActive();   // an toàn nhờ ngắn mạch
obj != null &  obj.isActive();   // NullPointerException khi obj null
```

| Phép | Ví dụ | Kết quả |
|---|---|---|
| `&` `\|` `^` | `5 & 3`, `5 \| 3`, `5 ^ 3` | `1`, `7`, `6` |
| `<<` `>>` | `5 << 2`, `5 >> 2` | `20`, `1` |
| `~` | `~5` | `-6` (với bù hai, `~x == -x - 1`) |
| `>>>` | dịch phải điền 0 | hay dùng khi xử lý hash |

`>>` giữ bit dấu, `>>>` điền 0 từ bên trái.

## Câu hỏi nối tiếp

- **`(a + b) / 2` có vấn đề gì?** Có thể tràn số; dùng `a + (b - a) / 2` hoặc `(a + b) >>> 1`.
- **Bit dùng thực tế ở đâu?** Cờ quyền (permission flags); `HashMap` dùng `(n - 1) & hash` thay cho `%` vì `n` là luỹ thừa của 2.
- **Vì sao `~5` là `-6`?** Đảo cả 32 bit nên bit dấu thành 1.
- **Bẫy:** "`%` là phép mod toán học." Nó là remainder, có thể âm.
