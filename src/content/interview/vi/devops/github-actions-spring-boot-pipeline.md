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

Mỗi push chạy build và test với cache Maven, rồi build image đúng một lần, tag bằng git SHA. Staging và production dùng cùng image đó, production phải có người duyệt qua environment.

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

## 1. Tag image bằng git SHA

22 giờ production báo lỗi, việc đầu tiên là xem nó đang chạy commit nào. Tag `order:latest` bị ghi đè sau mỗi lần build nên không cho biết, và cũng không còn tag cũ để lùi về. Tag bằng `github.sha` thì có cả hai:

```yaml
- uses: actions/checkout@v5
- uses: actions/setup-java@v5
  with: { distribution: temurin, java-version: "25", cache: maven }  # cache ~/.m2
- run: ./mvnw -B verify                          # unit + Testcontainers
- run: docker build -t ghcr.io/shop/order:${{ github.sha }} .
- run: docker push ghcr.io/shop/order:${{ github.sha }}
```

Dòng push cần `docker login` vào GHCR trước và quyền `packages: write`. Chỉ nên đẩy image khi push vào `main`, vì trong PR `github.sha` là commit merge tạm, không nằm trên `main`.

## 2. Deploy production bằng image của staging

Job `deploy-prod` khai `needs: deploy-staging` và `environment: production`. Environment này giữ secret riêng và danh sách người duyệt. Có người bấm duyệt thì job đổi tag trong manifest sang SHA vừa chạy ở staging, không build gì thêm.

Đặt thêm `concurrency: deploy-prod` để hai lần deploy không chạy chồng nhau.

## 3. Giới hạn quyền bằng OIDC và `permissions`

Access key AWS lưu trong secret mà lộ thì người khác dùng được tới khi bạn thu hồi. Đăng nhập bằng OIDC (`permissions: id-token: write`) thì mỗi lần chạy chỉ nhận credential ngắn hạn. `permissions` mặc định để `contents: read`, job nào cần thêm thì khai ở job đó.

Action bên thứ ba nên ghim theo commit SHA, vì tag có thể bị trỏ sang code khác.

## Câu hỏi nối tiếp

- **PR từ fork có đọc được secret?** Không. Đừng đổi sang `pull_request_target` để lách, code lạ có thể lấy được secret.
- **Build chậm vì Docker?** Dùng cache layer của Buildx (`cache-from: type=gha`).
- **Bẫy:** Build lại từ cùng commit cho production vẫn có thể ra image khác, vì base image hay thư viện đã đổi. Bản đó chưa ai test.
