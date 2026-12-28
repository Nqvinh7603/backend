---
title: "Vì sao List<Integer> không phải List<Number>? PECS là gì?"
level: mid
access: pro
order: 620
subtopic: generics
tags: [generics, wildcard, pecs]
posts: [generics-trong-java]
related: [java-generics-purpose-and-generic-methods, java-type-erasure-limitations]
quiz:
  question: "Một method cần **thêm** `Integer` vào list, và phải nhận được cả `List<Number>` lẫn `List<Object>`. Khai báo tham số thế nào?"
  options:
    - "`List<? extends Number>`"
    - "`List<Number>`"
    - "`List<?>`"
    - "`List<? super Integer>`"
  answer: 3
  why: "Ghi vào là consumer nên dùng `? super T` (PECS). `? extends Number` chỉ đọc được, không `add` được; `List<Number>` không nhận `List<Object>` vì generics invariant."
  wrong:
    - "Compiler không biết list thật là `List<Integer>` hay `List<Double>` nên chặn `add`. Nó cũng không nhận `List<Object>`."
    - "`add` một `Integer` thì được, nhưng generics invariant nên không truyền `List<Object>` vào được."
    - "Nhận được mọi list, nhưng kiểu phần tử không rõ nên chỉ `add(null)` được."
---

## Trả lời ngắn

`Integer` là `Number`, nhưng `List<Integer>` không phải `List<Number>`. Muốn nhận nhiều kiểu list thì nhớ PECS: lấy ra dùng `extends`, bỏ vào dùng `super`.

```mermaid
flowchart TD
  A["Tham số generic dùng để?"] -->|"chỉ đọc ra"| B["? extends T"]
  A -->|"chỉ ghi vào"| C["? super T"]
  A -->|"vừa đọc vừa ghi"| D["Kiểu T cụ thể"]
```

**3 ý phải nói:**

1. Chỉ đọc ra: `List<? extends Number>`.
2. Chỉ ghi vào: `List<? super Integer>`.
3. Vừa đọc vừa ghi: `List<T>`.

## 1. Vì sao `List<Integer>` không gán được cho `List<Number>`

```java
List<Integer> ints = new ArrayList<>();
List<Number> nums = ints;   // lỗi biên dịch
nums.add(3.14);             // nếu được phép, list Integer chứa Double
```

Dòng hai báo `List<Integer> cannot be converted to List<Number>`. Thử giả sử nó cho qua: `nums` và `ints` là cùng một list, dòng ba bỏ `3.14` vào, rồi đoạn code khác lấy `Integer` từ `ints` ra và nhận `ClassCastException`. Java chặn sớm để lỗi không trôi tới đó. Tính chất này gọi là invariant.

## 2. Dùng `? extends` để đọc, `? super` để ghi

```java
double sum(List<? extends Number> xs) { ... }        // nhận List<Integer>, List<Double>
void fill(List<? super Integer> out) { out.add(1); } // nhận List<Number>, List<Object>
```

`sum` chỉ đọc. Dù list thật là `Integer` hay `Double` thì lấy ra vẫn là `Number`, nên khai `? extends Number`. Đổi lại không `add` được gì ngoài `null`, vì compiler không biết list thật chứa kiểu nào.

`fill` chỉ ghi. List của `Integer`, `Number` hay `Object` đều chứa được số `1`, nên khai `? super Integer`. Lúc đọc ra thì chỉ chắc nó là `Object`. Nếu khai `List<Number>`, method vẫn `add` được nhưng không nhận `List<Object>`.

## 3. PECS trong chữ ký của `Collections.copy`

Chữ ký của method này là `copy(List<? super T> dest, List<? extends T> src)`. Nguồn để đọc nên là `extends`, đích để ghi nên là `super`. PECS viết tắt đúng chuyện này: producer extends, consumer super.

## Câu hỏi nối tiếp

- **Mảng thì sao?** `Integer[]` lại là `Number[]`; bỏ `3.14` vào thì biên dịch được, chạy mới ném `ArrayStoreException`.
- **Có nên dùng wildcard ở kiểu trả về không?** Không, người gọi sẽ phải mang wildcard đó đi khắp code của họ.
- **Bẫy:** Khai `List<Object>` để nhận list nào cũng được thì truyền `List<String>` vào là lỗi biên dịch. Cần nhận mọi list để đọc thì dùng `List<?>`.
