---
title: "Vì sao nên dùng constructor injection? Spring xử lý circular dependency thế nào?"
level: mid
access: free
order: 30
tags: [di, constructor-injection, circular-dependency]
posts: [ioc-va-dependency-injection]
related: [ioc-vs-dependency-injection-spring, spring-multiple-beans-qualifier-primary, spring-bean-lifecycle-beanpostprocessor]
---

## Trả lời ngắn

Constructor injection cho phép field `final`, object luôn ở trạng thái hợp lệ ngay khi tạo, dependency hiển thị rõ và test được bằng `new` mà không cần Spring. Với circular dependency qua constructor, Spring không thể tạo bean nào trước nên báo lỗi ngay khi khởi động. Từ Spring Boot 2.6, circular dependency bị cấm mặc định kể cả với field/setter injection; cách đúng là tách thiết kế, không phải bật lại cờ cho phép.

## Giải thích sâu

So sánh nhanh:

| Kiểu | Ưu | Nhược |
|---|---|---|
| Constructor | `final`, bất biến, bắt buộc đủ dependency, dễ test | Constructor dài khi class quá nhiều trách nhiệm (đó là tín hiệu tốt) |
| Setter | Dependency tuỳ chọn | Object có thể ở trạng thái nửa vời |
| Field `@Autowired` | Ngắn | Không `final`, phải dùng reflection để test, giấu dependency |

Với field/setter injection, trước đây Spring gỡ vòng tròn A → B → A bằng cache 3 tầng: tạo instance A thô, đưa một `ObjectFactory` của A vào "early singleton" cache, khi B cần A thì lấy tham chiếu sớm này (có thể đã bọc proxy). Cơ chế này không áp dụng được cho constructor vì A chưa tồn tại khi đang chờ B.

Khi gặp `BeanCurrentlyInCreationException`, thứ tự ưu tiên xử lý:

1. Tách phần logic dùng chung ra service thứ ba mà cả A và B cùng phụ thuộc.
2. Đảo chiều bằng event (`ApplicationEventPublisher`) nếu B chỉ cần "báo" cho A.
3. Tạm thời dùng `@Lazy` trên tham số constructor (inject proxy trễ) hoặc `ObjectProvider<A>`.

`spring.main.allow-circular-references=true` chỉ nên dùng khi migrate, kèm kế hoạch gỡ.

## Mẹo trả lời / Câu hỏi nối tiếp

- Với một constructor duy nhất, không cần `@Autowired`; dùng Lombok `@RequiredArgsConstructor` cho gọn.
- Nối tiếp: `@Lazy` hoạt động ra sao (inject proxy, tạo bean thật ở lần gọi đầu).
- Ý ghi điểm Senior: vòng tròn dependency thường là dấu hiệu ranh giới module sai; nhắc tới kiểm tra tự động bằng ArchUnit.
- **Hiểu lầm thường gặp:** "Spring tự giải quyết circular dependency nên không sao". Spring Boot hiện đại cố tình chặn nó vì nó che giấu thiết kế xấu.
