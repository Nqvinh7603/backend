---
status: hidden
title: "Viết pipeline GitHub Actions cho Spring Boot thế nào: cache Maven, tag image theo git SHA, promote cùng image lên production?"
level: mid
access: pro
order: 950
subtopic: delivery
tags: [ci-cd, github-actions, docker, spring-boot]
posts: [ci-cd-pipeline-cho-backend, gitops-va-argo-cd]
related: [ci-cd-pipeline-stages-spring-boot, ci-required-checks-block-merge, gitops-argocd-vs-push-deploy]
quiz:
  question: "Pipeline build image `order:latest` rồi deploy cả staging lẫn production. Vấn đề lớn nhất là gì?"
  options:
    - "Tag `latest` làm image nặng hơn tag theo phiên bản"
    - "Không biết production đang chạy commit nào, và rollback không có tag cũ để quay về"
    - "GitHub Actions không cho push tag `latest` lên registry"
    - "Kubernetes không kéo được image có tag `latest`"
  answer: 1
  why: "`latest` bị ghi đè mỗi lần build, nên không truy được commit và không rollback chính xác. Tag theo git SHA (hoặc ghim digest) mới cho biết chính xác cái đang chạy."
  wrong:
    - "Tag chỉ là cái tên trỏ tới image. Dung lượng image không đổi theo tag."
    - "GitHub Actions push tag nào cũng được, kể cả `latest`, và registry cũng không cấm."
    - "Kubernetes kéo `latest` bình thường. Với tag này mặc định còn là `imagePullPolicy: Always`."
---

## Trả lời ngắn

Mỗi push: **build + test** với cache Maven, rồi build image **một lần**, tag bằng **git SHA**. Staging và production dùng **đúng image đó**, production qua **environment có người duyệt**.

```mermaid
flowchart TD
  P["push / PR"] --> T["mvn verify<br/>cache ~/.m2"]
  T --> I["Build image<br/>tag = git SHA"]
  I --> S["Deploy staging"]
  S -->|"duyệt ở environment"| PR["Production<br/>cùng image"]
```

**3 ý phải nói:**

1. Tag bằng git SHA, không dùng `latest`.
2. Build một lần, promote cùng image.
3. Cloud login bằng OIDC, không lưu key.

## 1. Job build và test viết thế nào?

Giống in mã vạch lên từng hộp hàng: nhìn mã là biết lô nào, ngày nào.

```yaml
- uses: actions/checkout@v5
- uses: actions/setup-java@v5
  with: { distribution: temurin, java-version: "25", cache: maven }  # cache ~/.m2
- run: ./mvnw -B verify                          # unit + Testcontainers
- run: docker build -t ghcr.io/shop/order:${{ github.sha }} .
- run: docker push ghcr.io/shop/order:${{ github.sha }}
```

## 2. Promote lên production thế nào?

- Job `deploy-prod` có `needs: deploy-staging` và `environment: production` (cần người duyệt, secret riêng).
- Không build lại: chỉ đổi tag image trong manifest sang SHA đã chạy ở staging.
- `concurrency: deploy-prod` để hai lần deploy không chạy chồng nhau.

## 3. Giữ pipeline an toàn thế nào?

- Đăng nhập AWS, GCP bằng **OIDC** (`permissions: id-token: write`), không lưu access key.
- Ghim action bên thứ ba theo **commit SHA**, không theo tag dễ bị đổi.
- `permissions` tối thiểu: mặc định `contents: read`.

## Câu hỏi nối tiếp

- **PR từ fork có đọc được secret?** Không; đừng đổi sang `pull_request_target` để "sửa".
- **Build chậm vì Docker?** Dùng cache layer của Buildx (`cache-from: type=gha`).
- **Bẫy:** "Build lại image từ cùng commit cho production cũng vậy." Base image, thư viện có thể đã đổi; image khác thứ đã test.
