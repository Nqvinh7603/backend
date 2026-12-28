---
title: "OWASP Top 10 gồm những gì, và áp dụng vào dự án Spring Boot ra sao?"
level: mid
access: pro
order: 240
subtopic: web-attacks
tags: [owasp, ssrf, spring-boot]
posts: [tan-cong-web-va-owasp-top-10]
related: [idor-object-level-authorization, sql-injection-prevention-java, xss-vs-csrf-and-csp, csrf-protection-when-to-disable]
quiz:
  question: "Một app Spring Boot mở `/actuator/env` và `/actuator/heapdump` ra internet. Cách xử lý đúng là gì?"
  options:
    - "Giữ nguyên, Actuator mặc định đã che mọi giá trị nhạy cảm"
    - "Đổi base path sang `/manage` để khó đoán hơn"
    - "Chỉ chặn `heapdump`, vì `env` chỉ chứa cấu hình"
    - "Chỉ expose `health`, `info`; phần còn lại sau auth hoặc cổng nội bộ"
  answer: 3
  why: "Heapdump chứa cả secret và token trong bộ nhớ, còn `env` lộ cấu hình: đây là Security Misconfiguration. Đổi path chỉ là che giấu; chỉ mở `health`, `info` ra ngoài."
  wrong:
    - "Heapdump là bản chụp nguyên bộ nhớ, không có gì được che: secret và token đọc ra được hết."
    - "Scanner thử cả những path quen thuộc, và ai tìm ra thì endpoint vẫn mở. Giấu đường dẫn không phải là kiểm quyền."
    - "`env` lộ toàn bộ cấu hình: host nội bộ, tên property, có khi cả secret. Vậy là đủ cho kẻ tấn công dò tiếp."
---

## Trả lời ngắn

OWASP Top 10 xếp hạng mười nhóm rủi ro bảo mật web phổ biến; bản 2025 vẫn để Broken Access Control đứng đầu. Spring Boot cần soát trước kiểm quyền, query và Actuator.

```mermaid
flowchart TD
  C["Viết code"] -->|"ownership, PreparedStatement"| P["Review PR"]
  P -->|"SAST"| B["Build"]
  B -->|"SCA: Dependency-Check, SBOM"| D["Deploy staging"]
  D -->|"DAST: ZAP"| R["Production"]
  R -->|"log, alert"| C
```

**3 ý phải nói:**

1. Kiểm quyền mặc định là từ chối.
2. Actuator chỉ mở `health`, `info`.
3. Query luôn dùng tham số, không nối chuỗi.

## 1. Bốn nhóm rủi ro cần soát trong pull request

Một PR thêm endpoint `GET /invoices/{id}` đã đụng tới hai nhóm: ai được xem hoá đơn, và query có nối chuỗi không. Mã trong bảng theo bản 2025:

| Rủi ro | Việc cần làm trong Spring Boot |
|---|---|
| A01 Broken Access Control | `@PreAuthorize`, kiểm chủ sở hữu trong query |
| A02 Security Misconfiguration | đóng Actuator nhạy cảm, không trả stack trace |
| A03 Software Supply Chain Failures | quét thư viện, khoá phiên bản |
| A05 Injection | `PreparedStatement`, tham số trong JPA |

## 2. `/actuator/heapdump` làm lộ token trong bộ nhớ

Heapdump là bản chụp bộ nhớ của JVM nên đọc ra được token, mật khẩu. `/actuator/env` lộ tên cấu hình, và cả giá trị nếu bật `show-values` (từ Boot 3 mặc định che). Lỗi thường do `include: "*"` thêm lúc debug. Hãy khai rõ:

```yaml
management.endpoints.web.exposure.include: health,info
```

Đổi đường dẫn `/actuator` không đủ, vì ai tìm ra vẫn gọi được.

## 3. Chặn SSRF khi server tải URL do user nhập

Tính năng lấy ảnh từ link có thể bị trỏ vào `http://169.254.169.254`, nơi máy ảo cloud lấy credential tạm. Chỉ cho phép domain định trước, chặn IP nội bộ sau khi phân giải DNS, không tự theo redirect. Bản 2025 gộp SSRF vào nhóm A01.

## Câu hỏi nối tiếp

- **Bản 2025 có gì mới?** Software Supply Chain Failures, mở rộng từ mục thư viện lỗi thời, và Mishandling of Exceptional Conditions: kiểm quyền gặp lỗi thì phải từ chối.
- **Log cần chú ý gì?** Không ghi token, mật khẩu, dữ liệu cá nhân.
- **Bẫy:** Soát đủ mười mục rồi coi app là an toàn. Lỗi nghiệp vụ như dùng một coupon hai lần vẫn phải tự tìm.
