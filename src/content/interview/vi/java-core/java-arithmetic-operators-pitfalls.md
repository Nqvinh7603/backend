---
title: "Những bẫy hay gặp với toán tử Java: chia nguyên, %, a++ với ++a, && với &, toán tử bit?"
level: junior
access: pro
order: 230
subtopic: types-operators
tier: extended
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
  wrong:
    - "Cả hai đều lệch: `%` lấy dấu số bị chia nên `x` là `-1`, và chia nguyên cắt phần lẻ nên `y` là `3`."
    - "`y = 3` đúng, nhưng `%` lấy dấu số bị chia nên `-7 % 2` là `-1`; `1` là kết quả của `Math.floorMod`."
    - "`x = -1` đúng, nhưng `7 / 2` cắt phần lẻ thành `3`, không làm tròn lên `4`."
---

## Trả lời ngắn

Chia hai số nguyên ra số nguyên, cắt phần lẻ. `%` lấy dấu số bị chia. `a++` trả giá trị cũ, `++a` trả giá trị mới.

| Biểu thức | Kết quả | Vì sao |
|---|---|---|
| `7 / 2` | `3` | chia nguyên, cắt về 0 |
| `-7 % 2` | `-1` | `%` là remainder, theo dấu số bị chia |
| `int x = a++;` (a = 5) | `x = 5`, `a = 6` | trả giá trị cũ rồi mới tăng |
| `obj != null & obj.isActive()` | NPE khi `obj` null | `&` không ngắn mạch |

**3 ý phải nói:**

1. `7 / 2` là `3`; muốn `3.5` thì viết `7 / 2.0`.
2. `-7 % 2` là `-1`; cần số không âm thì dùng `Math.floorMod`.
3. `&&` dừng sớm, `&` luôn tính cả hai vế.

## 1. Chia nguyên cắt phần lẻ trước khi ép sang `double`

Tính điểm trung bình của hai bài cộng lại được 7 điểm, kết quả ra 3 thay vì 3,5. Cả hai vế đều là `int` nên Java chia nguyên, ép kiểu sau đó thì phần lẻ đã mất. Phải đổi một vế sang `double` trước khi chia.

```java
7 / 2;             // 3
(double) 7 / 2;    // 3.5
(double) (7 / 2);  // 3.0 (chia nguyên xong mới ép)
5 / 0;             // ArithmeticException
1.0 / 0;           // Infinity
```

## 2. `%` ra số âm làm hỏng chỉ số shard

Code chọn shard hay viết `hash % n`, mà `hashCode()` có thể âm. Chỉ số âm đem truy cập mảng là gặp `ArrayIndexOutOfBoundsException`. Với `n` dương, `Math.floorMod` luôn trả số từ 0 tới `n - 1`.

```java
-7 % 2;                // -1
Math.floorMod(-7, 2);  // 1
```

## 3. `&&` bỏ qua vế phải khi vế trái sai

Nhờ vậy câu kiểm tra null đứng trước bảo vệ được lời gọi đứng sau. Viết thiếu một dấu `&` thì code vẫn biên dịch, nhưng vế phải lúc nào cũng chạy.

```java
obj != null && obj.isActive(); // an toàn
obj != null &  obj.isActive(); // NPE khi obj null
```

Với hai số nguyên, `&` là toán tử bit: `5 & 3` ra `1`, vì `101` và `011` chỉ chung bit cuối.

## Câu hỏi nối tiếp

- **`(a + b) / 2` có vấn đề gì?** Tổng có thể tràn `int`. Khi `a`, `b` không âm, dùng `a + (b - a) / 2`.
- **`a = a++` ra gì?** `a` không đổi, vì giá trị cũ được ghi đè lại.
- **Bẫy:** Coi `%` là phép mod trong toán thì test với số dương vẫn xanh, tới khi gặp số âm đầu tiên mới lỗi.
