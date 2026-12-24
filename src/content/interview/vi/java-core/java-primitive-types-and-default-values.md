---
title: "Java có những primitive type nào? Giá trị mặc định của biến và phần tử mảng là gì?"
level: junior
access: pro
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
  wrong:
    - "Giá trị mặc định `0` chỉ có ở field và phần tử mảng; biến cục bộ thì không có."
    - "`int` là primitive nên không bao giờ là `null`, và code này còn chưa biên dịch được để chạy."
    - "Primitive không thể gây `NullPointerException`; lỗi bị chặn từ lúc biên dịch, chưa tới lúc chạy."
---

## Trả lời ngắn

Java có **8 primitive type** (lưu thẳng giá trị). **Field và mảng** có giá trị mặc định, **biến cục bộ thì không**.

```mermaid
flowchart TD
  A["Biến chưa gán"] --> B["Field hoặc phần tử mảng"]
  A --> C["Biến cục bộ"]
  B -->|"JVM xoá về 0"| D["0, false, null"]
  C -->|"definite assignment"| E["Lỗi biên dịch<br/>nếu đọc trước khi gán"]
```

**3 ý phải nói:**

1. `String` **không phải** primitive.
2. Field mặc định `0`, `false`, `null`.
3. ID dùng **`long`**: `int` tràn ở khoảng 2,1 tỉ.

## 1. Tám primitive type là gì?

| Kiểu | Kích thước | Ghi chú |
|---|---|---|
| `byte`, `short` | 8, 16 bit | số nhỏ |
| `int` | 32 bit | khoảng ±2,1 tỉ |
| `long` | 64 bit | số rất lớn, hậu tố `L` |
| `float`, `double` | 32, 64 bit | số thực, có sai số |
| `char` | 16 bit | một ký tự |
| `boolean` | tuỳ JVM | `true`/`false` |

## 2. Giá trị mặc định có ở đâu?

Chỉ field và phần tử mảng được JVM tự đặt về 0; biến cục bộ đọc trước khi gán là lỗi biên dịch.

```java
int[] a = new int[3];      // [0, 0, 0]
String[] s = new String[2]; // [null, null]
int x;
System.out.println(x);      // lỗi biên dịch: chưa gán
```

## 3. Primitive khác kiểu tham chiếu ở đâu?

Primitive giống tờ tiền trong ví (có ngay giá trị), tham chiếu giống tờ giấy ghi địa chỉ nhà (trỏ tới object).

- Primitive lưu **chính giá trị**, không thể `null`.
- Tham chiếu lưu **địa chỉ** tới object trên heap, có thể `null`.

## Câu hỏi nối tiếp

- **Field `Integer count` mặc định là gì?** `null`; đem ra tính toán sẽ ném `NullPointerException`.
- **`char` có phải số không?** Có, `'a' + 1` ra `98`.
- **Bẫy:** "`boolean` chiếm 1 bit." Kích thước tuỳ JVM, mảng `boolean` thường tốn 1 byte mỗi phần tử.
