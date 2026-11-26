---
title: "Java có những kiểu nguyên thuỷ nào? Giá trị mặc định của biến và phần tử mảng là gì?"
level: junior
access: free
order: 30
tags: [primitives, types]
posts: [bien-va-kieu-du-lieu-java, mang-va-chuoi-java]
related: [java-wrapper-autoboxing-integer-cache, java-type-casting-widening-narrowing, java-stack-vs-heap-memory]
---

## Trả lời ngắn

Có 8 kiểu nguyên thuỷ: `byte`, `short`, `int`, `long`, `float`, `double`, `char`, `boolean`. `String` không phải primitive mà là class, tức kiểu tham chiếu. Field của object và phần tử mảng có giá trị mặc định (`0`, `0.0`, `'\u0000'`, `false`, `null`), còn biến cục bộ thì không: đọc trước khi gán là lỗi biên dịch.

## Giải thích sâu

| Kiểu | Kích thước | Phạm vi / ghi chú | Mặc định |
|---|---|---|---|
| `byte` | 8 bit | -128..127 | `0` |
| `short` | 16 bit | -32 768..32 767 | `0` |
| `int` | 32 bit | khoảng ±2,1 tỉ | `0` |
| `long` | 64 bit | khoảng ±9,2 × 10^18, hậu tố `L` | `0L` |
| `float` | 32 bit | IEEE 754, ~7 chữ số, hậu tố `f` | `0.0f` |
| `double` | 64 bit | IEEE 754, ~15–16 chữ số | `0.0` |
| `char` | 16 bit | ký tự UTF-16 không dấu 0..65 535 | `'\u0000'` |
| `boolean` | JVM tự quyết | `true`/`false` | `false` |

```java
int[] a = new int[3];          // [0, 0, 0]
boolean[] b = new boolean[2];  // [false, false]
String[] s = new String[2];    // [null, null]

void demo() {
    int x;
    // System.out.println(x);  // lỗi biên dịch: variable x might not have been initialized
}
```

Vì sao biến cục bộ không có mặc định? Compiler bắt buộc "definite assignment" để chặn bug dùng giá trị rác; còn field và mảng nằm trên heap nên JVM luôn xoá về 0 khi cấp phát.

Primitive lưu thẳng giá trị, không có method, không thể `null`. Kiểu tham chiếu lưu địa chỉ tới object trên heap. Tên biến hợp lệ bắt đầu bằng chữ, `_` hoặc `$`, không bắt đầu bằng số, không phải từ khoá.

## Mẹo trả lời / Câu hỏi nối tiếp

- Hỏi tiếp: "Field `Integer count` mặc định là gì?" → `null`, unboxing nó sẽ ném `NullPointerException`.
- Hỏi tiếp: "`char` có phải số không?" → có, `'a' + 1` ra `int` 98.
- Ý Senior: chọn `long` cho ID và timestamp mili giây; `int` tràn ở khoảng 2,1 tỉ.
- **Hiểu lầm thường gặp:** "`boolean` chiếm 1 bit". Kích thước phụ thuộc JVM, mảng `boolean[]` thường tốn 1 byte mỗi phần tử.
