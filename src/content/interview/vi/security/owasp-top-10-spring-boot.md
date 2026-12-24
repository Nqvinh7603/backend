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

**OWASP Top 10** là danh sách **nhóm rủi ro web phổ biến nhất**; bản **2025** vẫn xếp **Broken Access Control** đứng đầu.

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

## 1. Những mục hay gặp trong Spring Boot?

Giống kiểm tra an toàn nhà: khoá cửa (phân quyền), không để chìa dưới thảm (cấu hình), không mở cửa cho người lạ (SSRF).

| Rủi ro | Thói quen trong Spring Boot |
|---|---|
| Broken Access Control | `@PreAuthorize`, kiểm chủ sở hữu trong query |
| Injection | `PreparedStatement`, tham số trong JPA |
| Security Misconfiguration | tắt Actuator nhạy cảm, không lộ stack trace |
| Software Supply Chain (mới 2025) | quét thư viện, khoá phiên bản |

## 2. Vì sao Actuator nguy hiểm?

`/actuator/heapdump` chứa token, mật khẩu trong bộ nhớ; `/actuator/env` lộ tên cấu hình, và cả giá trị nếu `show-values` bị bật (Boot 3 mặc định che). Chỉ mở `health`, `info` ra ngoài; đổi đường dẫn chỉ là che giấu.

```yaml
management.endpoints.web.exposure.include: health,info
```

## 3. Chống SSRF thế nào?

Server tự gọi URL do user nhập thì kẻ gian trỏ vào địa chỉ nội bộ. Chỉ cho phép danh sách domain cố định, chặn IP nội bộ.

## Câu hỏi nối tiếp

- **Mục nào mới ở bản 2025?** Software Supply Chain Failures và Mishandling of Exceptional Conditions (lỗi thì phải từ chối, không cho qua).
- **Log thì cần chú ý gì?** Không log token, mật khẩu, dữ liệu cá nhân.
- **Bẫy:** "OWASP Top 10 là checklist đủ để an toàn." Nó chỉ là các nhóm rủi ro phổ biến nhất.
