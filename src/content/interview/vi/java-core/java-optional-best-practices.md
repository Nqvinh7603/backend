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

`Optional` là **kiểu trả về** cho method có thể "không có kết quả". **`orElse(x)` luôn tính `x`**, **`orElseGet` chỉ tính khi rỗng**.

```mermaid
flowchart TD
  A["repo.findById(id)"] --> B["Optional có giá trị?"]
  B -->|"có"| C["map, lấy giá trị"]
  B -->|"rỗng, mặc định rẻ"| D["orElse(hằng số)"]
  B -->|"rỗng, mặc định đắt"| E["orElseGet(supplier)"]
  B -->|"rỗng là lỗi"| F["orElseThrow"]
```

**3 ý phải nói:**

1. Chỉ dùng làm kiểu trả về, không làm field hay tham số.
2. Giá trị mặc định đắt (query DB) thì dùng `orElseGet`.
3. Trong service hay dùng `orElseThrow`.

## 1. Dùng `Optional` đúng chỗ thế nào?

Giống hộp quà có thể rỗng: phải mở ra kiểm tra trước khi dùng.

```java
Optional<User> findByEmail(String email);        // đúng chỗ: kiểu trả về
User u = repo.findById(id)
    .orElseThrow(() -> new NotFoundException(id));
String city = repo.findByEmail(email).map(User::city).orElse("UNKNOWN");
```

## 2. `orElse` khác `orElseGet` thế nào?

```java
cache.find(key).orElse(loadFromDb(key));         // query DB cả khi cache có sẵn
cache.find(key).orElseGet(() -> loadFromDb(key)); // chỉ query khi rỗng
```

Tham số của `orElse` được tính trước khi gọi, nên lúc nào cũng chạy.

## 3. Anti-pattern nào hay gặp?

- `opt.isPresent() ? opt.get() : null`: chỉ là kiểm tra `null` dài hơn; dùng `map`, `orElse`.
- Trả `null` từ method có kiểu `Optional`.
- Trả `Optional<List<T>>`: hãy trả list rỗng.

## Câu hỏi nối tiếp

- **`map` khác `flatMap` thế nào?** Dùng `flatMap` khi hàm bên trong cũng trả `Optional`, tránh `Optional<Optional<T>>`.
- **Spring Data dùng ở đâu?** `findById` trả `Optional`.
- **Bẫy:** "`Optional` diệt hết `NullPointerException`." Nó chỉ làm rõ ở kiểu trả về, chỗ khác vẫn có thể `null`.
