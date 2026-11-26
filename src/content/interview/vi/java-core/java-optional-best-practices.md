---
title: "Dùng Optional thế nào cho đúng? orElse khác orElseGet ra sao?"
level: mid
access: free
order: 1070
tags: [optional, api-design]
posts: [lambda-va-stream-api]
related: [functional-interface-lambda-method-reference, java-stream-pipeline-lazy-map-flatmap]
---

## Trả lời ngắn

`Optional` được thiết kế làm kiểu trả về cho method có thể "không có kết quả", buộc người gọi xử lý trường hợp rỗng một cách tường minh thay vì quên check `null`. `orElse(x)` luôn tính `x` kể cả khi có giá trị, còn `orElseGet(supplier)` chỉ gọi supplier khi rỗng, nên dùng `orElseGet` khi giá trị mặc định tốn chi phí (query DB, tạo object lớn). Không nên dùng `Optional` làm field, tham số method hay phần tử collection.

## Giải thích sâu

```java
Optional<User> findByEmail(String email);          // đúng chỗ: kiểu trả về

String city = repo.findByEmail(email)
    .map(User::address)
    .map(Address::city)
    .orElse("UNKNOWN");                            // hằng số: orElse ổn

User u = repo.findById(id)
    .orElseThrow(() -> new NotFoundException(id)); // phổ biến nhất trong service

User def = cache.find(key).orElseGet(() -> loadFromDb(key)); // lười
// .orElse(loadFromDb(key)) sẽ query DB cả khi cache hit
```

### Vì sao không dùng làm field hay tham số
- `Optional` không `Serializable`, gây rắc rối với JPA, Jackson cũ, session.
- Tốn thêm một object cho mỗi field; tham số `Optional` vẫn có thể nhận `null`, nên không giải quyết gì. Dùng overload hoặc tham số nullable có tài liệu rõ.
- Collection rỗng tốt hơn `Optional<List<T>>`.

### Anti-pattern
- `opt.isPresent() ? opt.get() : null`: chỉ là `null` check dài hơn; dùng `map/orElse/ifPresent`.
- `opt.get()` không kiểm tra: từ Java 10 nên dùng `orElseThrow()` để ý đồ rõ ràng.
- Trả `null` từ method có kiểu `Optional`.
- Dùng `Optional<Integer>` thay vì `OptionalInt` ở hot path.

## Mẹo trả lời / Câu hỏi nối tiếp

- Nối tiếp: `map` khác `flatMap` trên Optional → `flatMap` khi hàm trả về `Optional`.
- Java 9+: `ifPresentOrElse`, `or()`, `stream()` để nối vào stream pipeline.
- Spring Data trả `Optional` cho `findById`; `getReferenceById` thì không, vì trả proxy lười.
- **Hiểu lầm thường gặp:** `Optional` loại bỏ hoàn toàn `NullPointerException`. Nó chỉ làm rõ hợp đồng ở kiểu trả về; mọi chỗ khác vẫn có thể `null`.
