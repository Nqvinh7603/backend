---
title: "CI/CD cho backend Spring Boot: pipeline GitHub Actions từ commit tới production"
description: "CI, continuous delivery và continuous deployment khác nhau thế nào; workflow GitHub Actions cho service Spring Boot 4 trên Java 25 (build, Testcontainers, static analysis, build và quét image, deploy); build một lần rồi promote, secrets và OIDC, ghim action theo SHA, Flyway trong pipeline, rollback; Dependabot, Renovate và AI review là gate phụ, người vẫn duyệt."
date: 2026-11-18
area: devops-tooling
level: mid
access: pro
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

- Tag immutable `sha-<commit>`, release thêm tag SemVer `1.4.0`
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

## 1. Vấn đề

Tag `v1.4.0`, job production build lại image, kéo theo một SNAPSHOT mới: 30% request trả 500, dù staging xanh. Rollback về digest cũ mất 20 phút mà vẫn lỗi, vì migration vừa đổi tên một cột.

## 2. Ý chính

Pipeline là con đường duy nhất từ commit tới production. Nó hỏng khi **thứ lên production khác thứ đã được kiểm**, hoặc khi một bước tự động không có ai chịu trách nhiệm. Image từ `main` mang tag `sha-<commit>`; release chỉ thêm nhãn `1.4.0` cho cùng digest.

| Chỗ hỏng | Triệu chứng | Gốc rễ |
| --- | --- | --- |
| Build lại theo môi trường | staging xanh, production lỗi | production chạy image chưa từng test |
| Action, dependency trôi | secret lộ ra log | ghim theo tag, cập nhật không ai đọc |
| Migration không tương thích | rollback xong vẫn lỗi | database không lùi theo code |
| PR chờ 25 phút | dev gộp PR to cho đỡ chờ | không cache, test lặp, image build ở PR |

### 2.1 Gate nào chặn, gate nào chỉ góp ý?

| Lựa chọn | Dùng khi | Không dùng khi |
| --- | --- | --- |
| Continuous delivery (có nút duyệt) | cần chọn thời điểm: ngân hàng, thanh toán | nút duyệt chỉ còn là thủ tục |
| Continuous deployment | test, giám sát, rollback tự động đủ tin | chưa đo được tỉ lệ lỗi và thời gian khôi phục |
| Gate chặn (required status check) | test, lỗi mới trên code mới, CVE nặng đã có bản vá | luật khẩu vị, CVE chưa có bản vá |
| AI review | lượt đọc đầu: lỗi rõ, thiếu test, rò secret | thay approve của người |
| Bot dependency tự merge | bản patch đã qua đủ check | bản major, Spring Boot, JDK, base image |

## 3. Trong GitHub Actions

```yaml
on:
  pull_request:
  push: { branches: [main], tags: ['v*.*.*'] }
permissions:
  contents: read                # job nào cần hơn thì tự xin thêm
jobs:
  build-test:
    runs-on: ubuntu-24.04
    timeout-minutes: 20
    steps:
      # ghim SHA, giữ version trong comment để bot cập nhật được
      - uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7.0.1
      - uses: actions/setup-java@v6
        with: { distribution: temurin, java-version: '25', cache: maven }
      - run: ./mvnw -B -ntp verify   # unit test, Testcontainers, static analysis
  # image (chỉ main): build, quét, push sha-<commit>
  # promote (tag): gắn nhãn 1.4.0 cho digest đã có, không build lại
  # deploy-*: environment staging hoặc production, đăng nhập cloud bằng OIDC
```

Nền tảng khác: GitLab CI có `environment` và `id_tokens` cho OIDC; service Go hay Node.js chỉ đổi `./mvnw verify` thành `go test ./...` hay `npm ci && npm test`.

::::deep[Làm pipeline PR nhanh hơn]
Đo trước khi tối ưu. Năm cách thường cắt được nhiều nhất:

- **Cache Maven** (`cache: maven`): vài phút tải dependency còn vài chục giây.
- **Testcontainers dùng chung** cho cả suite (container `static` ở base class, giữ Spring context): 40 lần khởi động PostgreSQL thành một.
- **Không build image ở PR**; ở `main`, Dockerfile chỉ copy jar đã test, không chạy `mvn package` lại.
- **Static analysis chạy job song song** với test.
- `concurrency` với `cancel-in-progress` để huỷ lần chạy cũ khi push liên tục.

Bỏ integration test khỏi PR thì lỗi SQL chỉ lộ sau merge, `main` đỏ chặn cả team. Runner to hơn ít tác dụng khi phần lớn thời gian là chờ tải và khởi động container.
::::

## 4. Làm việc với AI

**Giao cho AI:** nháp workflow và `dependabot.yml`, đọc log job đỏ, tóm tắt changelog trong PR của bot, review lượt đầu mỗi PR.

**Tự kiểm trong code AI viết:**

- [ ] `permissions:` cấp workflow là `contents: read`; job nào xin thêm thì có lý do.
- [ ] Mọi `uses:` của bên thứ ba ghim SHA 40 ký tự; không có `pull_request_target` đi kèm checkout code của PR.
- [ ] Job deploy không gọi `docker build` hay `mvnw package`; chỉ nhận digest.
- [ ] Secret đi qua `env:`, không nằm trong tham số lệnh hay `echo`.
- [ ] Branch protection vẫn đòi approve của người; bot và AI không được tính là reviewer.

## 5. Bài tập

### Bài 1: Duyệt workflow "nhanh hơn"

AI sửa job production, mô tả: "nhanh hơn, không phải chờ job promote, vẫn an toàn vì có cache". Tìm lỗi và sửa.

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
- **Build lại ở production**: image này không phải digest đã test trên staging; cache làm build nhanh, không làm nó giống hệt. Giữ job `promote` tìm digest theo `sha-<commit>`, deploy theo digest.
- **Deploy `latest`**: tag trôi, rollback không biết quay về đâu.
- **Quét sau khi push** và không có `exit-code: '1'`: không chặn gì.
- **Action theo tag**: tag có thể bị dời sang code khác; ghim SHA.
- Job đọc secret production mà không có `permissions` riêng.

Kiểm: so digest đang chạy trên production (`kubectl -n orders get deploy orders-service -o jsonpath='{..image}'`) với digest đã lên staging từ cùng commit.
::::

### Bài 2: Duyệt migration đổi tên cột

Bảng `orders` có `customer_name`, cần đổi thành `full_name`. Service 3 pod, rolling update, có thể rollback một bản. AI viết `ALTER TABLE orders RENAME COLUMN customer_name TO full_name;`, mô tả "không downtime vì lệnh chạy tức thì". Tìm lỗi, viết lại kế hoạch.

::::deep[Lời giải Bài 2]
Lệnh chạy tức thì thật, nhưng pod cũ còn chạy (và bản cũ khi rollback) lỗi ngay vì không thấy `customer_name`. Tách thành ba release:

1. **Expand**: `ADD COLUMN full_name varchar(200)`; code ghi cả hai, đọc `COALESCE(full_name, customer_name)`. Rollback an toàn.
2. **Migrate**: backfill `UPDATE orders SET full_name = customer_name WHERE full_name IS NULL` theo lô; code đọc `full_name`, ngừng ghi cột cũ.
3. **Contract**: khi không còn bản nào đọc `customer_name`, `DROP COLUMN`.
::::

## Tóm tắt

- Build một lần, deploy theo digest; release chỉ gắn nhãn.
- Secret: OIDC, `permissions` tối thiểu, ghim action theo SHA.
- Migration trước rollout, expand → contract; rollback không lùi database.
- Gate chặn cho test và lỗi mới; bot và AI chỉ là gate phụ.
- Đo trước khi tối ưu pipeline.

Đọc thêm: [Codebase thân thiện với AI agent](/posts/codebase-than-thien-voi-ai-agent).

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
