---
status: hidden
title: "GitLab CI cho Spring Boot: từ commit tới production"
description: "Dựng pipeline GitLab CI cho service Spring Boot: stage test, build image và deploy; GitLab Runner và executor; biến protected và masked; môi trường staging và production; nút duyệt tay trước production và rollback từ trang Environments."
date: 2026-12-11
area: devops-tooling
level: mid
access: pro
kind: practice
series: backend-advanced
tags: [gitlab-ci, ci-cd, spring-boot, docker, deployment]
---

:::summary
```mermaid
flowchart TD
  C["Push lên nhánh"] --> T["test: mvnw verify"]
  T -->|"chỉ main"| B["build: image tag SHA"]
  B --> S["deploy_staging: tự động"]
  S --> P["deploy_prod: người bấm"]
```

- **`.gitlab-ci.yml`** ở gốc repo: stage chạy lần lượt, job trong một stage chạy song song.
- **GitLab Runner** chạy job; executor `docker` cho build và test, runner riêng có quyền cho deploy.
- Image build **một lần** trên `main`, tag bằng commit SHA; staging và production chạy đúng image đó.
- Secret là biến **protected + masked**; production là **protected environment** với `when: manual`.
- Rollback: trang **Environments**, deploy lại lần chạy trước.

**Đọc tiếp nếu:** team bạn dùng GitLab và đang deploy bằng tay, hoặc pipeline đang build lại image ở mỗi môi trường.
:::

## 1. Vấn đề

Team 5 người, deploy bằng cách SSH vào server và chạy `git pull && ./mvnw package`. Một lần build trên production kéo về bản dependency mới, app lỗi 20 phút. Không ai biết production đang chạy commit nào.

## 2. Ý chính

Pipeline là băng chuyền: mỗi commit đi qua cùng các trạm, theo cùng thứ tự. Thứ lên production là **đúng image đã qua test**, không phải bản build lại. Người chỉ xuất hiện ở một chỗ: bấm nút production.

| Mảnh | Trong GitLab | Việc của nó |
| --- | --- | --- |
| Pipeline | `.gitlab-ci.yml`, `stages`, job | thứ tự các bước |
| Máy chạy | GitLab Runner, executor | nơi job chạy |
| Secret | CI/CD variables: protected, masked | không lộ ra log, không vào nhánh lạ |
| Môi trường | `environment`, protected environment | ai deploy được, đang chạy bản nào |

### 2.1 Job deploy trông thế nào?

- `deploy_staging`: `rules` chỉ chạy trên nhánh mặc định, `environment: staging`, tự động.
- `deploy_prod`: giống hệt nhưng thêm `when: manual` và `environment: production`.
- Cả hai chỉ gọi `./deploy.sh "$IMAGE"` trên máy đích; không build gì.

### 2.2 Chọn executor nào?

| Dùng khi | Không dùng khi |
| --- | --- |
| `docker`: test và build, mỗi job một container sạch | job cần sửa chính máy chạy runner |
| `shell` trên máy đích: deploy lên chính máy đó, chỉ cho nhánh protected | runner nhận job từ mọi nhánh và MR |
| runner GitLab host sẵn: repo trên gitlab.com, không cần vào mạng nội bộ | cần vào DB hay server trong mạng kín |

### 2.3 Chạy thật hay vấp ở đâu?

- **Job build lỗi ở `docker build`**: `docker:dind` cần runner có `privileged = true`. Chỉ cho runner đó chạy nhánh protected; runner privileged mở cho mọi MR có thể bị chiếm cả máy.
- **Pipeline đứng ở "blocked"**: `when: manual` đặt trong `rules` làm job thành bắt buộc (`allow_failure: false`), stage sau và auto-merge phải chờ người bấm. Với cổng production thì đúng ý; chỗ không muốn chặn thì thêm `allow_failure: true`.
- **Rollback báo "manifest unknown"**: chính sách dọn registry đã xoá tag SHA cũ. Giữ tag của vài lần deploy production gần nhất.

## 3. Pipeline mẫu

```yaml
stages: [test, build, deploy]
variables:
  MAVEN_OPTS: "-Dmaven.repo.local=$CI_PROJECT_DIR/.m2/repository"
  IMAGE: "$CI_REGISTRY_IMAGE:$CI_COMMIT_SHORT_SHA"
test:
  stage: test
  image: eclipse-temurin:25-jdk
  cache: { key: maven, paths: [.m2/repository] }
  script: ./mvnw -B verify                        # unit và integration test
  artifacts: { reports: { junit: target/surefire-reports/TEST-*.xml } }
build:
  stage: build
  image: docker:27
  services: [docker:27-dind]
  rules: [{ if: $CI_COMMIT_BRANCH == $CI_DEFAULT_BRANCH }]
  script:
    - echo "$CI_REGISTRY_PASSWORD" | docker login -u "$CI_REGISTRY_USER" --password-stdin "$CI_REGISTRY"
    - docker build -t "$IMAGE" . && docker push "$IMAGE"
# deploy_staging, deploy_prod: như mục 2.1
```

Nền tảng khác: GitHub Actions cùng ý tưởng với `jobs`, `environment` và required reviewers; service Go hay Node.js chỉ đổi lệnh test.

## 4. Làm việc với AI

**Giao cho AI:** viết `.gitlab-ci.yml` từ mô tả các bước, đọc log job đỏ, đề xuất cache.

**Tự kiểm:**

- [ ] Job deploy không có `docker build` hay `mvnw package`; chỉ nhận `$IMAGE` đã build.
- [ ] Mọi job deploy có `rules` giới hạn nhánh và có `environment`.
- [ ] Secret production là biến protected + masked, không viết trong YAML.
- [ ] `echo "$PASS" | docker login --password-stdin`, không truyền mật khẩu qua `-p`.

## 5. Bài tập

### Bài 1: Duyệt job production AI viết

AI mô tả: "deploy nhanh, có nút duyệt, an toàn". Tìm lỗi.

```yaml
deploy_prod:
  stage: deploy
  tags: [prod-shell]
  script:
    - docker build -t app:latest .
    - ssh deploy@api.example.com "docker run -d -p 8080:8080 app:latest"
  rules:
    - when: manual
```

::::deep[Lời giải Bài 1]
- **Build lại** ở production và tag `latest`: chạy thứ chưa từng test, rollback không biết về đâu. Dùng `$IMAGE` (tag SHA) đã build ở `main`.
- `rules: - when: manual` không có `if`: nút deploy production hiện ở **mọi nhánh** và MR. Thêm `if: $CI_COMMIT_BRANCH == $CI_DEFAULT_BRANCH`.
- Thiếu `environment: production`: không có lịch sử deploy, không dùng được protected environment để giới hạn người bấm.
- `-p 8080:8080` publish ra `0.0.0.0`, đi vòng qua firewall; bind `127.0.0.1` và để Nginx đứng trước.
::::

## Tóm tắt

- Stage lần lượt, job song song; pipeline nằm trong repo.
- Build image một lần, tag SHA, deploy đúng image đó.
- Protected + masked cho secret; protected environment cho production.
- `when: manual` kèm `rules` giới hạn nhánh; rollback từ trang Environments.

Đọc thêm: [Deploy Spring Boot lên VPS Linux](/posts/deploy-spring-boot-vps-systemd-nginx).

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| runner | /ˈrʌn.ɚ/ | chương trình chạy job | "Deploy jobs run on a dedicated runner with network access." |
| executor | /ɪɡˈzek.jə.t̬ɚ/ | cách runner chạy job | "We use the Docker executor for builds." |
| protected variable | /prəˈtek.tɪd ˈver.i.ə.bəl/ | biến chỉ vào nhánh protected | "The production key is a protected, masked variable." |
| manual job | /ˈmæn.ju.əl dʒɑːb/ | job chờ người bấm | "Production is a manual job on the default branch." |
| environment | /ɪnˈvaɪ.rən.mənt/ | nơi deploy có lịch sử | "We roll back by redeploying from the Environments page." |

---

Ghi chép tự tổng hợp từ tài liệu chính thức và kinh nghiệm thực tế.
