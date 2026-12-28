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

SAST đọc source tìm lỗi code, SCA tìm thư viện có CVE, Trivy quét image. SBOM là danh sách mọi thành phần trong image.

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

## 1. Trivy trả exit code 1 để dừng pipeline

Image `shop-api` vừa build xong, OpenSSL trong base image có lỗ hổng CRITICAL đã có bản vá. Lệnh quét bên dưới trả exit code 1, job dừng và image không được deploy.

```yaml
- name: Scan image
  run: |
    trivy image --severity CRITICAL,HIGH --ignore-unfixed \
      --exit-code 1 registry.example.com/shop-api:${GITHUB_SHA}
- name: SBOM
  run: trivy image --format cyclonedx -o sbom.json registry.example.com/shop-api:${GITHUB_SHA}
```

Cách sửa là nâng base image rồi build lại. Lệnh thứ hai xuất SBOM, lưu cùng bản phát hành.

## 2. Chỉ chặn CRITICAL và HIGH đã có bản vá

`--ignore-unfixed` bỏ qua lỗ hổng chưa có bản vá, vì chặn build thì dev cũng chưa sửa được. Các lỗi này vẫn cần báo cáo và hạn xem lại.

Lỗ hổng app không dùng tới thì ghi vào `.trivyignore` kèm lý do. Base image nhỏ như distroless ít gói nên cũng ít cảnh báo.

## 3. CVE mới xuất hiện sau khi đã deploy

Image sạch lúc build có thể dính CVE công bố tuần sau. Mỗi ngày hãy quét lại SBOM của các bản đang chạy, sẽ biết service nào chứa thư viện lỗi.

## Câu hỏi nối tiếp

- **SAST khác DAST thế nào?** SAST đọc source, chạy được trong PR. DAST gửi request vào app đang chạy, nên cần staging.
- **CI cần quyền lên cloud?** Dùng OIDC thay key dài hạn; xem [Terraform trong CI với OIDC](https://steelreed.com/interview/devops/terraform-ci-plan-apply-oidc/).
- **Bẫy:** Bật mọi công cụ ở chế độ chặn ngay ngày đầu. Pipeline đỏ suốt vì lỗi cũ, rồi team tắt luôn cả bộ quét.
