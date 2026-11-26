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

Entity là mô hình lưu trữ, còn response là hợp đồng API; buộc chúng làm một khiến API vỡ mỗi khi đổi schema, dễ lộ field nhạy cảm như `passwordHash`, và gây lỗi lazy loading hay vòng lặp JSON. Dùng DTO (thường là Java `record`) ở biên controller, map trong service. Controller lo HTTP, service lo nghiệp vụ và transaction, repository lo truy cập dữ liệu.

## Giải thích sâu

### Các vấn đề cụ thể
- **Lộ dữ liệu**: Jackson serialize mọi getter — `passwordHash`, `deletedAt`, field nội bộ ra ngoài. Ngược chiều, nhận entity làm request body mở đường cho mass assignment (client gửi `"role":"ADMIN"`).
- **Lazy loading**: serialize quan hệ `LAZY` ngoài transaction gây `LazyInitializationException`, hoặc nếu bật Open Session In View thì phát sinh N+1 query ngầm.
- **Vòng lặp**: quan hệ hai chiều `Order ↔ Customer` serialize vô hạn.
- **Ghép chặt**: đổi tên cột hay tách bảng làm vỡ client; không thể tiến hoá schema độc lập với API.

### Mẫu chuẩn
```java
public record UserResponse(Long id, String email, String displayName) {
    static UserResponse from(User u) {
        return new UserResponse(u.getId(), u.getEmail(), u.getDisplayName());
    }
}

@GetMapping("/users/{id}")
UserResponse get(@PathVariable Long id) {
    return userService.getById(id); // service trả DTO, map trong transaction
}
```
Map trong service (bên trong transaction) để truy cập quan hệ lazy an toàn; với danh sách lớn dùng projection/`select new` để chỉ lấy cột cần. MapStruct hữu ích khi có nhiều DTO.

### Trách nhiệm từng lớp
| Lớp | Việc | Không nên |
|---|---|---|
| Controller | Parse request, validate, status code | Nghiệp vụ, `@Transactional` |
| Service | Nghiệp vụ, transaction, map DTO | Biết về `HttpServletRequest` |
| Repository | Query | Logic nghiệp vụ |

## Mẹo trả lời / Câu hỏi nối tiếp

- Nêu riêng request DTO và response DTO: create, update, response thường khác nhau.
- Hỏi tiếp: DTO có làm code dài dòng không? Có, nhưng `record` + MapStruct giảm đáng kể, và đổi lại API ổn định.
- Senior: tắt `spring.jpa.open-in-view` để lộ sớm lỗi lazy loading thay vì N+1 ngầm trên production.
- **Hiểu lầm thường gặp:** chỉ cần `@JsonIgnore` trên entity là đủ. Nó chữa triệu chứng, nhưng API vẫn ghép chặt với schema và mỗi endpoint không thể có hình dạng riêng.
