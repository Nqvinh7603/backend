---
title: "CommandLineRunner và ApplicationRunner khác nhau thế nào? Chạy code lúc khởi động ra sao?"
level: junior
access: pro
order: 240
subtopic: boot-config
tags: [commandlinerunner, applicationrunner, startup]
posts: [spring-boot-auto-configuration-va-vong-doi]
related: [spring-boot-context-refreshed-vs-application-ready, springbootapplication-and-starters]
quiz:
  question: "App chạy bằng `java -jar app.jar --mode=fast`. Cách nào lấy giá trị `fast` mà không phải tự tách chuỗi?"
  options:
    - "`CommandLineRunner`, đọc `args[0]`"
    - "`ApplicationRunner`, gọi `args.getOptionValues(\"mode\")`"
    - "`@PostConstruct`, đọc tham số của method"
    - "Không có cách nào, phải tự viết parser"
  answer: 1
  why: "`ApplicationRunner` nhận `ApplicationArguments`, đã tách sẵn option dạng `--key=value`. `CommandLineRunner` chỉ nhận mảng chuỗi thô."
  wrong:
    - "`args[0]` là nguyên chuỗi `--mode=fast`; bạn vẫn phải tự tách lấy giá trị."
    - "Method `@PostConstruct` không nhận tham số, và nó chạy khi bean vừa tạo xong chứ không phải lúc app sẵn sàng."
    - "`ApplicationArguments` đã phân tích sẵn option, không cần viết parser."
---

## Trả lời ngắn

Cả hai chạy một lần khi context đã sẵn sàng, trước khi `SpringApplication.run()` kết thúc. Chúng chỉ khác kiểu tham số nhận vào.

| | `CommandLineRunner` | `ApplicationRunner` |
|---|---|---|
| Tham số | `String... args` | `ApplicationArguments` |
| Đọc `--mode=fast` | Tự tách chuỗi | `getOptionValues("mode")` |

**3 ý phải nói:**

1. Chạy một lần khi app khởi động xong.
2. Khác nhau ở kiểu tham số.
3. Ném exception thì app khởi động thất bại.

## 1. Nạp dữ liệu mẫu bằng `java -jar app.jar --seed`

```java
@Component @Order(1)
class SeedData implements ApplicationRunner {
    public void run(ApplicationArguments args) {
        if (args.containsOption("seed")) { /* nạp dữ liệu mẫu */ }
    }
}
```

Có cờ `--seed` thì nạp, không có thì bỏ qua. `CommandLineRunner` cũng làm được, nhưng bạn cầm mảng chuỗi thô và phải tự dò `"--seed"` trong đó. Vì vậy cứ cần đọc option là chọn `ApplicationRunner`; không đọc tham số nào thì dùng cái nào cũng được. Có nhiều runner thì `@Order` số nhỏ chạy trước.

## 2. `@PostConstruct` chạy khi các bean khác có thể chưa sẵn sàng

`@PostConstruct` chạy ngay khi riêng bean đó vừa inject xong, lúc nhiều bean khác có thể chưa được tạo. Nó hợp với việc nội bộ của bean, như kiểm một giá trị cấu hình. Seed data hay warm cache đụng tới nhiều bean thì để runner, khi mọi singleton đã sẵn sàng.

## 3. Runner mất 40 giây thì app sẵn sàng muộn 40 giây

Runner chạy trên main thread, và `ApplicationReadyEvent` chỉ phát sau khi runner cuối cùng xong. Readiness của Actuator cũng chờ tới lúc đó mới báo nhận traffic. Việc nào lâu mà app không cần để phục vụ request thì đẩy sang thread khác.

## Câu hỏi nối tiếp

- **Runner ném exception thì sao?** App khởi động thất bại và thoát.
- **Muốn chạy sau khi app đã sẵn sàng?** Nghe `ApplicationReadyEvent`.
- **Bẫy:** Tưởng runner chạy xong Tomcat mới mở cổng. Cổng đã mở từ lúc refresh context, nên request có thể tới khi cache còn trống.
