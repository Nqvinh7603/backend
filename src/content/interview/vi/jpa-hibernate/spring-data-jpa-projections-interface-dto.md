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

Projection cho repository trả về **một phần dữ liệu** thay vì cả entity. Interface projection: khai báo getter, Spring tạo proxy. DTO projection: một class hoặc record nhận dữ liệu qua constructor.

| | Interface | DTO / record |
|---|---|---|
| Khai báo | Getter | Constructor |
| Proxy | Có | Không |
| Projection lồng nhau | Có | Không |

**3 ý phải nói:**

1. Chỉ lấy cột cần dùng.
2. Closed projection mới được tối ưu query.
3. Record là DTO projection gọn nhất.

## 1. Code trông thế nào?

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

## 2. Closed và open projection khác gì?

- **Closed:** mọi getter khớp một thuộc tính của entity. Spring Data biết cần cột nào nên tối ưu được query.
- **Open:** có getter dùng `@Value` với SpEL để tính giá trị mới. Không tối ưu được.

## 3. Khi nào dùng?

Cho API chỉ đọc: danh sách, ô tìm kiếm, báo cáo. Cần sửa dữ liệu thì tải entity.

## Câu hỏi nối tiếp

- **Dynamic projection là gì?** Method nhận thêm `Class<T> type`, người gọi chọn kiểu trả về lúc chạy.
- **DTO có nhiều constructor thì sao?** Đánh dấu constructor cần dùng bằng `@PersistenceCreator`.
- **Bẫy:** "Projection lồng nhau cũng chỉ lấy vài cột." Thuộc tính lồng cần join sẽ kéo cả entity con về.
