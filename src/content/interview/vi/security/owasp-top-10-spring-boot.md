---
title: "OWASP Top 10 gồm những gì, và áp dụng vào dự án Spring Boot ra sao?"
level: mid
access: free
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
---

## Trả lời ngắn

**OWASP Top 10** là danh sách **nhóm rủi ro web phổ biến nhất**, không phải checklist đầy đủ; bản hiện hành là **2025**, **Broken Access Control** vẫn đứng đầu. Trong Spring Boot, mỗi mục gắn với **một thói quen code** và **một công cụ trong pipeline**.

```mermaid
flowchart TD
  C["Viết code"] -->|"ownership, PreparedStatement"| P["Review PR"]
  P -->|"SAST"| B["Build"]
  B -->|"SCA: Dependency-Check, SBOM"| D["Deploy staging"]
  D -->|"DAST: ZAP"| R["Production"]
  R -->|"log, alert"| C
```

**3 ý phải nói:**

1. **A01 Broken Access Control** đứng đầu cả 2021 lẫn 2025 và **gộp luôn SSRF**: deny-by-default, `@PreAuthorize`, kiểm owner trong query.
2. Mới ở 2025: **Software Supply Chain Failures** (A03) và **Mishandling of Exceptional Conditions** (A10, **fail closed**).
3. Thói quen Spring: Actuator chỉ mở `health`, `info`; **parameterized query**; Argon2/bcrypt; **không log token/PII**.

## 1. Mười mục và cách áp dụng?

| 2025 (vị trí 2021) | Áp dụng trong Spring Boot |
|---|---|
| A01 Broken Access Control (A01; gộp SSRF, trước là A10) | Deny-by-default, `@PreAuthorize`, kiểm owner trong query (IDOR), kiểm URL do user cung cấp |
| A02 Security Misconfiguration (A05) | Actuator chỉ `health`, `info`; tắt stack trace; CORS whitelist |
| A03 Software Supply Chain Failures (mở rộng A06) | Dependabot/Renovate, OWASP Dependency-Check, SBOM, pin CI action |
| A04 Cryptographic Failures (A02) | TLS, Argon2/bcrypt, AES-GCM, secret trong Vault/KMS |
| A05 Injection (A03) | `PreparedStatement`, JPA parameter, whitelist `ORDER BY`; XSS nằm ở đây |
| A06 Insecure Design (A04) | Threat modeling, rate limit luồng nhạy cảm (OTP, reset password) |
| A07 Authentication Failures (A07) | MFA, khoá theo số lần sai, session fixation, verify JWT đúng |
| A08 Software or Data Integrity Failures (A08) | Không deserialize dữ liệu không tin cậy; ký artifact |
| A09 Security Logging and Alerting Failures (A09) | Log đăng nhập/từ chối quyền, không log token/PII, có alert |
| A10 Mishandling of Exceptional Conditions (mới) | Fail closed: exception khi kiểm quyền không cho request đi tiếp; handler lỗi không lộ chi tiết |

So với 2021: Misconfiguration lên #2, thêm Supply Chain và Exceptional Conditions; SSRF gộp vào Broken Access Control. Nguồn: [top10.owasp.org/2025](https://top10.owasp.org/2025).

## 2. Chống SSRF thế nào?

Tính năng "tải ảnh từ URL" hay webhook do user nhập URL → kẻ tấn công trỏ tới `http://169.254.169.254/` (metadata cloud, lộ IAM credential) hay `http://localhost:8080/actuator`.

- **Whitelist** domain/scheme.
- **Resolve DNS rồi chặn IP** private/loopback/link-local; kiểm lại sau mỗi redirect (hoặc tắt redirect).
- **Chống DNS rebinding**: kết nối đúng IP đã kiểm.
- **Mạng egress hạn chế** cho fetcher; trên AWS bật **IMDSv2**.

## Câu hỏi nối tiếp

- **Mục nào hay gặp nhất trong dự án thật?** A01 (IDOR) và A02 (Actuator, CORS, secret trong repo).
- **DDoS cho API công khai?** Không giải ở tầng app một mình: CDN/WAF lớp 3–7, rate limit ở gateway, timeout và bulkhead, autoscale có giới hạn chi phí.
- **Có danh sách sát backend hơn?** OWASP API Security Top 10 (BOLA, mass assignment); app gọi LLM thì có OWASP Top 10 for LLM Applications (đứng đầu là prompt injection).
- **Bẫy:** "Qua hết OWASP Top 10 là an toàn." Nó là mức tối thiểu để nhận thức; kiểm định thì dùng ASVS.
