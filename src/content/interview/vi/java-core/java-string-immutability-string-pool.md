---
title: "Vì sao String immutable? String pool là gì, new String(\"abc\") tạo mấy object?"
level: junior
access: pro
order: 320
subtopic: strings-equality
tags: [string, immutability, memory]
posts: [wrapper-bigdecimal-va-string]
related: [string-vs-stringbuilder-vs-stringbuffer, java-double-equals-vs-equals, java-immutable-class-design]
quiz:
  question: "Lần đầu chạy `new String(\"abc\")` (literal `abc` chưa có trong pool), bao nhiêu object `String` được tạo?"
  options:
    - "2: literal `abc` trong pool và một object mới trên heap"
    - "1: chỉ object mới trên heap"
    - "1: chỉ literal trong pool, vì `new` dùng lại nó"
    - "0: compiler tối ưu thành literal"
  answer: 0
  why: "Lần đầu, literal được đưa vào pool và `new` luôn tạo thêm một object riêng trên heap. Các lần sau literal đã có sẵn, nên mỗi lần chỉ tạo thêm một object."
  wrong:
    - "Literal `abc` cũng là một object `String`, được tạo và đưa vào pool khi lần đầu dùng tới."
    - "`new` luôn tạo một object riêng trên heap, không bao giờ dùng lại object trong pool."
    - "Compiler không bỏ `new`; ngôn ngữ bảo đảm `new` luôn trả về một object mới."
---

## Trả lời ngắn

`String` **không sửa được** (immutable): mọi thao tác "sửa" đều tạo chuỗi mới. Nhờ vậy chuỗi giống nhau **dùng chung được** trong **string pool**.

```mermaid
flowchart TD
  L["s1, s2 = literal 'abc'"] --> P["'abc' trong pool"]
  N["new String('abc')"] -->|"lần đầu, nếu chưa có"| P
  N -->|"mỗi lần chạy"| H["object mới trên heap"]
  H -->|"intern()"| P
```

**3 ý phải nói:**

1. Immutable nên nhiều thread đọc chung không cần khoá.
2. `new String("abc")` tạo tối đa **2 object**.
3. `s = s + "d"` tạo chuỗi mới, không sửa chuỗi cũ.

## 1. String pool là gì?

Như kho chung: mỗi chuỗi viết thẳng trong code chỉ lưu **một bản**, ai cần thì dùng chung.

```java
String s1 = "abc";             // lấy từ pool
String s2 = "abc";             // cùng object với s1
String s3 = new String("abc"); // object mới, ngoài pool
s1 == s2;  // true
s1 == s3;  // false
```

## 2. `new String("abc")` tạo mấy object?

- Lần đầu chạy: literal `"abc"` vào pool, cộng một object mới trên heap, tổng là **2**.
- Các lần sau: literal đã có sẵn, chỉ tạo **1** object mới.

## 3. Vì sao String được làm immutable?

- **Dùng chung trong pool**: nếu sửa được, đổi một chỗ là đổi mọi nơi.
- **An toàn với nhiều thread**: không ai sửa nên không cần khoá.
- **Làm key `HashMap` rẻ**: `hashCode` tính một lần rồi nhớ lại.

## Câu hỏi nối tiếp

- **Nối chuỗi trong vòng lặp thì sao?** Mỗi lần tạo object mới; dùng `StringBuilder`.
- **Vì sao mật khẩu nên để trong `char[]`?** Mảng xoá được sau khi dùng; `String` còn trong bộ nhớ tới khi GC dọn.
- **Bẫy:** "`s = s + "d"` sửa chuỗi cũ." Nó tạo chuỗi mới rồi gán lại biến.
