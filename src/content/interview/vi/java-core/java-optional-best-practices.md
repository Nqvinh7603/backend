---
title: "Dùng Optional thế nào cho đúng? orElse khác orElseGet ra sao?"
level: mid
access: free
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
---

## Trả lời ngắn

`Optional` là **kiểu trả về** cho method có thể "không có kết quả", buộc người gọi xử lý trường hợp rỗng. **`orElse(x)` luôn tính `x`**; **`orElseGet(supplier)` chỉ gọi khi rỗng**. Không dùng `Optional` làm **field, tham số hay phần tử collection**.

```mermaid
flowchart TD
  A["repo.findById(id)"] --> B["Optional có giá trị?"]
  B -->|"có"| C["map, lấy giá trị"]
  B -->|"rỗng, mặc định rẻ"| D["orElse(hằng số)"]
  B -->|"rỗng, mặc định đắt"| E["orElseGet(supplier)"]
  B -->|"rỗng là lỗi"| F["orElseThrow"]
```

**3 ý phải nói:**

1. `Optional` dành cho **kiểu trả về**; **không** làm field, tham số hay phần tử collection (trả collection rỗng thay vì `Optional<List>`).
2. **`orElse(x)` luôn tính `x`**, kể cả khi đã có giá trị; **`orElseGet`** lười, dùng cho query DB hay object lớn.
3. Service hay dùng **`orElseThrow`**; tránh `isPresent()` + `get()`, dùng **`map`/`orElse`/`ifPresent`**.

## 1. Dùng `Optional` đúng chỗ thế nào?

```java
Optional<User> findByEmail(String email);          // đúng chỗ: kiểu trả về

String city = repo.findByEmail(email)
    .map(User::address)
    .map(Address::city)
    .orElse("UNKNOWN");                            // hằng số: orElse ổn

User u = repo.findById(id)
    .orElseThrow(() -> new NotFoundException(id)); // phổ biến nhất trong service
```

## 2. `orElse` khác `orElseGet` thế nào?

```java
cache.find(key).orElseGet(() -> loadFromDb(key));  // chỉ query khi cache miss
cache.find(key).orElse(loadFromDb(key));           // query DB cả khi cache hit
```

| Tiêu chí | `orElse(x)` | `orElseGet(() -> x)` |
|---|---|---|
| Khi nào tính `x` | luôn luôn | chỉ khi rỗng |
| Hợp với | hằng số, giá trị sẵn có | query DB, tạo object lớn |

## 3. Vì sao không làm field hay tham số?

- **Không `Serializable`**: rắc rối với JPA, Jackson cũ, session.
- **Tốn thêm một object** cho mỗi field.
- **Tham số `Optional` vẫn nhận được `null`**: không giải quyết gì. Dùng overload hoặc tham số nullable có tài liệu rõ.
- **Collection**: trả collection rỗng, đừng trả `Optional<List<T>>`.

## 4. Anti-pattern nào hay gặp?

- `opt.isPresent() ? opt.get() : null`: chỉ là `null` check dài hơn; dùng `map/orElse/ifPresent`.
- `opt.get()` không kiểm tra: từ Java 10 dùng `orElseThrow()` cho rõ ý.
- Trả `null` từ method có kiểu `Optional`.
- `Optional<Integer>` ở hot path: dùng `OptionalInt`.

## Câu hỏi nối tiếp

- **`map` khác `flatMap` trên Optional?** `flatMap` khi hàm trả về `Optional`, tránh `Optional<Optional<T>>`.
- **Java 9+ thêm gì?** `ifPresentOrElse`, `or()`, `stream()` để nối vào stream pipeline.
- **Spring Data thì sao?** `findById` trả `Optional`; `getReferenceById` thì không, vì trả proxy lười.
- **Bẫy:** "`Optional` loại bỏ hết `NullPointerException`." Nó chỉ làm rõ hợp đồng ở kiểu trả về; chỗ khác vẫn có thể `null`.
