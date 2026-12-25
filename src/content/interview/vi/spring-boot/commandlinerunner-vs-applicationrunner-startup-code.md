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

Cả hai chạy **một lần sau khi context sẵn sàng**, ngay trước khi `SpringApplication.run()` kết thúc. Chỉ khác tham số: `CommandLineRunner` nhận `String...`, `ApplicationRunner` nhận `ApplicationArguments` đã phân tích sẵn.

| | `CommandLineRunner` | `ApplicationRunner` |
|---|---|---|
| Tham số | `String... args` | `ApplicationArguments` |
| Đọc `--mode=fast` | Tự tách chuỗi | `getOptionValues("mode")` |

**3 ý phải nói:**

1. Chạy một lần khi app khởi động xong.
2. Khác nhau ở kiểu tham số.
3. Ném exception thì app khởi động thất bại.

## 1. Viết thế nào?

```java
@Component @Order(1)
class SeedData implements ApplicationRunner {
    public void run(ApplicationArguments args) {
        if (args.containsOption("seed")) { /* nạp dữ liệu mẫu */ }
    }
}
```

Có nhiều runner thì xếp thứ tự bằng `@Order`.

## 2. Khác gì `@PostConstruct`?

| | `@PostConstruct` | Runner |
|---|---|---|
| Chạy khi | Bean đó vừa inject xong | Mọi bean đã sẵn sàng |
| Dùng cho | Khởi tạo bên trong bean | Seed data, warm cache |

## 3. Cần lưu ý gì?

Runner chạy trên **main thread**. Runner chạy lâu thì `ApplicationReadyEvent` tới muộn, app chậm được coi là sẵn sàng nhận traffic.

## Câu hỏi nối tiếp

- **Runner ném exception thì sao?** App khởi động thất bại và thoát.
- **Muốn chạy sau khi app đã sẵn sàng?** Nghe `ApplicationReadyEvent`.
- **Bẫy:** "Runner chạy trước khi Tomcat mở cổng." Web server đã khởi động trong lúc refresh context, trước runner.
