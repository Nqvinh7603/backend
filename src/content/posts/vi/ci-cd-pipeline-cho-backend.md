---
title: "CI/CD cho backend Spring Boot: pipeline GitHub Actions từ commit tới production"
description: "CI, continuous delivery và continuous deployment khác nhau thế nào; workflow GitHub Actions cho service Spring Boot 4 trên Java 25 (build, Testcontainers, static analysis, build và quét image, deploy); build một lần rồi promote, secrets và OIDC, ghim action theo SHA, Flyway trong pipeline, rollback; Dependabot, Renovate và AI review là gate phụ, người vẫn duyệt."
date: 2026-11-18
area: devops-tooling
level: mid
kind: practice
series: backend-advanced
tags: [ci-cd, github-actions, testcontainers, flyway, docker, devops]
---

:::summary
```mermaid
flowchart LR
  PR["PR: dev hoặc bot"] --> G["Gate máy: test, quét, AI review"]
  G --> H{"Người approve"}
  H --> IMG["Image sha-commit, build một lần"]
  IMG --> ENV["Staging rồi production, cùng digest"]
```

- **Build một lần, promote nhiều lần**: staging và production chạy đúng digest build từ `main`; release chỉ gắn thêm nhãn.
- Bước rẻ, hay hỏng đứng trước: compile, unit test, Testcontainers, static analysis, image, quét, deploy.
- Secret: OIDC thay key dài hạn, `permissions` tối thiểu, ghim action bên thứ ba theo commit SHA.
- Migration chạy trước rollout, tương thích ngược (expand → contract); rollback code không rollback database.
- Dependabot, Renovate và AI review là gate phụ: mở PR, viết nhận xét; quyền approve và merge vẫn thuộc về người.

**Đọc tiếp nếu:** bạn sắp dựng workflow GitHub Actions cho service Spring Boot, hoặc sắp bật bot dependency và AI review.
:::

::::sheet
### CI, delivery và deployment
Ba bước nối tiếp: **CI** build và test mỗi commit, **continuous delivery** luôn có bản bấm nút là lên production, **continuous deployment** bỏ luôn nút bấm.

| | Tự động tới | Hợp với |
| --- | --- | --- |
| CI | build + test mỗi commit | mọi team |
| Delivery | staging, prod chờ duyệt | đa số team backend |
| Deployment | production | web nhiều deploy mỗi ngày |

### Hình dạng pipeline
Bước **rẻ và hay hỏng chạy trước**. PR chỉ build và test; `main` thêm image và staging; tag `v1.4.0` promote đúng image đó.

```mermaid
flowchart TD
  PR["Pull request"] --> BT["Compile, unit, Testcontainers, static analysis"]
  M["Push main"] --> BT
  BT --> IMG["Build image, quét, push sha-commit"]
  IMG --> STG["Deploy staging"]
  TAG["Tag v1.4.0"] --> PRO["Gắn tag 1.4.0 cho digest đã có"]
  PRO --> PROD["Duyệt rồi deploy production"]
```

### Build một lần, promote nhiều lần
Image build từ `main` **một lần**; staging và production chạy đúng **digest** đó. Môi trường chỉ khác config.

- Tag bất biến `sha-<commit>`, release thêm tag SemVer `1.4.0`
- Không deploy `latest`
- Quét lỗ hổng trước khi push image
- Build lại từng môi trường: thứ chạy prod chưa từng được test

### Giữ secret trong CI
Ưu tiên **OIDC**: GitHub cấp token ngắn hạn, cloud đổi ra credential tạm, không còn key dài hạn để lộ.

```yaml
permissions:
  contents: read
  id-token: write   # cho OIDC
jobs:
  deploy:
    environment: production
```

### Migration và rollback
Flyway chạy **trước** rollout và phải tương thích ngược (**expand → contract**), vì pod cũ và mới cùng chạy trên schema mới.

| Tình huống | Cách xử lý |
| --- | --- |
| Code lỗi | Deploy lại digest cũ |
| Lỗi logic | Tắt feature flag trước |
| Migration sai | Viết migration mới sửa tiến |
| Đổi tên cột | Tách qua nhiều release |

### Ghi nhớ
- Rollback code không rollback được database; schema chỉ đi tiến.
- Quality gate gắn vào required status check của `main`.
- Đo DORA: tần suất deploy, lead time, tỉ lệ lỗi, thời gian khôi phục.
- PR nên có kết quả trong khoảng 10 phút.
- Bot dependency và AI review chỉ mở PR, viết nhận xét; người approve.
### Điểm phỏng vấn
- Vì sao build một lần rồi promote? → Thứ chạy production đúng là thứ đã test.
- Quản lý secret thế nào? → Environment secrets, OIDC, `permissions` tối thiểu.
- Deploy lỗi sau migration? → Deploy lại digest cũ; sửa schema bằng migration mới.
### Lỗi thường gặp
- Dùng action bên thứ ba theo tag: tag có thể bị dời sang code độc hại.
- Sửa file migration đã chạy: Flyway báo checksum mismatch.
- Dùng `pull_request_target` để build code từ fork kèm secrets.
::::

## 1. Vấn đề thật

Tag `v1.4.0`, job production build lại image, kéo theo một SNAPSHOT mới: 30% request trả 500, dù staging xanh. Rollback về digest cũ mất 20 phút mà vẫn lỗi, vì migration vừa đổi tên một cột.

## 2. Vì sao pipeline hỏng

**Ý chính:** pipeline hỏng khi thứ lên production khác thứ đã được kiểm, hoặc khi một bước tự động không có ai chịu trách nhiệm.

Pipeline là con đường duy nhất từ commit tới production; mỗi trạm trả lời một câu hỏi. Bot và AI thêm trạm, không thay người ở trạm cuối.

```mermaid
flowchart LR
  BOT["Dependabot, Renovate"] --> PR["Pull request"]
  DEV["Dev"] --> PR
  PR --> CI["build-test, quét dependency"]
  CI --> AI["AI review: chỉ comment"]
  AI --> H{"Người approve"}
  H --> IMG["main: image sha-commit, quét, push"]
  IMG --> STG["staging"]
  STG --> TAG["tag v1.4.0: gắn nhãn digest"]
  TAG --> PROD{"Duyệt production"}
```

GitLab CI, Jenkins, service Go hay Node.js cũng hỏng đúng những chỗ này.

| Chỗ hỏng | Triệu chứng | Gốc rễ |
| --- | --- | --- |
| Build lại theo môi trường | staging xanh, production lỗi | production chạy image chưa từng test |
| Action, dependency trôi | secret lộ ra log | ghim theo tag, cập nhật không ai đọc |
| Migration không tương thích | rollback xong vẫn lỗi | database không lùi theo code |
| PR chờ 25 phút | dev gộp PR to cho đỡ chờ | không cache, test lặp, image build ở PR |

## 3. Mô hình tư duy

**Ý chính:** artifact đi như hàng qua trạm kiểm định. Loại lỗi càng sớm càng rẻ; hàng đạt được dán tem rồi chuyển đi, không ai làm lại chiếc mới ở cửa hàng.

"Build một lần" là yếu tố V của [12-factor](/posts/twelve-factor-app): image từ `main` mang tag `sha-<commit>`, release chỉ thêm nhãn `1.4.0` cho cùng digest. Mỗi gate cần một người chủ: ai sửa khi nó đỏ, ai được bỏ qua.

| Lựa chọn | Dùng khi | Không dùng khi |
| --- | --- | --- |
| Continuous delivery (có nút duyệt) | cần chọn thời điểm; ngân hàng, thanh toán | nút duyệt chỉ còn là thủ tục |
| Continuous deployment | test, giám sát, rollback tự động đủ tin; có feature flag | chưa đo được tỉ lệ lỗi và thời gian khôi phục |
| Gate chặn (required status check) | test, lỗi mới trên code mới, CVE nặng đã có bản vá | luật khẩu vị, CVE chưa có bản vá |
| AI review | lượt đọc đầu: lỗi rõ, thiếu test, rò secret | thay approve của người |
| Bot dependency tự merge | bản patch, dependency chỉ dùng khi test, đã qua đủ check | bản major, Spring Boot, JDK, base image |

::::deep[CI, delivery, deployment: bảng đầy đủ, tradeoff, DORA và feature flag]
CI hỏi "code có hỏng không", delivery hỏi "phát hành được chưa", deployment bỏ luôn nút bấm.

| | Continuous integration | Continuous delivery | Continuous deployment |
| --- | --- | --- | --- |
| Tự động tới | build + test mỗi commit | staging; production chờ duyệt | production |
| Cần | test tự động đủ tin | deploy lặp lại được, môi trường giống production | test, monitoring, rollback tự động; feature flag |
| Hợp với | mọi team | đa số team backend | web deploy nhiều lần mỗi ngày |

:::tradeoff[Continuous delivery hay continuous deployment]{level=senior}
| | Delivery (có nút duyệt) | Deployment (không nút) |
| --- | --- | --- |
| Được | Chọn thời điểm; hợp ngân hàng, thanh toán | Thay đổi nhỏ, dễ tìm lỗi |
| Mất | Thay đổi dồn thành bản lớn, rủi ro hơn | Cần test, giám sát mạnh, feature flag |
:::

- Đo pipeline bằng bốn chỉ số DORA: tần suất deploy, lead time, tỉ lệ deploy gây sự cố, thời gian khôi phục.
- Lead time tính từ commit tới production. CI còn gồm merge vào trunk thường xuyên.
- Hay gặp: tự động tới staging, production qua bước duyệt, bớt dần duyệt khi DORA đủ tốt.
- Delivery cho người chọn thời điểm để tránh giờ cao điểm; hợp ngành có kiểm soát.
- Deployment cần test và giám sát đủ mạnh để máy tự quyết; feature flag tách "deploy" khỏi "bật tính năng".
::::

## 4. Trong GitHub Actions và Spring Boot

**Ý chính:** một workflow ba nhánh (PR, `main`, tag), quyền tối thiểu, action ghim SHA; với Spring Boot 4 trên Java 25, `./mvnw verify` chạy cả unit test lẫn Testcontainers.

```yaml
# .github/workflows/ci-cd.yml, bản rút gọn
on:
  pull_request:
  push: { branches: [main], tags: ['v*.*.*'] }
permissions:
  contents: read                # job nào cần hơn thì tự xin thêm
concurrency:
  group: ${{ github.workflow }}-${{ github.ref }}
  cancel-in-progress: ${{ github.event_name == 'pull_request' }}
jobs:
  build-test:
    runs-on: ubuntu-24.04
    timeout-minutes: 20
    steps:
      # ghim SHA, giữ version trong comment để bot cập nhật được
      - uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7.0.1
      - uses: actions/setup-java@v6
        with: { distribution: temurin, java-version: '25', cache: maven }
      - run: ./mvnw -B -ntp verify   # Surefire, Failsafe, Checkstyle, SpotBugs, JaCoCo
  # image (chỉ main): build, Trivy quét, push sha-<commit>
  # promote (tag): gắn nhãn 1.4.0 cho digest đã có, không build lại
  # deploy-*: reusable workflow, environment staging hoặc production
```

Nền tảng khác: GitLab CI có `environment` và `id_tokens` cho OIDC; Jenkins dùng declarative pipeline; Go hay Node.js chỉ đổi `./mvnw verify` thành `go test ./...` hay `npm ci && npm test`.

::::deep[ci-cd.yml, deploy.yml và Dockerfile.ci]
`ci-cd.yml` lo build, image, promote; `deploy.yml` là reusable workflow cho cả hai môi trường. Đã qua `actionlint`, chưa chạy thật.

`.github/workflows/ci-cd.yml`:

```yaml
name: ci-cd

on:
  pull_request:
  push:
    branches: [main]
    tags: ['v*.*.*']

concurrency:
  group: ${{ github.workflow }}-${{ github.ref }}
  cancel-in-progress: ${{ github.event_name == 'pull_request' }}

permissions:
  contents: read

env:
  IMAGE: ghcr.io/acme/orders-service

jobs:
  build-test:
    if: github.ref_type != 'tag'
    runs-on: ubuntu-24.04
    timeout-minutes: 20
    steps:
      - uses: actions/checkout@v7
      - uses: actions/setup-java@v6

        with:
          distribution: temurin
          java-version: '25'
          cache: maven
      # unit test (Surefire), Testcontainers IT (Failsafe), Checkstyle, SpotBugs, JaCoCo
      - run: ./mvnw -B -ntp verify
      - if: failure()
        uses: actions/upload-artifact@v7
        with:
          name: test-reports
          path: target/*-reports/
      - if: github.event_name == 'push'
        uses: actions/upload-artifact@v7
        with:
          name: app-jar
          path: target/*.jar
          retention-days: 7

  image:
    needs: build-test
    if: github.event_name == 'push' && github.ref == 'refs/heads/main'
    runs-on: ubuntu-24.04
    permissions:
      contents: read
      packages: write
    outputs:
      digest: ${{ steps.push.outputs.digest }}
    steps:
      - uses: actions/checkout@v7
      - uses: actions/download-artifact@v8
        with:
          name: app-jar
          path: target
      - uses: docker/setup-buildx-action@v4
      - uses: docker/login-action@v4
        with:
          registry: ghcr.io
          username: ${{ github.actor }}
          password: ${{ secrets.GITHUB_TOKEN }}
      - id: meta
        uses: docker/metadata-action@v6
        with:
          images: ${{ env.IMAGE }}
          tags: type=sha,format=long
      - name: Build locally for scanning
        uses: docker/build-push-action@v7
        with:
          context: .
          file: Dockerfile.ci
          load: true
          tags: orders-service:scan
          cache-from: type=gha
      - name: Scan before anything is pushed
        # tag của action này từng bị dời (3/2026): ghim SHA
        uses: aquasecurity/trivy-action@ed142fd0673e97e23eac54620cfb913e5ce36c25 # v0.36.0
        with:
          image-ref: orders-service:scan
          severity: CRITICAL,HIGH
          ignore-unfixed: true
          exit-code: '1'
      - id: push
        uses: docker/build-push-action@v7
        with:
          context: .
          file: Dockerfile.ci
          push: true
          tags: ${{ steps.meta.outputs.tags }}
          labels: ${{ steps.meta.outputs.labels }}
          cache-from: type=gha
          cache-to: type=gha,mode=max
          sbom: true

  deploy-staging:
    needs: image
    uses: ./.github/workflows/deploy.yml
    with:
      environment: staging
      image: ghcr.io/acme/orders-service@${{ needs.image.outputs.digest }}
    secrets: inherit

  promote:
    if: github.ref_type == 'tag'
    runs-on: ubuntu-24.04
    permissions:
      contents: read
      packages: write
    outputs:
      digest: ${{ steps.resolve.outputs.digest }}
    steps:
      - uses: docker/setup-buildx-action@v4
      - uses: docker/login-action@v4
        with:
          registry: ghcr.io
          username: ${{ github.actor }}
          password: ${{ secrets.GITHUB_TOKEN }}
      - id: resolve
        name: Find the image already built and tested from this commit
        run: |
          DIGEST=$(docker buildx imagetools inspect "$IMAGE:sha-$GITHUB_SHA" \
            --format '{{json .Manifest}}' | jq -r .digest)
          docker buildx imagetools create --tag "$IMAGE:${GITHUB_REF_NAME#v}" "$IMAGE@$DIGEST"
          echo "digest=$DIGEST" >> "$GITHUB_OUTPUT"

  deploy-production:
    needs: promote
    uses: ./.github/workflows/deploy.yml
    with:
      environment: production
      image: ghcr.io/acme/orders-service@${{ needs.promote.outputs.digest }}
    secrets: inherit
```

`.github/workflows/deploy.yml`:

```yaml
name: deploy

on:
  workflow_call:
    inputs:
      environment:
        type: string
        required: true
      image:
        type: string
        required: true

jobs:
  deploy:
    runs-on: ubuntu-24.04
    environment: ${{ inputs.environment }}
    concurrency:
      group: deploy-${{ inputs.environment }}
      cancel-in-progress: false
    timeout-minutes: 30
    steps:
      - uses: actions/checkout@v7
      - name: Flyway migrate (expand-only migrations)
        env:
          FLYWAY_URL: ${{ secrets.DB_URL }}
          FLYWAY_USER: ${{ secrets.DB_MIGRATION_USER }}
          FLYWAY_PASSWORD: ${{ secrets.DB_MIGRATION_PASSWORD }}
        run: |
          docker run --rm -e FLYWAY_URL -e FLYWAY_USER -e FLYWAY_PASSWORD \
            -v "$PWD/src/main/resources/db/migration:/flyway/sql:ro" \
            flyway/flyway:13 -validateMigrationNaming=true migrate
      - name: Configure kubectl
        env:
          KUBECONFIG_DATA: ${{ secrets.KUBECONFIG }}
        run: |
          mkdir -p ~/.kube
          printf '%s' "$KUBECONFIG_DATA" > ~/.kube/config
          chmod 600 ~/.kube/config
      - id: rollout
        name: Roll out
        env:
          IMAGE: ${{ inputs.image }}
        run: |
          kubectl -n orders set image deployment/orders-service app="$IMAGE"
          kubectl -n orders rollout status deployment/orders-service --timeout=5m
      - name: Smoke test
        env:
          BASE_URL: ${{ vars.BASE_URL }}
        run: curl -fsS --retry 5 --retry-all-errors "$BASE_URL/actuator/health/readiness"
      - name: Roll back on failure
        if: failure() && steps.rollout.outcome != 'skipped'
        run: kubectl -n orders rollout undo deployment/orders-service
```

`Dockerfile.ci` chỉ đóng gói jar đã test (bản đầy đủ có stage build ở [bài Docker](/posts/docker-cho-spring-boot)):

```dockerfile
FROM eclipse-temurin:25-jre AS extract
WORKDIR /x
COPY target/*.jar app.jar
RUN java -Djarmode=tools -jar app.jar extract --layers --destination out

FROM eclipse-temurin:25-jre
RUN groupadd --system app && useradd --system --gid app --no-create-home app
WORKDIR /app
COPY --from=extract /x/out/dependencies/ ./
COPY --from=extract /x/out/spring-boot-loader/ ./
COPY --from=extract /x/out/snapshot-dependencies/ ./
COPY --from=extract /x/out/application/ ./
USER app
ENV JAVA_TOOL_OPTIONS="-XX:MaxRAMPercentage=75 -XX:+ExitOnOutOfMemoryError"
ENTRYPOINT ["java", "-jar", "app.jar"]
```

Giả định: POM gắn Checkstyle, SpotBugs, JaCoCo (kèm ngưỡng coverage) vào phase `verify`. Deployment Kubernetes tên `orders-service` có container `app`. Environment `staging` và `production` đã tạo trong GitHub; `production` có required reviewer và chỉ cho tag `v*`.

Mình đã kiểm `extract --layers` với jar đổi tên thành `app.jar` (layer `application` chứa đúng `app.jar`); tài liệu Spring Boot 4.2 vẫn dùng đúng lệnh và bốn layer `dependencies`, `spring-boot-loader`, `snapshot-dependencies`, `application`.

Version action lấy từ release mới nhất trên GitHub ngày 27/11/2026 (`actions/checkout` v7.0.1, `actions/setup-java` v6.3.0, `docker/build-push-action` v7.4.0, Flyway 13.13). Workflow dùng tag cho dễ đọc; riêng Trivy ghim SHA vì sự cố tháng 3/2026.
::::

::::deep[Chỗ đáng chú ý và cách kiểm workflow]
| Chỗ đáng chú ý | Vì sao |
| --- | --- |
| `permissions: contents: read` | Chỉ job đẩy image thêm `packages: write` |
| `concurrency` | PR: huỷ lần chạy cũ; deploy: xếp hàng, không huỷ giữa chừng |
| Quét **trước** push | Image lỗi nặng không có tag `sha-<commit>` để promote |
| `promote` | Không build lại: tìm digest theo commit của tag |
| Rollback | Chỉ chạy khi rollout đã chạy |

- `actionlint` chạy kèm shellcheck. Chưa chạy thật vì cần repo, registry và cluster.
- `permissions: contents: read` đặt cho cả workflow.
- Push mới vào PR huỷ lần chạy cũ; deploy cùng môi trường thì xếp hàng.
- `promote` không test lại; tag trên commit chưa qua pipeline `main` thì lỗi, đúng như mong muốn.
::::

::::deep[Build và test: cache Maven, unit test, Testcontainers]
`./mvnw verify` chạy cả unit test lẫn integration test; runner Ubuntu có sẵn Docker cho Testcontainers.

| Thành phần | Làm gì |
| --- | --- |
| **Surefire** | `*Test` ở phase `test`, báo lỗi sớm |
| **Failsafe** | `*IT` ở `integration-test`, báo lỗi ở `verify` |
| Testcontainers + Flyway | Migration hỏng thì CI đỏ ([cách viết](/posts/test-spring-boot-slice-va-testcontainers)) |
| `cache: maven` | Lưu `~/.m2/repository` theo hash `pom.xml`; `-B -ntp` log gọn |

:::pitfall[Cache Maven chứa SNAPSHOT cũ hoặc phình mãi]{level=mid}
Key cache chỉ đổi khi POM đổi, nên `-SNAPSHOT` mới của team khác không tới CI. Giảm: hạn chế SNAPSHOT, `-U` khi cần, chỉ `main` ghi cache (`cache-read-only` ở PR).
:::

:::til[Workflow chạy trên pull_request từ fork không có secrets]{level=junior}
`GITHUB_TOKEN` chỉ đọc. Đừng "sửa" bằng `pull_request_target`: nó chạy với secrets của repo.
:::

- Testcontainers chạy được mà không cấu hình gì; Flyway chạy migration lên container mỗi lần test. Test chậm nằm riêng ở Failsafe. `-ntp` tắt in tiến trình tải; cache để khỏi tải lại dependency mỗi lần.
- Maven chỉ kiểm SNAPSHOT theo `updatePolicy`, nên có lúc CI xanh, máy dev đỏ. Cache cũng phình dần.
- Job test đừng phụ thuộc secret; Testcontainers rất hợp vì mọi thứ chạy trên runner.
- `pull_request_target` nguy hiểm khi checkout rồi build code của PR: code lạ chạy cùng secrets.
::::

::::deep[Static analysis và quality gate]
Không qua gate thì không merge; gắn vào **required status check** của branch protection.

| Kiểm tra | Công cụ hay gặp | Chạy ở đâu |
| --- | --- | --- |
| Format, bug pattern, coverage | Spotless, Checkstyle, SpotBugs, Error Prone, JaCoCo | `verify` |
| Chất lượng tổng thể | SonarQube/SonarCloud quality gate trên code mới | job riêng |
| Lỗ hổng dependency | OWASP Dependency-Check, Dependabot, Renovate | lịch hằng ngày + PR |
| Lỗ hổng image | Trivy, Grype | trước khi push image |

:::tradeoff[Quality gate chặn hay chỉ cảnh báo]{level=mid}
| | Chặn (build đỏ) | Cảnh báo |
| --- | --- | --- |
| Được | Chất lượng không trôi | Không cản việc |
| Mất | Luật gắt thì team tắt gate | Nhanh chóng bị lờ |

Cách cân: chặn trên **code mới** và `CRITICAL`/`HIGH` **đã có bản vá** (`ignore-unfixed`).
:::

Quality gate gồm: test xanh, không lỗi static analysis mới, coverage code mới đủ ngưỡng, không lỗ hổng nghiêm trọng. Chặn trên code mới để không bắt sửa cả codebase cũ; gắn required status check để không ai bỏ qua. Luật quá gắt còn làm team kẹt vì CVE chưa có bản vá; phần không chặn thì xử lý theo lịch.
::::

::::deep[Bot dependency và AI review: cấu hình và ai chịu trách nhiệm]
Bot mở PR, AI viết nhận xét, người approve. Cả hai đi qua đúng các required status check như PR của người.

`.github/dependabot.yml` cập nhật action, Maven và base image; `cooldown` chờ vài ngày sau khi một bản mới ra mới mở PR, để bản bị thu hồi hay bị chèn mã độc kịp lộ ra:

```yaml
version: 2
updates:
  - package-ecosystem: github-actions
    directory: /
    schedule: { interval: weekly }
    cooldown: { default-days: 7 }
    groups:
      actions: { patterns: ['*'] }
  - package-ecosystem: maven
    directory: /
    schedule: { interval: weekly }
    cooldown: { default-days: 7, semver-major-days: 30 }
    groups:
      spring-boot: { patterns: ['org.springframework.boot:*'] }
  - package-ecosystem: docker
    directory: /
    schedule: { interval: weekly }
```

| | Dependabot | Renovate |
| --- | --- | --- |
| Có sẵn | trong GitHub, cấu hình một file | app hoặc self-host, chạy cả GitLab, Bitbucket |
| Ghim action theo SHA | cập nhật cả SHA lẫn comment version | preset `helpers:pinGitHubActionDigests` |
| Chờ bản mới "nguội" | `cooldown` | `minimumReleaseAge` |
| Tự merge | qua workflow riêng gọi `gh pr merge --auto` | `automerge` theo luật |

AI review (ví dụ Copilot code review) bật bằng ruleset để tự review mỗi PR. Theo tài liệu GitHub, mặc định review của Copilot **không tính** vào số approve bắt buộc. Có tuỳ chọn cho Copilot approve; đừng bật cho `main`.

Copilot bỏ qua một số file, trong đó có file quản lý dependency như `package.json`, nên PR nâng version vẫn cần người đọc changelog. GitHub cũng ghi rõ Copilot không bảo đảm tìm ra mọi lỗi.

Tự chạy model review trong workflow thì coi nội dung PR là dữ liệu không tin cậy: mô tả PR hay comment trong code có thể chứa câu lệnh chèn (prompt injection). Job đó chỉ cần `contents: read` và `pull-requests: write`, không có secret deploy, không chạy bằng `pull_request_target` trên code fork.

Luật giữ người làm chủ:

- Branch protection đòi ít nhất một approve của người; CODEOWNERS cho vùng auth, migration, workflow.
- Bot chỉ tự merge bản patch đã qua đủ check.
- Spring Boot, JDK, base image luôn có người duyệt.
::::

::::deep[Image: tag, version và promote qua các môi trường]
Tag bất biến `sha-<commit>`, release thêm SemVer `1.4.0`, deploy luôn theo **digest**; promote chỉ gắn nhãn, không build lại.

- Tag SemVer khớp Git tag `v1.4.0`; không deploy `latest` ([bài Docker](/posts/docker-cho-spring-boot)), bật tag immutability ở registry.
- Config nằm ngoài image: cùng image, khác config.

:::pitfall[Build lại image cho từng môi trường]{level=mid}
`build-dev`, `build-staging`, `build-prod` cho ba image khác nhau: production chạy thứ chưa từng test. Sửa: build một lần, deploy theo digest.
:::

- Mỗi job lại `./mvnw package` và `docker build`; khác nhau do SNAPSHOT, version range, base image tag trôi.
- Config theo môi trường: biến môi trường, Secret, ConfigMap. Môi trường chỉ khác config.
- Tag immutability: bật nếu registry có.
- Build lại còn làm rollback không biết bám vào đâu.
::::

::::deep[Secrets trong CI: OIDC, tham số dòng lệnh và ghim action]
Environment secrets, quyền tối thiểu; với cloud dùng **OIDC** thay key dài hạn.

| Cách | Làm gì |
| --- | --- |
| **Environment secrets** | Chỉ job `environment: production` đọc, sau khi được duyệt |
| **OIDC** | `permissions: id-token: write`; cloud tin token đúng repo, environment |
| Log | Bản base64 hay cắt chuỗi không được che: đừng `echo` |
| Truyền vào lệnh | Biến môi trường `FLYWAY_*`, không qua tham số; kubeconfig `chmod 600` |

:::pitfall[Dùng action bên thứ ba theo tag có thể bị đổi]{level=senior}
Tag dời được: tháng 3/2025, tag của `tj-actions/changed-files` bị dời sang commit độc hại in secrets ra log của rất nhiều repo. Tháng 3/2026, kẻ tấn công dùng credential bị lộ dời 76 trên 77 tag của `aquasecurity/trivy-action` sang mã đánh cắp secret trong khoảng 12 giờ. Ghim theo **commit SHA đầy đủ**, để Dependabot cập nhật.
:::

- OIDC: GitHub cấp token ngắn hạn, cloud (AWS, GCP, Azure) đổi ra credential tạm; không còn access key sống nhiều năm trong settings.
- GitHub che secret trong log, nhưng không che bản đã biến đổi. Tham số dòng lệnh lộ trong danh sách process.
- Secret `production` chỉ đọc được sau khi người duyệt đồng ý; token có claim đúng repo, đúng environment.
- `uses: some-org/some-action@v3` trỏ tới một tag mà chủ repo (hoặc kẻ chiếm tài khoản) dời được. Phòng thêm: giới hạn `permissions`, chỉ cho phép action đã duyệt. Workflow trong bài dùng tag cho dễ đọc; repo thật nên ghim SHA.
- Repo từng chạy action bị dời tag trong khoảng thời gian bị tấn công: coi mọi secret runner đọc được là đã lộ, xoay vòng hết.
::::

::::deep[Migration database trong pipeline (Flyway)]
Kiểm ở CI, chạy bước riêng **trước** rollout bằng tài khoản DDL, luôn tương thích ngược.

- Code cũ chạy trên schema mới (rolling update, rollback): đổi tên, xoá cột tách nhiều release (bài tập 3).
- Bước riêng thay vì lúc app khởi động ([12-factor](/posts/twelve-factor-app)); tài khoản app chỉ đọc ghi.
- Bảng lớn: `CREATE INDEX CONCURRENTLY` (PostgreSQL), [DDL online](/posts/json-ddl-online-kieu-du-lieu-va-view) (MySQL).

:::pitfall[Sửa file migration đã chạy ở môi trường khác]{level=mid}
Sửa `V7__add_status.sql` đã chạy ở staging thì Flyway (checksum trong `flyway_schema_history`) báo `Migration checksum mismatch` và dừng. Muốn sửa thì viết `V8__...`.
:::

- Testcontainers chạy Flyway lên DB thật ở CI.
- Pod cũ và mới cùng chạy trên schema mới lúc rolling update; rollback thì code cũ chạy trên schema mới.
- DB chỉ vào được từ mạng nội bộ: self-hosted runner trong VPC hoặc chạy Flyway thành Kubernetes Job. Chỉ tài khoản migration có quyền DDL.
- Sửa migration đã chạy còn tệ hơn: môi trường mới có schema khác môi trường cũ. Luật: migration đã merge là bất biến.
- Index trên bảng lớn là migration dài.
::::

::::deep[Branching và release]
Pipeline này hợp trunk-based: PR nhỏ sống vài giờ tới một ngày, merge là lên staging, release bằng tag.

- Trunk-based cần **feature flag**: deploy không đồng nghĩa phát hành tính năng.
- Branch protection cho `main`: bắt buộc PR, required status check `build-test`, ít nhất một review.
- Hotfix: sửa trên `main`, tag `v1.4.1`.
- Git Flow cần thêm pipeline cho `develop` và `release/*`, feedback chậm hơn. So sánh các mô hình ở [bài branching](/posts/git-branching-merge-rebase).
- Feature flag cho code chưa xong vẫn merge, tắt bằng cờ.
- Phải vá bản cũ thì cắt nhánh release từ tag cũ.
::::

::::deep[Deploy và rollback]
Deploy là đổi digest và chờ rollout; rollback chạy lại digest cũ, database không lùi theo.

| Tình huống | Xử lý |
| --- | --- |
| Rollout, smoke test lỗi | Tự động `rollout undo` |
| Quay về bản cũ | Chạy lại `deploy.yml` với digest cũ; GitOps (Argo CD, Flux) thì `git revert` |
| Lỗi logic trên production | Tắt feature flag, nhanh hơn rollback |
| Migration lỗi | Forward fix; Flyway Community không có undo |

Workflow chỉ gọi `kubectl set image` và `rollout status`; rolling, canary ở [chiến lược deploy](/posts/chien-luoc-deploy-rolling-blue-green-canary).

- Rollback tay: chạy lại `deploy.yml` với digest cũ; GitOps thì revert commit cấu hình.
- Schema phải tương thích với cả hai phiên bản code vì database không rollback theo.
- Rolling, blue-green, canary và readiness probe nằm ở bài chiến lược deploy.
::::

::::deep[Pipeline nhanh hơn]
PR có kết quả trong ~10 phút; đo từng step, cắt phần lớn nhất.

| Cách | Cụ thể |
| --- | --- |
| Cache | `~/.m2` qua `setup-java`, layer image qua `type=gha` |
| Fail fast | Unit test trước Testcontainers; `concurrency` huỷ lần chạy cũ |
| Song song | Static analysis job riêng; Surefire `forkCount` |
| Testcontainers | Một container cả suite, giữ context cache, tránh `@DirtiesContext` |
| Bỏ việc thừa | Không test hai lần (Maven rồi Dockerfile); lọc `paths` |
| Timeout | `timeout-minutes` cho mọi job |

- Testcontainers: giữ Spring context cache giữa các class test.
- Lọc `paths` khi chỉ sửa tài liệu.
- `timeout-minutes` để job treo không giữ runner hàng giờ.
::::

## 5. Làm việc với AI

**Ý chính:** YAML do AI viết trông đúng và qua `actionlint`; bạn tự kiểm quyền, nguồn gốc action, việc build lại image và tính tương thích ngược của migration.

**Giao cho AI:** viết nháp workflow và `dependabot.yml`, đọc log job đỏ, tóm tắt changelog trong PR của bot. Review lượt đầu mỗi PR: lỗi rõ, thiếu test, secret lọt vào code.

**Tự kiểm trong code AI viết:**

- [ ] `permissions:` ở cấp workflow là `contents: read`; job nào xin thêm thì có lý do.
- [ ] Mọi `uses:` của bên thứ ba ghim SHA 40 ký tự: `grep -nE 'uses: [^.][^@]*@[^[:space:]]{1,39}([[:space:]]|$)' .github/workflows/*.yml` chỉ còn những action bạn chủ động chấp nhận.
- [ ] Không có `pull_request_target` đi kèm checkout code của PR.
- [ ] Job deploy không gọi `docker build` hay `mvnw package`; chỉ nhận digest.
- [ ] Secret đi qua `env:`, không nằm trong tham số lệnh hay `echo`.
- [ ] Migration mới chỉ thêm (expand); không `RENAME`, không `DROP` cột mà bản trước còn dùng.
- [ ] Branch protection vẫn đòi approve của người; AI review và bot không được tính là reviewer.

**Prompt mẫu:**

```text
Đây là .github/workflows/ci-cd.yml và deploy.yml của service Spring Boot 4, Java 25.
1. Liệt kê quyền của từng job và secret mà job đó đọc được.
2. Chỉ ra mọi action chưa ghim theo commit SHA, kèm SHA của version hiện tại.
3. Có job nào build lại image hoặc jar sau khi đã test không?
4. Có đường nào để code từ PR fork chạy cùng secret không?
Chỉ báo cáo, chưa sửa file cho tới khi tôi đồng ý với danh sách trên.
```

## 6. Bài tập thời AI

**Ý chính:** luyện phán đoán, không luyện gõ: duyệt workflow AI viết, chọn trong đề xuất của AI, duyệt migration.

### Bài 1: Duyệt workflow "nhanh hơn" do AI viết

AI sửa job production, mô tả: "nhanh hơn, không phải chờ job promote, vẫn an toàn vì có cache". Tìm lỗi và nêu cách sửa.

```yaml
deploy-production:
  if: github.ref_type == 'tag'
  environment: production
  steps:
    - uses: actions/checkout@v7
    - uses: docker/build-push-action@v7
      with: { push: true, tags: "ghcr.io/acme/orders-service:latest", cache-from: type=gha }
    - uses: aquasecurity/trivy-action@0.35.0
    - run: kubectl -n orders set image deployment/orders-service app=ghcr.io/acme/orders-service:latest
```

::::deep[Lời giải Bài 1]
- **Build lại ở production**: image này không phải digest đã test trên staging; cache chỉ làm build nhanh, không làm nó giống hệt. Sửa: giữ job `promote` tìm digest theo `sha-<commit>` và deploy theo digest.
- **Deploy `latest`**: tag trôi, rollback không biết quay về đâu, pod mới và cũ có thể kéo hai image khác nhau.
- **Quét sau khi push**: Trivy chạy khi image đã lên registry; và step quét không có `image-ref`, `exit-code: '1'` nên không chặn gì.
- **Action theo tag**: `trivy-action@0.35.0` là kiểu tag từng bị dời vào tháng 3/2026. Ghim SHA.
- Job này đọc secret production mà không có `permissions` riêng; nó thừa hưởng quyền cấp workflow. Đặt rõ quyền tối thiểu.

Test chứng minh: so digest đang chạy trên production (`kubectl get deploy orders-service -o jsonpath='{..image}'`) với digest đã deploy lên staging từ cùng commit; khác nhau là lỗi.
::::

### Bài 2: Chọn trong ba đề xuất tăng tốc của AI

Pipeline PR mất 25 phút:

- 4 phút tải dependency;
- 3 phút compile và unit test;
- 12 phút integration test (40 class, mỗi class tự khởi động PostgreSQL và Kafka);
- 6 phút `docker build` (Dockerfile chạy `mvn package` kèm test).

AI đưa ba đề xuất:

- **A.** Bỏ integration test khỏi PR, chỉ chạy sau khi merge vào `main`.
- **B.** Cache Maven, dùng chung Testcontainers cho cả suite, không build image ở PR.
- **C.** Đổi sang runner 16 core, giữ nguyên mọi thứ.

Chọn, loại có lý do, ước lượng thời gian mới.

::::deep[Lời giải Bài 2: các thay đổi và ước lượng]
Chọn **B**. Loại A: lỗi SQL, migration hỏng chỉ lộ ra sau khi đã merge, `main` đỏ chặn cả team. Loại C: phần lớn thời gian là chờ tải và khởi động container, không phải CPU; tốn tiền mà không cắt gốc.

Số dưới đây là ước lượng theo thứ tự độ lớn, cần đo lại sau mỗi thay đổi.

1. **Cache Maven** (`setup-java` `cache: maven`): 4 phút tải còn vài chục giây khôi phục cache khi POM không đổi.
2. **Testcontainers dùng chung**: 40 lần khởi động PostgreSQL + Kafka thành một lần cho cả suite (abstract base class giữ container `static`, hoặc `@ServiceConnection` với bean dùng chung) và giữ Spring context không bị tạo lại. Phần lớn 12 phút là khởi động container và context, nên có thể còn 3–4 phút.
3. **Không build image ở PR**: image chỉ cần khi merge vào `main`. PR tiết kiệm trọn 6 phút. Ở `main`, Dockerfile chỉ copy jar đã test, không chạy `mvn package` lại, cộng cache layer `type=gha`: còn khoảng 1 phút.
4. **Song song**: static analysis chạy job riêng song song với test.
5. **Huỷ lần chạy cũ**: `concurrency` với `cancel-in-progress` khi push liên tục vào một PR.

Kết quả ước lượng cho PR: ~0,5 + 3 + 3,5 ≈ 7 phút. Kiểm chứng: so thời gian từng step trước và sau trong tab Actions, theo dõi trung vị và p90 qua vài chục lần chạy, không lấy một lần.
::::

### Bài 3: Duyệt migration đổi tên cột do AI viết

Bảng `orders` có cột `customer_name`, cần đổi thành `full_name`. Service chạy 3 pod, rolling update, và có thể rollback một bản. AI viết một file `V12__rename_customer_name.sql` với `ALTER TABLE orders RENAME COLUMN customer_name TO full_name;`, mô tả "không downtime vì lệnh chạy tức thì". Tìm lỗi, viết lại chuỗi migration và release.

::::deep[Lời giải Bài 3: expand, migrate, contract qua ba release]
Lệnh chạy tức thì thật, nhưng nếu `ALTER TABLE orders RENAME COLUMN` trong một release, pod cũ còn chạy (và bản cũ khi rollback) lỗi ngay vì không thấy `customer_name`. Tách thành ba release:

**Release 1 (expand).**

```sql
-- V12__add_full_name.sql
ALTER TABLE orders ADD COLUMN full_name varchar(200);
```

Code ghi cả hai cột, đọc `COALESCE(full_name, customer_name)`. Rollback về bản cũ vẫn an toàn: bản cũ không biết `full_name`, cột mới cho phép NULL.

**Release 2 (migrate).**

```sql
-- V13__backfill_full_name.sql  (bảng lớn: chạy theo batch ngoài migration)
UPDATE orders SET full_name = customer_name WHERE full_name IS NULL;
```

Code chỉ đọc `full_name`, nhưng vẫn ghi cả hai cột để release 1 (đích rollback) đọc đúng. Với bảng lớn, backfill theo batch như bài [xoá dữ liệu cũ an toàn](/posts/xoa-du-lieu-cu-an-toan) để không khoá lâu.

**Release 3 (contract)**, khi chắc không cần rollback về release 1:

```sql
-- V14__drop_customer_name.sql
ALTER TABLE orders ALTER COLUMN full_name SET NOT NULL;
ALTER TABLE orders DROP COLUMN customer_name;
```

Code thôi ghi `customer_name` từ release 3; điều này an toàn vì đích rollback giờ là release 2, vốn đã chỉ đọc `full_name`. Mỗi migration đi qua pipeline như mọi thay đổi khác: chạy trên Testcontainers ở CI, rồi bước Flyway trước rollout ở staging và production.

Chưa chạy: máy mình không có PostgreSQL và Docker không chạy, nên các câu SQL chỉ kiểm bằng đọc lại cú pháp.
::::

::::deep[Tham khảo]
- Release của các action (kiểm ngày 27/11/2026): [actions/checkout](https://github.com/actions/checkout/releases), [actions/setup-java](https://github.com/actions/setup-java/releases), [docker/build-push-action](https://github.com/docker/build-push-action/releases), [aquasecurity/trivy-action](https://github.com/aquasecurity/trivy-action/releases).
- Spring Boot 4.2, Dockerfile và `extract --layers`: [docs.spring.io](https://docs.spring.io/spring-boot/reference/packaging/container-images/dockerfiles.html).
- Sự cố `trivy-action` tháng 3/2026: [GHSA-69fq-xp46-6x23](https://github.com/aquasecurity/trivy/security/advisories/GHSA-69fq-xp46-6x23), [Aqua Security](https://www.aquasec.com/blog/trivy-supply-chain-attack-what-you-need-to-know/).
- Copilot code review và số approve bắt buộc: [docs.github.com](https://docs.github.com/en/copilot/concepts/agents/code-review).
- `cooldown`, `groups` của Dependabot: [docs.github.com](https://docs.github.com/en/code-security/dependabot/working-with-dependabot/dependabot-options-reference); cập nhật comment version cạnh SHA: [dependabot-core](https://github.com/dependabot/dependabot-core/blob/main/github_actions/lib/dependabot/github_actions/file_updater.rb).
- Renovate: [`minimumReleaseAge`](https://docs.renovatebot.com/configuration-options/#minimumreleaseage), [`helpers:pinGitHubActionDigests`](https://docs.renovatebot.com/presets-helpers/#helperspingithubactiondigests).
::::

## Ghi nhớ

- [ ] CI, delivery, deployment khác nhau; khi nào cần nút duyệt.
- [ ] Pipeline: PR, `main`, tag; image chỉ build một lần, deploy theo digest.
- [ ] Secret: environment secrets, OIDC, `permissions` tối thiểu, ghim action theo SHA.
- [ ] Migration trước rollout, expand → contract; rollback không lùi database.
- [ ] Quality gate chặn trên code mới, gắn required status check.
- [ ] Đo trước khi tối ưu; năm cách làm pipeline nhanh hơn.
- [ ] Cấu hình Dependabot hoặc Renovate có cooldown, nhóm PR và luật tự merge chỉ cho bản patch.
- [ ] Duyệt workflow AI viết theo checklist ở mục 5; AI review chỉ là gate phụ, approve vẫn là người.

Đọc thêm cho thời AI: [Codebase thân thiện với AI agent](/posts/codebase-than-thien-voi-ai-agent), pipeline nhanh và quy ước kiểm bằng máy để coding agent tự sửa đúng.

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| pipeline | /ˈpaɪp.laɪn/ | chuỗi bước tự động | "Every merge to main goes through the same pipeline." |
| quality gate | /ˈkwɑː.lə.ti ɡeɪt/ | ngưỡng chất lượng phải qua | "The quality gate only applies to new code." |
| artifact | /ˈɑːr.t̬ə.fækt/ | sản phẩm build | "We build the artifact once and promote it." |
| promote | /prəˈmoʊt/ | đưa lên môi trường tiếp theo | "Promoting a release just adds a tag to an existing digest." |
| required status check | /rɪˈkwaɪrd ˈsteɪ.t̬əs tʃek/ | kiểm tra bắt buộc trước khi merge | "Build-test is a required status check on main." |
| short-lived credentials | /ʃɔːrt laɪvd krəˈden.ʃəlz/ | credential ngắn hạn | "OIDC gives us short-lived credentials instead of static keys." |
| pin | /pɪn/ | ghim cố định | "We pin third-party actions to a full commit SHA." |
| backward compatible | /ˈbæk.wɚd kəmˈpæt.ə.bəl/ | tương thích ngược | "Every migration must be backward compatible with the previous release." |
| expand and contract | /ɪkˈspænd ənd kənˈtrækt/ | mở rộng rồi thu gọn schema | "We rename columns with expand and contract over three releases." |
| roll back | /roʊl bæk/ | quay lại bản trước | "Rolling back means redeploying the previous digest." |
| lead time | /liːd taɪm/ | thời gian từ commit tới production | "Our lead time dropped from days to hours." |
| cooldown | /ˈkuːl.daʊn/ | thời gian chờ trước khi nhận bản mới | "Dependabot waits a seven-day cooldown before proposing a new release." |
| supply chain attack | /səˈplaɪ tʃeɪn əˈtæk/ | tấn công qua chuỗi cung ứng phần mềm | "A moved action tag is a supply chain attack on every pipeline that uses it." |

---

Ghi chép tự tổng hợp từ tài liệu chính thức và kinh nghiệm thực tế.
