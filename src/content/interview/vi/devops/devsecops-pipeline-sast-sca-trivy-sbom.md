---
title: "Đưa bảo mật vào pipeline CI thế nào: SAST, quét thư viện, quét image bằng Trivy và SBOM?"
level: mid
access: pro
order: 980
subtopic: delivery
tier: extended
tags: [devsecops, ci-cd, trivy, sbom, supply-chain, security]
posts: [ci-cd-pipeline-cho-backend]
related: [github-actions-pin-commit-sha, secret-committed-to-repo, dockerfile-spring-boot-best-practices]
quiz:
  question: "Trivy báo 1 lỗ hổng CRITICAL trong OpenSSL của base image, đã có bản vá. Pipeline nên làm gì?"
  options:
    - "Bỏ qua, lỗi ở base image không phải code của mình"
    - "Tắt Trivy để pipeline xanh"
    - "Fail build, cập nhật base image rồi build lại"
    - "Chỉ ghi log, cuối năm xử lý"
  answer: 2
  why: "Lỗ hổng trong base image vẫn chạy trong production của bạn. Chặn build với CRITICAL, HIGH đã có bản vá (`--ignore-unfixed`); lỗi chưa có bản vá thì ghi nhận kèm hạn xử lý."
  wrong:
    - "Base image nằm trong image bạn ship, nên lỗ hổng của nó chạy trong production của bạn."
    - "Pipeline xanh nhưng lỗ hổng vẫn nằm trong image. Chỉ là không còn ai nhìn thấy nó."
    - "Đã có bản vá thì sửa chỉ là nâng base image. Để tới cuối năm là để ngỏ lỗ hổng CRITICAL nhiều tháng."
---

## Trả lời ngắn

**SAST** đọc source tìm lỗi code, **SCA** tìm thư viện có CVE, **Trivy** quét lỗ hổng trong image. **SBOM** là danh sách mọi thành phần trong image.

| Bước | Công cụ ví dụ | Chạy lúc |
|---|---|---|
| Secret scan | gitleaks, push protection | mỗi commit |
| SAST | Semgrep, CodeQL, SonarQube | mỗi PR |
| SCA | Dependabot, Trivy fs | mỗi PR, hằng ngày |
| Quét image | Trivy, Grype | sau khi build image |
| DAST | OWASP ZAP | trên staging |
| SBOM, ký image | Syft, Trivy, Cosign | lúc phát hành |

**3 ý phải nói:**

1. Quét sớm, ngay trong PR.
2. Chặn theo mức độ, không chặn tất cả.
3. SBOM để biết ngay mình có dính CVE mới không.

## 1. Trivy trong pipeline

Như soi hành lý ở sân bay: soi trước khi lên máy bay, không đợi bay rồi mới soi.

```yaml
- name: Scan image
  run: |
    trivy image --severity CRITICAL,HIGH --ignore-unfixed \
      --exit-code 1 registry.example.com/shop-api:${GITHUB_SHA}
- name: SBOM
  run: trivy image --format cyclonedx -o sbom.json registry.example.com/shop-api:${GITHUB_SHA}
```

## 2. Giữ pipeline dùng được

- Chặn CRITICAL, HIGH đã có bản vá; còn lại chỉ báo cáo.
- Lỗ hổng không ảnh hưởng: ghi vào `.trivyignore` kèm lý do và hạn xem lại.
- Base image nhỏ (distroless, chiseled) ít gói, ít lỗ hổng.

## Câu hỏi nối tiếp

- **CVE mới ra khi image đã chạy?** Quét lại SBOM hằng ngày, không chỉ lúc build.
- **CI cần quyền lên cloud?** Dùng OIDC thay key dài hạn; xem [Terraform trong CI với OIDC](https://steelreed.com/interview/devops/terraform-ci-plan-apply-oidc/).
- **Bẫy:** bật mọi công cụ ở chế độ chặn tất cả: pipeline đỏ suốt, team tắt luôn cả bộ quét.
