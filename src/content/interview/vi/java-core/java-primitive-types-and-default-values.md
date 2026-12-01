---
title: "Java có những kiểu nguyên thuỷ nào? Giá trị mặc định của biến và phần tử mảng là gì?"
level: junior
access: free
order: 210
subtopic: types-operators
tags: [primitives, types]
posts: [bien-va-kieu-du-lieu-java, mang-va-chuoi-java]
related: [java-wrapper-autoboxing-integer-cache, java-type-casting-widening-narrowing, java-stack-vs-heap-memory]
quiz:
  question: "Trong một method: `int count; System.out.println(count);`. Kết quả?"
  options:
    - "In `0`, vì mọi biến `int` mặc định là `0`"
    - "In `null`, vì biến chưa được gán giá trị"
    - "Lỗi biên dịch: biến cục bộ chưa được gán"
    - "Ném `NullPointerException` lúc chạy"
  answer: 2
  why: "Chỉ field và phần tử mảng mới có giá trị mặc định (`0`, `false`, `null`). Biến cục bộ phải được gán chắc chắn trước khi đọc, nếu không compiler báo lỗi."
---

## Trả lời ngắn

Java có **8 kiểu nguyên thuỷ**: `byte`, `short`, `int`, `long`, `float`, `double`, `char`, `boolean`; `String` **không phải** primitive. **Field và phần tử mảng có giá trị mặc định**; **biến cục bộ thì không**.

```mermaid
flowchart TD
  A["Biến chưa gán"] --> B["Field hoặc phần tử mảng"]
  A --> C["Biến cục bộ"]
  B -->|"JVM xoá về 0"| D["0, false, null"]
  C -->|"definite assignment"| E["Lỗi biên dịch<br/>nếu đọc trước khi gán"]
```

**3 ý phải nói:**

1. **8 primitive**: `byte`, `short`, `int`, `long`, `float`, `double`, `char`, `boolean`; **`String` là class**.
2. **Field và phần tử mảng** mặc định `0`/`false`/`null` (nằm trên heap); **biến cục bộ** phải gán chắc chắn trước khi đọc.
3. `int` tràn ở khoảng **2,1 tỉ**, nên ID và timestamp mili giây dùng **`long`**; field `Integer` mặc định `null`, unboxing ném NPE.

## 1. Tám kiểu nguyên thuỷ là gì?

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

## 2. Giá trị mặc định áp dụng ở đâu?

```java
int[] a = new int[3];          // [0, 0, 0]
boolean[] b = new boolean[2];  // [false, false]
String[] s = new String[2];    // [null, null]

void demo() {
    int x;
    System.out.println(x);     // lỗi biên dịch: variable x might not have been initialized
}
```

## 3. Vì sao biến cục bộ không có mặc định?

- **Biến cục bộ**: compiler bắt buộc "definite assignment" (phải gán chắc chắn trước khi đọc) để chặn bug dùng giá trị rác.
- **Field và mảng**: nằm trên heap, JVM luôn xoá về 0 khi cấp phát.

## 4. Primitive khác kiểu tham chiếu ở đâu?

| Tiêu chí | Primitive | Kiểu tham chiếu |
|---|---|---|
| Lưu gì | chính giá trị | địa chỉ tới object trên heap |
| Có method | Không | Có |
| Có thể `null` | Không | Có |

Tên biến hợp lệ bắt đầu bằng chữ, `_` hoặc `$`; không bắt đầu bằng số, không trùng từ khoá.

## Câu hỏi nối tiếp

- **Field `Integer count` mặc định là gì?** `null`; unboxing nó ném `NullPointerException`.
- **`char` có phải số không?** Có, `'a' + 1` ra `int` 98.
- **Vì sao ID nên là `long`?** `int` tràn ở khoảng 2,1 tỉ.
- **Bẫy:** "`boolean` chiếm 1 bit." Kích thước tuỳ JVM; `boolean[]` thường tốn 1 byte mỗi phần tử.
