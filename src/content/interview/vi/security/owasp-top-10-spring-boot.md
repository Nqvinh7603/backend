---
title: "OWASP Top 10 gồm những gì, và áp dụng vào dự án Spring Boot ra sao?"
level: mid
access: free
order: 160
tags: [owasp, ssrf, spring-boot]
posts: [tan-cong-web-va-owasp-top-10]
related: [idor-object-level-authorization, sql-injection-prevention-java, xss-vs-csrf-and-csp, csrf-protection-when-to-disable]
---

## Trả lời ngắn

OWASP Top 10 là danh sách các nhóm rủi ro web phổ biến nhất, không phải checklist đầy đủ. Bản hiện hành là **2025** (thay bản 2021): Broken Access Control vẫn đứng đầu, tiếp theo Security Misconfiguration, Software Supply Chain Failures, Cryptographic Failures, Injection, Insecure Design, Authentication Failures, Software or Data Integrity Failures, Security Logging and Alerting Failures và mục mới Mishandling of Exceptional Conditions. Trong Spring Boot, mỗi mục ánh xạ vào một thói quen cụ thể: kiểm ownership, parameterized query, cấu hình Actuator, quét dependency.

## Giải thích sâu

| 2025 (vị trí 2021) | Áp dụng trong Spring Boot |
|---|---|
| A01 Broken Access Control (A01; gộp SSRF, trước là A10) | Deny-by-default, `@PreAuthorize`, kiểm owner trong query (IDOR), kiểm URL do user cung cấp |
| A02 Security Misconfiguration (A05) | Chỉ expose `health`, `info` của Actuator; tắt stack trace trong lỗi; CORS whitelist |
| A03 Software Supply Chain Failures (mở rộng A06 Vulnerable Components) | Dependabot/Renovate, OWASP Dependency-Check, SBOM, pin CI action |
| A04 Cryptographic Failures (A02) | TLS, Argon2/bcrypt, AES-GCM, secret trong Vault/KMS |
| A05 Injection (A03) | `PreparedStatement`, JPA parameter, whitelist `ORDER BY`; XSS nằm ở đây |
| A06 Insecure Design (A04) | Threat modeling, rate limit luồng nhạy cảm (OTP, reset password) |
| A07 Authentication Failures (A07) | MFA, khoá theo số lần sai, session fixation, JWT validation đúng |
| A08 Software or Data Integrity Failures (A08) | Không deserialize dữ liệu không tin cậy; ký artifact |
| A09 Security Logging and Alerting Failures (A09) | Log sự kiện đăng nhập/từ chối quyền, không log token/PII, có alert |
| A10 Mishandling of Exceptional Conditions (mới) | Lỗi thì đóng (fail closed): exception trong bước kiểm quyền không được cho request đi tiếp; handler lỗi chung không lộ chi tiết |

So với 2021: Security Misconfiguration lên #2, thêm Software Supply Chain Failures và Mishandling of Exceptional Conditions; SSRF gộp vào Broken Access Control. Nguồn: [top10.owasp.org/2025](https://top10.owasp.org/2025).

### SSRF

Tính năng "tải ảnh từ URL", webhook do user nhập URL → kẻ tấn công trỏ tới `http://169.254.169.254/` (metadata cloud, lộ IAM credential) hay `http://localhost:8080/actuator`. Phòng: whitelist domain/scheme, resolve DNS rồi chặn IP private/loopback/link-local, kiểm lại sau mỗi redirect (hoặc tắt redirect), chống DNS rebinding bằng cách kết nối đúng IP đã kiểm, chạy fetcher trong mạng egress hạn chế; trên AWS bật IMDSv2.

### DDoS cho API công khai

Không giải ở tầng ứng dụng một mình: CDN/WAF lớp 3–7, rate limit theo IP/API key ở gateway, timeout và bulkhead trong service, autoscale có giới hạn chi phí.

## Mẹo trả lời / Câu hỏi nối tiếp

- Nối tiếp: "Mục nào hay gặp nhất trong dự án thật?" → A01 (IDOR) và A02 (Actuator, CORS, secret trong repo).
- Ý ghi điểm: gắn từng mục với công cụ trong pipeline — SAST, DAST (ZAP), SCA — thay vì chỉ đọc danh sách.
- Nhắc OWASP API Security Top 10 (BOLA, mass assignment) sát với backend REST hơn; app có gọi LLM thì có thêm OWASP Top 10 for LLM Applications (đứng đầu là prompt injection).
- **Hiểu lầm thường gặp:** "Qua hết OWASP Top 10 là an toàn" — nó là mức tối thiểu để nhận thức, không phải tiêu chuẩn kiểm định (dùng ASVS cho việc đó).
