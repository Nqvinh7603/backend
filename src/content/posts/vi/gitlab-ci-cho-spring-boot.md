---
status: hidden
title: "GitLab CI cho Spring Boot: từ commit tới production"
description: "Team 5 người deploy bằng cách SSH vào server rồi build ngay trên đó, một lần kéo phải dependency mới và app lỗi 20 phút. Dựng pipeline GitLab CI để chỉ build image một lần, chạy đúng image đó ở staging và production, và có một người bấm nút cuối."
date: 2026-12-11
area: devops-tooling
level: mid
access: pro
kind: practice
series: backend-advanced
tags: [gitlab-ci, ci-cd, spring-boot, docker, deployment]
---

:::summary
Pipeline tốt cho production chạy đúng cái image đã qua test, không build lại ở đâu nữa. Trên GitLab, việc đó gồm một job test, một job build gắn mã commit, và các job deploy chỉ nhận image đã có sẵn. Nút deploy production chỉ hiện trên nhánh chính, và chỉ những người được phép mới bấm được.
:::

Team có 5 người, deploy bằng cách SSH vào server rồi gõ `git pull && ./mvnw package`. Một lần như thế, Maven trên server kéo về một bản dependency mới hơn bản mọi người vẫn chạy ở máy mình. App lỗi 20 phút. Lúc tìm cách quay lại bản cũ, cả team không biết production đang chạy commit nào.

## Build Docker image một lần rồi deploy qua các môi trường

Lần build trên server và lần build đã test là hai lần khác nhau, dù cùng một commit. Chỉ cần một dependency khai theo khoảng phiên bản hay SNAPSHOT vừa ra bản mới là kết quả đã khác. Cách chắc chắn là build đúng một lần, đóng thành image, gắn mã commit, rồi đưa chính image đó đi qua từng môi trường.

```mermaid
flowchart TD
  C["Push lên nhánh"] --> T["test: mvnw verify"]
  T -->|"chỉ main"| B["build: image tag SHA"]
  B --> S["deploy_staging: tự động"]
  S --> P["deploy_prod: người bấm"]
```

File `.gitlab-ci.yml` ở gốc repo mô tả các bước đó:

```yaml
stages: [test, build, deploy]
variables:
  MAVEN_OPTS: "-Dmaven.repo.local=$CI_PROJECT_DIR/.m2/repository"
  IMAGE: "$CI_REGISTRY_IMAGE:$CI_COMMIT_SHORT_SHA"
test:
  stage: test
  image: eclipse-temurin:25-jdk-noble
  cache: { key: maven, paths: [.m2/repository] }
  script: ./mvnw -B verify                        # unit và integration test
  artifacts: { reports: { junit: [target/surefire-reports/TEST-*.xml, target/failsafe-reports/TEST-*.xml] } }
build:
  stage: build
  image: docker:29
  services: [docker:29-dind]
  rules: [{ if: $CI_COMMIT_BRANCH == $CI_DEFAULT_BRANCH }]
  script:
    - echo "$CI_REGISTRY_PASSWORD" | docker login -u "$CI_REGISTRY_USER" --password-stdin "$CI_REGISTRY"
    - docker build -t "$IMAGE" . && docker push "$IMAGE"
deploy_staging:
  stage: deploy
  tags: [staging-shell]
  environment: staging
  rules: [{ if: $CI_COMMIT_BRANCH == $CI_DEFAULT_BRANCH }]
  script: ./deploy.sh "$IMAGE"
deploy_prod:
  stage: deploy
  needs: [deploy_staging]                         # staging xong mới bấm được
  tags: [prod-shell]
  environment: production
  rules: [{ if: $CI_COMMIT_BRANCH == $CI_DEFAULT_BRANCH, when: manual }]
  script: ./deploy.sh "$IMAGE"
```

Các stage chạy lần lượt. Mọi nhánh đều chạy `test`, còn từ `build` trở đi chỉ chạy trên nhánh chính. Mật khẩu registry đi vào `docker login` qua stdin, vì viết thẳng `-p` thì nó nằm trong danh sách process.

Để ý hai job deploy: không có `docker build`, không có `mvnw`. Chúng chỉ nhận `$IMAGE` và gọi script trên máy đích. Khi duyệt pipeline của người khác, hay do AI viết, đây là chỗ mình nhìn trước tiên.

## Duyệt deploy và rollback production trên GitLab

`when: manual` biến `deploy_prod` thành một cái nút. Ai có quyền chạy pipeline trên nhánh chính cũng bấm được, nên vào phần cài đặt của project, khai `production` là protected environment và chọn ra những người được bấm. Tính năng này cần gói Premium. Ở gói miễn phí thì giới hạn ai được merge vào nhánh chính.

Khoá SSH hay token để ở CI/CD variables và đánh dấu protected, để chỉ nhánh được bảo vệ mới đọc được. Đánh dấu thêm masked để nó không hiện ra trong log.

Dòng `environment` còn cho bạn một trang lịch sử: môi trường nào đang chạy commit nào, ai deploy, lúc mấy giờ. Muốn quay về bản trước thì vào trang Environments, chọn lần deploy trước và bấm rollback. GitLab chạy lại đúng job cũ với image cũ, không build gì. Team ở đầu bài chỉ cần mở trang này là biết production đang chạy commit nào.

## Chọn GitLab Runner cho job build và job deploy

Runner là chương trình nhận job về chạy. Test và build hợp với executor `docker`, mỗi job một container sạch. Deploy lên một máy riêng thì đặt trên chính máy đó một runner kiểu `shell`, gắn tag như `prod-shell`.

Cẩn thận với runner build image. `docker:dind` cần chế độ privileged, tức là job trong đó gần như có quyền trên cả máy. Hãy để những runner như vậy, và runner nằm trên máy production, chỉ nhận job từ nhánh được bảo vệ. Repo trên gitlab.com mà không cần vào mạng nội bộ thì dùng luôn runner có sẵn của họ để khỏi phải tự bảo trì.

## Sửa lỗi pipeline "blocked" và rollback "manifest unknown"

Lỗi thứ nhất là pipeline dừng ở trạng thái "blocked". Khi `when: manual` nằm trong `rules`, GitLab coi job đó là bắt buộc và đợi có người bấm. Với job deploy production thì đó là điều bạn muốn. Job bấm tay nào không bắt buộc thì thêm `allow_failure: true` để pipeline đi tiếp.

Lỗi thứ hai là bấm rollback thì báo "manifest unknown". Nguyên nhân thường là chính sách dọn registry đã xoá mất image của lần deploy cũ. Cấu hình cho nó giữ lại ít nhất vài bản production gần nhất, và thử rollback một lần trước khi có sự cố thật.

## Bài tập

### Bài 1: Tìm lỗi trong job deploy production do AI viết

AI mô tả job này là "deploy nhanh, có nút duyệt, an toàn". Tìm lỗi.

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
Nó build lại ngay lúc deploy và gắn tag `latest`. Image lên production chưa từng qua test, và khi cần rollback thì không biết phải quay về image nào. Dùng `$IMAGE` đã build trên nhánh chính.

`when: manual` không kèm điều kiện nào, nên nút deploy production hiện ở pipeline của mọi nhánh. Thêm `if: $CI_COMMIT_BRANCH == $CI_DEFAULT_BRANCH`.

Thiếu `environment: production` thì không có lịch sử deploy, và cũng không giới hạn được ai bấm.

`-p 8080:8080` mở cổng ra mọi địa chỉ, đi vòng qua firewall của máy. Đổi thành `127.0.0.1:8080:8080` và để Nginx đứng trước.
::::

Phần máy chủ, từ systemd tới Nginx và blue-green, có ở bài [deploy Spring Boot lên VPS Linux](https://steelreed.com/posts/deploy-spring-boot-vps-systemd-nginx/).

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| runner | /ˈrʌn.ɚ/ | chương trình chạy job | "Deploy jobs run on a dedicated runner with network access." |
| executor | /ɪɡˈzek.jə.t̬ɚ/ | cách runner chạy job | "We use the Docker executor for builds." |
| protected variable | /prəˈtek.tɪd ˈver.i.ə.bəl/ | biến chỉ vào nhánh protected | "The production key is a protected, masked variable." |
| manual job | /ˈmæn.ju.əl dʒɑːb/ | job chờ người bấm | "Production is a manual job on the default branch." |
| environment | /ɪnˈvaɪ.rən.mənt/ | nơi deploy có lịch sử | "We roll back by redeploying from the Environments page." |
