---
title: "Vì sao List<Integer> không phải List<Number>? PECS là gì?"
level: mid
access: free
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
---

## Trả lời ngắn

Generics là **invariant**: `List<Integer>` không phải `List<Number>`, nếu không ta `add(3.14)` được vào list Integer. Muốn linh hoạt an toàn thì theo **PECS: Producer Extends, Consumer Super**.

```mermaid
flowchart TD
  A["Tham số generic dùng để?"] -->|"chỉ đọc ra"| B["? extends T"]
  A -->|"chỉ ghi vào"| C["? super T"]
  A -->|"vừa đọc vừa ghi"| D["Kiểu T cụ thể"]
```

**3 ý phải nói:**

1. Generics **invariant**: `List<Integer>` không phải `List<Number>`; mảng thì **covariant**, sai thì lỗi runtime `ArrayStoreException`.
2. **PECS**: đọc ra dùng **`? extends T`**, ghi vào dùng **`? super T`**, như `Collections.copy(List<? super T> dest, List<? extends T> src)`.
3. `List<?>` chỉ đọc, khác `List<Object>`; **wildcard cho tham số**, type parameter khi cần liên kết kiểu, không đặt wildcard ở kiểu trả về.

## 1. Vì sao `List<Integer>` không phải `List<Number>`?

```java
List<Integer> ints = new ArrayList<>();
List<Number> nums = ints;   // lỗi compile
nums.add(3.14);             // nếu dòng trên được phép, list Integer sẽ chứa Double
```

Mảng thì ngược lại, **covariant** (kế thừa theo kiểu phần tử): `Integer[]` là `Number[]`, và lỗi chỉ lộ ra lúc runtime bằng `ArrayStoreException`.

## 2. Mỗi kiểu wildcard đọc/ghi được gì?

| Kiểu | Đọc ra | Ghi vào |
|---|---|---|
| `List<? extends Number>` | `Number` | không được (trừ `null`) |
| `List<? super Integer>` | `Object` | `Integer` |
| `List<?>` | `Object` | không được |
| `List<Object>` | `Object` | mọi thứ, nhưng không nhận `List<String>` làm đối số |
| `List` (raw) | `Object` | mọi thứ, mất kiểm tra kiểu |

Không `add(Integer)` vào `List<? extends Number>` được vì thực tế nó có thể là `List<Double>`.

```java
double sum(List<? extends Number> xs) { ... }      // chỉ đọc: nhận List<Integer>, List<Double>
void fillIds(List<? super Long> out) { out.add(1L); } // chỉ ghi: nhận List<Long>, List<Number>, List<Object>
```

## 3. JDK áp dụng PECS ở đâu?

```java
static <T> void copy(List<? super T> dest, List<? extends T> src)
default void sort(Comparator<? super E> c)   // Comparator<Object> dùng được cho List<String>
<R> Stream<R> map(Function<? super T, ? extends R> mapper)
```

Ví dụ JDK ghi điểm hơn đọc định nghĩa.

## 4. Wildcard hay type parameter?

- **Wildcard**: kiểu xuất hiện một lần, không cần liên hệ giữa các tham số. API gọn hơn.
- **Type parameter** `<T>`: cần liên hệ kiểu giữa tham số và kết quả, hoặc phải ghi vào.
- **Không** dùng wildcard ở kiểu trả về (quy tắc Effective Java): nó đẩy sự phức tạp sang người gọi.

## Câu hỏi nối tiếp

- **Vì sao mảng covariant bị coi là thiết kế lỗi?** Mất an toàn kiểu lúc compile, phải kiểm tra lúc runtime.
- **`List<?>` không ghi được, muốn swap phần tử thì sao?** Dùng wildcard capture: helper private `<T> void swapHelper(List<T> l, ...)` để compiler "bắt" kiểu ẩn danh thành `T`.
- **Bẫy:** "`List<?>` giống `List<Object>`." `List<?>` nhận list kiểu bất kỳ nhưng chỉ đọc; `List<Object>` chỉ nhận đúng `List<Object>`.

::::deep[Chữ ký Collections.max và một ví dụ nhận nhiều kiểu]
```java
static <T extends Object & Comparable<? super T>> T max(Collection<? extends T> coll)

double total(List<? extends InventoryItem<?>> items) { ... } // nhận cả Item<Integer> lẫn Item<String>
```

- `Comparable<? super T>` cho phép `T` kế thừa `compareTo` từ lớp cha (ví dụ `java.sql.Timestamp` so như `Date`).
- `extends Object &` giữ erasure của `T` là `Object`, để tương thích nhị phân với API trước Java 5.
::::
