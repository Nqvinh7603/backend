---
title: "Vì sao không nên trả entity JPA trực tiếp từ controller?"
level: junior
access: free
order: 70
tags: [dto, jpa, spring, layering]
posts: [dto-response-va-validation-rest-spring, thiet-ke-rest-api-spring-boot, pet-project-api-va-trien-khai]
related: [put-vs-patch-rest-api, bean-validation-request-dto, rest-api-versioning-breaking-changes]
---

## Trả lời ngắn

**Entity** là mô hình lưu trữ, **response** là hợp đồng API; gộp làm một thì API **vỡ mỗi khi đổi schema**, dễ **lộ field nhạy cảm** như `passwordHash`, và gây lỗi lazy loading hay vòng lặp JSON. Dùng **DTO** (thường là Java `record`) ở biên controller, map trong service. Controller lo HTTP, service lo nghiệp vụ và transaction, repository lo truy cập dữ liệu.

## 1. Trả entity gây vấn đề gì?

- **Lộ dữ liệu**: Jackson serialize mọi getter: `passwordHash`, `deletedAt`, field nội bộ.
- **Mass assignment**: nhận entity làm request body thì client gửi được `"role":"ADMIN"`.
- **Lazy loading**: quan hệ `LAZY` ngoài transaction ném `LazyInitializationException`; bật Open Session In View thì thành N+1 ngầm.
- **Vòng lặp**: quan hệ hai chiều `Order ↔ Customer` serialize vô hạn.
- **Ghép chặt**: đổi tên cột hay tách bảng làm vỡ client.

## 2. Mẫu chuẩn viết thế nào?

```java
public record UserResponse(Long id, String email, String displayName) {
    static UserResponse from(User u) {
        return new UserResponse(u.getId(), u.getEmail(), u.getDisplayName());
    }
}

@GetMapping("/users/{id}")
UserResponse get(@PathVariable Long id) {
    return userService.getById(id);   // service trả DTO, map trong transaction
}
```

Map **trong service** (bên trong transaction) để truy cập quan hệ lazy an toàn; danh sách lớn dùng projection/`select new` chỉ lấy cột cần. MapStruct giúp khi có nhiều DTO.

## 3. Mỗi lớp làm gì?

| Lớp | Việc | Không nên |
|---|---|---|
| Controller | Parse request, validate, status code | Nghiệp vụ, `@Transactional` |
| Service | Nghiệp vụ, transaction, map DTO | Biết về `HttpServletRequest` |
| Repository | Query | Logic nghiệp vụ |

## Tóm tắt

- Entity là lưu trữ, DTO là hợp đồng API.
- Trả entity: lộ dữ liệu, lazy loading, vòng lặp, ghép chặt.
- Request DTO và response DTO riêng.
- Map trong service, bên trong transaction.

## Câu hỏi nối tiếp

- **DTO có làm code dài?** Có, nhưng `record` + MapStruct giảm đáng kể, đổi lại API ổn định.
- **Request và response có dùng chung DTO?** Không nên: create, update, response thường khác nhau.
- **Phát hiện lỗi lazy loading sớm?** Tắt `spring.jpa.open-in-view` để lỗi lộ ngay thay vì N+1 ngầm trên production.
- **Bẫy:** "`@JsonIgnore` trên entity là đủ." Chữa triệu chứng; API vẫn ghép chặt với schema, mỗi endpoint không thể có hình dạng riêng.
