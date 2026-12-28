---
title: "Dùng Optional thế nào cho đúng? orElse khác orElseGet ra sao?"
level: mid
access: pro
order: 740
subtopic: lambda-streams
tags: [optional, api-design]
posts: [lambda-va-stream-api]
related: [functional-interface-lambda-method-reference, java-stream-pipeline-lazy-map-flatmap]
quiz:
  question: "`cache.find(id).orElse(loadFromDb(id))` khi cache **có** giá trị: `loadFromDb` có chạy không?"
  options:
    - "Không: `orElse` chỉ tính khi `Optional` rỗng"
    - "Không: JIT nhận ra kết quả không dùng tới và bỏ lời gọi"
    - "Có, nhưng chỉ ở lần gọi đầu, sau đó `Optional` cache lại"
    - "Có: `orElse(x)` luôn tính `x`, kể cả khi có giá trị"
  answer: 3
  why: "Tham số của `orElse` được tính trước khi gọi method, nên query DB chạy cả khi đã có giá trị. `orElseGet(() -> loadFromDb(id))` chỉ gọi supplier khi rỗng."
  wrong:
    - "Đó là hành vi của `orElseGet`. Với `orElse`, Java tính tham số xong rồi mới gọi method."
    - "Lời gọi có thể có side effect (query DB), nên JIT không được phép bỏ nó."
    - "`Optional` không cache gì; mỗi lần chạy dòng này `loadFromDb` lại được gọi."
---

## Trả lời ngắn

`Optional` là kiểu trả về cho method có thể không tìm thấy gì. `orElse(x)` lúc nào cũng tính `x`, `orElseGet` chỉ tính khi rỗng.

```mermaid
flowchart TD
  A["repo.findById(id)"] --> B["Optional có giá trị?"]
  B -->|"có"| C["map, lấy giá trị"]
  B -->|"rỗng, mặc định rẻ"| D["orElse(hằng số)"]
  B -->|"rỗng, mặc định đắt"| E["orElseGet(supplier)"]
  B -->|"rỗng là lỗi"| F["orElseThrow"]
```

**3 ý phải nói:**

1. Chỉ làm kiểu trả về, không làm field hay tham số.
2. Giá trị mặc định đắt (query DB) thì dùng `orElseGet`.
3. Trong service hay dùng `orElseThrow`.

## 1. `orElse` luôn tính tham số, `orElseGet` thì không

Bật log SQL lên sẽ thấy: cache đã trả về giá trị, DB vẫn bị query. Lỗi nằm ở dòng đầu.

```java
cache.find(key).orElse(loadFromDb(key));         // query DB cả khi cache có sẵn
cache.find(key).orElseGet(() -> loadFromDb(key)); // chỉ query khi rỗng
```

Java tính xong tham số rồi mới gọi method, nên `loadFromDb(key)` chạy trước cả khi `orElse` kịp xem có giá trị hay không. `orElseGet` nhận một lambda và chỉ gọi nó khi rỗng. Mặc định là hằng số như `"UNKNOWN"` thì cứ `orElse` cho ngắn.

## 2. Dùng `Optional` làm kiểu trả về

Kiểu trả về của `findByEmail` nói trước với người gọi là có thể không có ai. Người gọi phải chọn: ném lỗi, hay lấy một giá trị mặc định.

```java
Optional<User> findByEmail(String email);        // đúng chỗ: kiểu trả về
User u = repo.findById(id)
    .orElseThrow(() -> new NotFoundException(id));
String city = repo.findByEmail(email).map(User::city).orElse("UNKNOWN");
```

Field và tham số thì để kiểu thường. `Optional` không `Serializable`, và làm tham số thì người gọi phải bọc giá trị lại mà vẫn truyền `null` được.

## 3. Những cách dùng `Optional` nên sửa khi review

- `opt.isPresent() ? opt.get() : null` chỉ là kiểm tra `null` viết dài ra; nối tiếp bằng `map`, `orElse`.
- Method khai `Optional` mà `return null`: nơi gọi `.map(...)` sẽ ném `NullPointerException`. Trả `Optional.empty()`.
- `Optional<List<T>>` bắt kiểm tra hai lần; trả list rỗng là đủ.

## Câu hỏi nối tiếp

- **`map` khác `flatMap` thế nào?** Hàm bên trong cũng trả `Optional` thì dùng `flatMap`, tránh `Optional<Optional<T>>`.
- **Spring Data dùng ở đâu?** `findById` trả `Optional`.
- **Bẫy:** Gọi `opt.get()` mà không kiểm thì gặp `Optional` rỗng là ném `NoSuchElementException`. Chỉ khác tên exception, request vẫn lỗi.
