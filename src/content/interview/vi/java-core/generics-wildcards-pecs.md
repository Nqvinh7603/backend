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

`List<Integer>` **không phải** `List<Number>`, dù `Integer` là `Number`. Muốn linh hoạt thì nhớ **PECS**: lấy ra dùng `extends`, bỏ vào dùng `super`.

```mermaid
flowchart TD
  A["Tham số generic dùng để?"] -->|"chỉ đọc ra"| B["? extends T"]
  A -->|"chỉ ghi vào"| C["? super T"]
  A -->|"vừa đọc vừa ghi"| D["Kiểu T cụ thể"]
```

**3 ý phải nói:**

1. Chỉ đọc ra: `List<? extends Number>`.
2. Chỉ ghi vào: `List<? super Integer>`.
3. Vừa đọc vừa ghi: dùng kiểu cụ thể `List<T>`.

## 1. Vì sao `List<Integer>` không phải `List<Number>`?

Nếu cho phép, ta bỏ được `3.14` vào một list vốn chỉ chứa số nguyên, giống bỏ táo vào giỏ chỉ dành cho cam.

```java
List<Integer> ints = new ArrayList<>();
List<Number> nums = ints;   // lỗi biên dịch
nums.add(3.14);             // nếu được phép, list Integer chứa Double
```

## 2. Mỗi kiểu đọc, ghi được gì?

| Kiểu | Đọc ra | Ghi vào |
|---|---|---|
| `List<? extends Number>` | `Number` | không được |
| `List<? super Integer>` | `Object` | `Integer` |
| `List<?>` | `Object` | không được |

```java
double sum(List<? extends Number> xs) { ... }        // nhận List<Integer>, List<Double>
void fill(List<? super Integer> out) { out.add(1); } // nhận List<Number>, List<Object>
```

## 3. JDK áp dụng PECS ở đâu?

`Collections.copy(List<? super T> dest, List<? extends T> src)`: nguồn để đọc dùng `extends`, đích để ghi dùng `super`.

## Câu hỏi nối tiếp

- **Mảng thì sao?** `Integer[]` lại là `Number[]`; sai kiểu chỉ lộ lúc chạy bằng `ArrayStoreException`.
- **Có nên dùng wildcard ở kiểu trả về không?** Không, nó đẩy rắc rối sang người gọi.
- **Bẫy:** "`List<?>` giống `List<Object>`." `List<?>` nhận list kiểu bất kỳ nhưng chỉ đọc; `List<Object>` chỉ nhận đúng `List<Object>`.
