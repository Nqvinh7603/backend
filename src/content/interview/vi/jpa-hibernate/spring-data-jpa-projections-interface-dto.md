---
title: "Projection trong Spring Data JPA là gì? Interface projection khác DTO projection thế nào?"
level: mid
access: pro
order: 450
subtopic: spring-data-queries
tags: [spring-data-jpa, projection, dto]
posts: [dto-response-va-validation-rest-spring]
related: [jpa-entity-vs-dto-api-response, spring-data-jpa-derived-query-jpql-modifying, jpa-n-plus-one-problem]
quiz:
  question: "Một interface projection có `@Value(\"#{target.firstname + ' ' + target.lastname}\") String getFullName()`. Spring Data xử lý câu query thế nào?"
  options:
    - "Chỉ select hai cột `firstname` và `lastname`"
    - "Báo lỗi vì projection không được dùng `@Value`"
    - "Tính `fullName` ngay trong câu SQL"
    - "Không tối ưu được: biểu thức có thể dùng bất kỳ field nào của entity"
  answer: 3
  why: "Projection có `@Value` là open projection. Biểu thức SpEL có thể đọc bất kỳ thuộc tính nào của entity, nên Spring Data không biết trước cần cột nào và không thu hẹp được câu query."
  wrong:
    - "Chỉ closed projection, tức mọi getter khớp thuộc tính của entity, mới được thu hẹp cột."
    - "`@Value` trên getter của projection là hợp lệ; nó tạo ra open projection."
    - "Biểu thức SpEL chạy trong Java trên object đã tải, không chạy trong SQL."
---

## Trả lời ngắn

Projection để repository trả về vài cột thay vì cả entity. Khai báo bằng interface thì Spring tạo proxy; bằng record hay class thì dữ liệu đi qua constructor.

| | Interface | DTO / record |
|---|---|---|
| Khai báo | Getter | Constructor |
| Proxy | Có | Không |
| Projection lồng nhau | Có | Không |

**3 ý phải nói:**

1. Chỉ lấy cột cần dùng.
2. Closed projection mới được tối ưu query.
3. Record là DTO projection gọn nhất.

## 1. Chỉ select cột cần dùng bằng interface hoặc record

Bảng `person` có 30 cột, còn ô gợi ý tìm kiếm chỉ hiện họ và tên. Trả `List<Person>` là đọc đủ 30 cột rồi bỏ đi 28. Khai đúng hai thuộc tính thì câu SELECT chỉ còn hai cột:

```java
interface NamesOnly {                 // interface projection
    String getFirstname();
    String getLastname();
}

record NameDto(String firstname, String lastname) { }   // DTO projection

interface PersonRepository extends Repository<Person, UUID> {
    List<NamesOnly> findByLastname(String lastname);
    List<NameDto> findByFirstname(String firstname);
}
```

Nên chọn record trước. Nó không qua proxy, in ra log đọc được ngay, và trong test chỉ cần `new`. Interface để dành cho lúc cần projection lồng nhau.

## 2. Closed projection và open projection khác nhau thế nào

Khi getter nào cũng trùng tên một thuộc tính của entity (closed projection), Spring Data biết chính xác cần cột nào. Thêm một getter `getFullName()` có `@Value("#{target.firstname + ' ' + target.lastname}")` là thành open projection. Biểu thức đó có thể đọc bất kỳ field nào của `target`, nên Spring Data tải cả entity rồi mới tính trong Java.

Muốn ghép họ tên mà query vẫn gọn thì viết một method trong record, hoặc một `default` method trong interface.

## 3. Khi nào dùng projection, khi nào tải entity

Danh sách, ô tìm kiếm, báo cáo đều hợp. Hibernate không theo dõi thay đổi trên projection, nên muốn sửa dữ liệu phải tải entity.

## Câu hỏi nối tiếp

- **Dynamic projection là gì?** Method nhận thêm `Class<T> type`, người gọi chọn kiểu trả về lúc chạy.
- **DTO có nhiều constructor thì sao?** Đánh dấu constructor cần dùng bằng `@PersistenceCreator`.
- **Bẫy:** `getAddress().getCity()` trông như chỉ lấy một cột, nhưng thuộc tính lồng phải join nên cả entity `Address` bị kéo về.
