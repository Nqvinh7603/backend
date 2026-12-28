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

`String` tạo xong thì không sửa được, gọi là immutable. Vì thế các literal giống nhau dùng chung một object trong string pool.

```mermaid
flowchart TD
  L["s1, s2 = literal 'abc'"] --> P["'abc' trong pool"]
  N["new String('abc')"] -->|"lần đầu, nếu chưa có"| P
  N -->|"mỗi lần chạy"| H["object mới trên heap"]
  H -->|"intern()"| P
```

**3 ý phải nói:**

1. Immutable nên nhiều thread đọc chung không cần khoá.
2. `new String("abc")` tạo tối đa 2 object.
3. `s = s + "d"` tạo chuỗi mới, không sửa chuỗi cũ.

## 1. String pool và phép so sánh `==`

`==` hỏi hai biến có trỏ vào cùng một object không. `s1` và `s2` đều là literal nên JVM đưa cho chúng cùng một object trong pool. `s3` đi qua `new` nên có object riêng, dù nội dung y hệt.

```java
String s1 = "abc";             // lấy từ pool
String s2 = "abc";             // cùng object với s1
String s3 = new String("abc"); // object mới, ngoài pool
s1 == s2;  // true
s1 == s3;  // false
```

So nội dung thì dùng `s1.equals(s3)`, ra `true`.

## 2. `new String("abc")` tạo mấy object

Lần đầu dòng này chạy, nếu pool chưa có `"abc"` thì JVM tạo literal đó, rồi `new` tạo thêm một object trên heap. Tổng là 2. Từ lần sau literal đã có sẵn nên chỉ thêm 1.

Trong code thật hầu như không có lý do gì để viết `new String("abc")`. Cứ dùng literal.

## 3. Vì sao `String` phải immutable

Nếu `String` sửa được, đổi chữ qua `s1` thì `s2` đổi theo, vì hai biến chung một object. Pool không còn dùng được nữa.

`HashMap` cũng hỏng: key đã nằm trong ô tính theo hash cũ, sửa nội dung xong thì tra không ra. Vì chuỗi không đổi, `String` còn nhớ được `hashCode` sau lần tính đầu, nên làm key rất rẻ. Nhiều thread cùng đọc một chuỗi cũng không cần khoá.

## Câu hỏi nối tiếp

- **Nối chuỗi trong vòng lặp thì sao?** Mỗi lượt tạo một object mới; dùng `StringBuilder`.
- **Vì sao mật khẩu nên để trong `char[]`?** Mảng ghi đè được sau khi dùng; `String` nằm trong bộ nhớ tới khi GC dọn.
- **Bẫy:** Gọi `s.toUpperCase()` mà không gán lại thì `s` vẫn là chữ thường, vì kết quả nằm ở chuỗi mới vừa bị bỏ đi.
