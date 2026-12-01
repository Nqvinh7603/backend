---
title: "Vì sao String bất biến? String pool là gì, new String(\"abc\") tạo mấy object?"
level: junior
access: free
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
---

## Trả lời ngắn

`String` **bất biến** để **dùng chung an toàn trong string pool**, **thread-safe**, **cache được `hashCode`** và an toàn cho giá trị đã kiểm tra. `new String("abc")` tạo **tối đa 2 object**.

```mermaid
flowchart TD
  L["s1, s2 = literal 'abc'"] --> P["'abc' trong pool"]
  N["new String('abc')"] -->|"lần đầu, nếu chưa có"| P
  N -->|"mỗi lần chạy"| H["object mới trên heap"]
  H -->|"intern()"| P
```

**3 ý phải nói:**

1. Bất biến để **dùng chung trong pool**, **thread-safe** không cần khoá, **cache `hashCode`** (key `HashMap` rẻ), và tên file/URL không bị sửa sau khi kiểm tra.
2. `new String("abc")` tạo **tối đa 2 object**: literal trong pool (lần đầu) và **object mới trên heap** (mỗi lần chạy).
3. Mọi method "sửa" (`replace`, `substring`, `+`) **trả object mới**; class `final`, mảng bên trong `private final`.

## 1. String pool là gì?

Vùng chứa **một bản duy nhất cho mỗi literal**. Hai literal giống nhau dùng chung một object.

```java
String s1 = "abc";              // lấy từ pool
String s2 = "abc";              // cùng object với s1
String s3 = new String("abc");  // object mới trên heap
String s4 = s3.intern();        // trả về object trong pool
s1 == s2;  // true
s1 == s3;  // false
s1 == s4;  // true
```

## 2. `new String("abc")` tạo mấy object?

- **Literal `"abc"` trong pool**: tạo lần đầu dòng đó chạy (HotSpot resolve literal lười), nếu pool chưa có.
- **Object mới trên heap**: tạo mỗi lần dòng đó chạy.

Nên là tối đa 2, và từ lần chạy thứ hai chỉ còn 1.

| Cách tạo | Nằm ở đâu | Dùng lại? |
|---|---|---|
| `"abc"` (literal) | pool (trên heap) | Có, mọi literal giống nhau chung một object |
| `new String("abc")` | heap, ngoài pool | Không, mỗi lần gọi một object mới |
| `"ab" + "c"` (hằng lúc biên dịch) | pool | Có, compiler gộp sẵn thành `"abc"` |
| `a + b` (biến lúc chạy) | heap, ngoài pool | Không |

## 3. Vì sao String bất biến?

- **Dùng chung trong pool**: nếu sửa được, đổi một chỗ là đổi mọi nơi dùng literal đó.
- **Thread-safe**: nhiều thread đọc chung không cần khoá.
- **Cache `hashCode`**: tính một lần, làm key `HashMap` rất rẻ.
- **An toàn**: tên file, URL, class name không bị đổi sau khi đã kiểm tra.

## 4. String giữ bất biến bằng cách nào?

- Class **`final`**: không ai kế thừa để phá.
- Mảng dữ liệu bên trong **`private final`**, không bao giờ lộ ra ngoài.
- Mọi method "sửa" (`replace`, `toUpperCase`, `substring`) **trả object mới**.

```java
String t = s1;
s1 = s1 + "d";   // tạo object mới "abcd", t vẫn là "abc"
```

## Câu hỏi nối tiếp

- **Vì sao mật khẩu nên để trong `char[]`?** Mảng xoá được sau khi dùng; `String` nằm trong bộ nhớ tới khi GC và có thể lộ qua heap dump.
- **Nối chuỗi trong vòng lặp thì sao?** Mỗi lần tạo object mới; dùng `StringBuilder`.
- **Có nên `intern()` nhiều chuỗi trùng?** Có ích khi hàng triệu chuỗi trùng với tập giá trị nhỏ, nhưng tra pool tốn; thường bật `-XX:+UseStringDeduplication` là đủ và an toàn hơn (ban đầu chỉ G1, từ JDK 18 có cả Serial, Parallel, ZGC).
- **`final String a = "ab"; a + "c" == "abc"`?** `true`: `a` là hằng lúc biên dịch nên phép nối được gộp sẵn. Bỏ `final` thì `false`.
- **Bẫy:** "`s = s + "d"` sửa chuỗi cũ." Nó tạo chuỗi mới và gán lại tham chiếu.

::::deep[Pool nằm ở đâu, Compact Strings]
- String pool nằm trên heap từ Java 7 (trước đó ở PermGen), nên được GC dọn như object thường.
- Từ Java 9, Compact Strings lưu chuỗi Latin-1 bằng 1 byte mỗi ký tự thay vì 2, tiết kiệm đáng kể bộ nhớ.
- Key mutable trong `HashMap` là chiều ngược lại của String: đổi field dùng trong hash sau khi `put` có thể làm mất phần tử trong map.
::::
