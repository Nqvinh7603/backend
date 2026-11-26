---
title: "@Component, @Service, @Repository và @Bean khác nhau thế nào? @Configuration khác gì @Component?"
level: junior
access: free
order: 20
tags: [bean, annotation, configuration]
posts: [ioc-va-dependency-injection]
related: [ioc-vs-dependency-injection-spring, spring-jdk-dynamic-proxy-vs-cglib, spring-multiple-beans-qualifier-primary]
---

## Trả lời ngắn

`@Service`, `@Repository`, `@Controller` đều là `@Component` được đánh dấu thêm vai trò; component scan sẽ tự tạo bean từ class đó. Riêng `@Repository` còn bật việc dịch exception của persistence sang `DataAccessException`. `@Bean` đặt trên method trong class cấu hình, dùng khi bạn không sửa được class (thư viện bên thứ ba) hoặc cần logic khởi tạo tuỳ biến. `@Configuration` khác `@Component` ở chỗ nó được CGLIB proxy để các lời gọi giữa method `@Bean` trả về đúng singleton.

## Giải thích sâu

| | Đặt ở đâu | Dùng khi |
|---|---|---|
| `@Component`/`@Service`/`@Repository` | Trên class | Class của bạn, khởi tạo đơn giản |
| `@Bean` | Trên method | Class bên ngoài (`ObjectMapper`, `RestClient`), cần tham số cấu hình, chọn implementation theo điều kiện |

Điểm tinh tế là `@Configuration` (mặc định `proxyBeanMethods = true`):

```java
@Configuration
class AppConfig {
    @Bean DataSource dataSource() { return new HikariDataSource(); }
    @Bean JdbcTemplate jdbc() { return new JdbcTemplate(dataSource()); }
}
```

Vì class bị CGLIB subclass, lời gọi `dataSource()` bên trong `jdbc()` bị chặn và trả về bean singleton đã có. Nếu đổi thành `@Component` (chế độ "lite"), `dataSource()` chỉ là lời gọi Java thường và tạo thêm một pool thứ hai, ngoài sự quản lý của container.

Spring Boot auto-configuration dùng `@Configuration(proxyBeanMethods = false)` để khởi động nhanh hơn và hợp với native image; khi đó nên inject dependency qua tham số method `@Bean` thay vì gọi method khác.

## Mẹo trả lời / Câu hỏi nối tiếp

- Nối tiếp: vì sao class `@Configuration` không được `final` (CGLIB cần subclass).
- Ý ghi điểm: trong lite mode, viết `@Bean JdbcTemplate jdbc(DataSource ds)` để vẫn đúng singleton.
- `@Repository` kích hoạt `PersistenceExceptionTranslationPostProcessor`; với Spring Data JPA thì interface repository đã có sẵn.
- **Hiểu lầm thường gặp:** "@Service có thêm tính năng transaction". Không, `@Service` chỉ là nhãn ngữ nghĩa; transaction đến từ `@Transactional`.
