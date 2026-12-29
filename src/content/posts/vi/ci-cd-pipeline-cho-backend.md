---
title: "CI/CD cho backend Spring Boot: pipeline GitHub Actions từ commit tới production"
description: "Staging xanh, production trả 500, rollback xong vẫn lỗi. Lần theo sự cố đó để dựng pipeline GitHub Actions cho một service Spring Boot: build image một lần, migration lùi được, giữ secret khỏi tay action của người khác, và chỗ nào vẫn cần người bấm duyệt."
date: 2026-11-18
area: devops-tooling
level: mid
access: pro
kind: practice
series: backend-advanced
tags: [ci-cd, github-actions, testcontainers, flyway, docker, devops]
---

:::summary
Image nào đã qua test thì production phải chạy đúng image đó, nên chỉ build một lần từ `main` rồi đưa cùng digest qua từng môi trường. Rollback chỉ kéo code về, database thì đứng yên, vì vậy migration nào cũng phải chạy được với cả bản cũ. Bot và AI giúp mở PR và đọc trước, còn người trong team vẫn là người duyệt.
:::

::::sheet
### CI, continuous delivery và continuous deployment
CI build và test mỗi commit. Continuous delivery giữ cho `main` luôn sẵn sàng phát hành, chỉ chờ người duyệt, còn continuous deployment tự đưa lên production.

| | Tự động tới | Hợp với |
| --- | --- | --- |
| CI | build + test mỗi commit | mọi team |
| Delivery | staging, prod chờ duyệt | đa số team backend |
| Deployment | production | web nhiều deploy mỗi ngày |

### Thứ tự các bước trong pipeline
Bước chạy nhanh và hay lỗi được xếp trước. PR chỉ build và test, `main` build thêm image và deploy staging, tag `v1.4.0` promote đúng image đó.

```mermaid
flowchart TD
  PR["Pull request"] --> BT["Compile, unit, Testcontainers, static analysis"]
  M["Push main"] --> BT
  BT --> IMG["Build image, quét, push sha-commit"]
  IMG --> STG["Deploy staging"]
  TAG["Tag v1.4.0"] --> PRO["Gắn tag 1.4.0 cho digest đã có"]
  PRO --> PROD["Duyệt rồi deploy production"]
```

### Build image một lần, promote cùng digest
Image được build một lần từ `main`, sau đó staging và production cùng chạy **digest** đó. Các môi trường chỉ khác cấu hình.

- Image mang tag cố định `sha-<commit>`, khi phát hành thêm tag `1.4.0`
- Không deploy tag `latest`
- Quét lỗ hổng trước khi push image
- Build lại từng môi trường khiến production chạy image chưa test

### Bảo vệ secret trong CI bằng OIDC
Với **OIDC**, GitHub cấp token ngắn hạn để job đổi lấy quyền tạm trên cloud, nên repo không lưu key dài hạn.

```yaml
permissions:
  contents: read
  id-token: write   # cho OIDC
jobs:
  deploy:
    environment: production
```

### Flyway migration và rollback
Flyway chạy trước khi pod mới lên, nên pod cũ và pod mới cùng dùng schema mới. Migration vì thế phải **tương thích ngược**, đổi tên cột thì theo **expand and contract**.

| Tình huống | Cách xử lý |
| --- | --- |
| Code lỗi | Deploy lại digest cũ |
| Tính năng mới sai logic | Tắt feature flag trước |
| Migration sai | Viết migration mới để sửa |
| Đổi tên cột | Tách qua nhiều release |

### Ghi nhớ
- Rollback code không đưa database về schema cũ.
- Đưa job test vào required status check của `main`.
- DORA đo tần suất deploy, lead time, tỉ lệ deploy lỗi và thời gian khôi phục.
- PR nên có kết quả trong khoảng 10 phút.
- Bot mở PR, AI viết nhận xét, người trong team approve.
### Điểm phỏng vấn
- Vì sao build một lần rồi promote? → Để production chạy đúng image đã test.
- Quản lý secret trong CI thế nào? → Dùng environment secrets, OIDC và `permissions` tối thiểu.
- Deploy lỗi sau khi đã chạy migration? → Deploy lại digest cũ, sửa schema bằng migration mới.
### Lỗi thường gặp
- Gọi action bên thứ ba theo tag, vì tag có thể bị trỏ sang code độc hại.
- Sửa file migration đã chạy, khiến Flyway báo checksum mismatch.
- Dùng `pull_request_target` để build code từ fork trong job có secret.
::::

Team gắn tag `v1.4.0`, pipeline chạy, và 30% request trên production trả 500. Staging hôm qua xanh từ đầu tới cuối, cùng một commit. Mọi người rollback về bản cũ, mất 20 phút, và vẫn lỗi.

Sự cố này có hai nguyên nhân riêng biệt. Xử lý xong cả hai, bạn có gần đủ một pipeline đáng tin.

## Build image một lần, dùng cùng digest cho mọi môi trường

Nguyên nhân thứ nhất là job production build lại image từ đầu. Cùng commit, nhưng một dependency dạng SNAPSHOT đã có bản mới từ tối hôm trước, và Maven kéo bản mới đó về. Image chạy trên production vì vậy chưa từng được test.

Cách sửa là chỉ build image một lần, lúc code vào `main`, và gắn tag theo commit: `sha-<commit>`. Staging chạy image đó. Khi phát hành, job promote tìm đúng digest ấy, dán thêm nhãn `1.4.0` rồi deploy theo digest. Hai môi trường chỉ khác nhau ở cấu hình.

```mermaid
flowchart LR
  PR["PR: dev hoặc bot"] --> G["Gate máy: test, quét, AI review"]
  G --> H{"Người approve"}
  H --> IMG["Image sha-commit, build một lần"]
  IMG --> ENV["Staging rồi production, cùng digest"]
```

Cũng vì lý do này mà đừng deploy tag `latest`. Hôm nay nó trỏ vào bản này, mai trỏ bản khác, tới lúc cần rollback thì không biết bản trước là image nào.

## Rollback code không hoàn tác được migration

Nguyên nhân thứ hai nằm ở database. Bản `v1.4.0` có một migration đổi tên cột. Code cũ quay lại, đi tìm tên cột cũ, và cột đó không còn nữa. Rollback code không đưa database về schema cũ.

Flyway chạy trước khi pod mới lên, trong lúc pod cũ còn phục vụ. Nên câu hỏi cho mỗi migration là: bản đang chạy có dùng được schema mới này không? Thêm cột thì được. Đổi tên hay xoá cột thì phải tách ra nhiều lần phát hành, thêm cái mới trước, bỏ cái cũ sau cùng. Cách làm đó gọi là expand and contract, bài tập 2 bên dưới đi qua từng bước. Lỡ có migration sai thì viết một migration mới để sửa, đừng sửa file đã chạy, Flyway sẽ báo checksum mismatch.

## Pipeline của PR chỉ chạy test và static analysis

Ở PR, mình chỉ muốn biết code có đúng không, và biết sớm. Bước chạy nhanh và hay lỗi đứng trước: compile, unit test, rồi Testcontainers và static analysis. Image, quét lỗ hổng và deploy để dành cho `main`.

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

Đưa `build-test` vào danh sách required status check của `main`, vì một job đỏ mà vẫn merge được thì không ngăn được lỗi nào. Chặn bằng những thứ rõ đúng sai như test, lỗi mới trong code mới, hay CVE nặng đã có bản vá. Đừng chặn vì sở thích đặt tên, mọi người sẽ tìm cách né cả những luật quan trọng.

Nếu PR phải chờ 25 phút thì người ta sẽ gộp việc thành PR to cho đỡ chờ, và PR to thì không ai đọc kỹ. Cố giữ quanh 10 phút.

::::deep[Rút PR từ 25 phút xuống]
Xem bước nào lâu nhất trước đã. Thường thời gian nằm ở mấy chỗ sau.

Tải dependency thì bật `cache: maven`, từ vài phút còn vài chục giây. Test khởi động PostgreSQL cho từng class thì cho cả suite dùng chung một container (`static` ở base class, giữ nguyên Spring context), 40 lần khởi động còn một. Static analysis tách ra job riêng chạy song song. Đặt `concurrency` với `cancel-in-progress` để lần push sau huỷ lần chạy trước. Ở `main`, Dockerfile chỉ chép jar đã test vào, không chạy `mvn package` lần nữa.

Đừng bỏ integration test khỏi PR để lấy tốc độ. Lỗi SQL khi đó chỉ lộ ra sau merge, và `main` đỏ thì cả team đứng chờ.
::::

## Ghim GitHub Actions theo commit SHA để bảo vệ secret

Mỗi dòng `uses:` là code của người khác chạy trong job của bạn, đọc được những gì job đọc được. Chủ repo của action có thể trỏ một tag như `@v4` sang commit khác. Tháng 3/2025, phần lớn tag của `tj-actions/changed-files` bị trỏ sang một commit in secret ra log, repo nào gọi theo tag đều có thể bị lộ secret.

Ghim action bên ngoài theo commit SHA đủ 40 ký tự, để số version trong comment cho bot còn cập nhật được. Mở đầu workflow bằng `permissions: contents: read`, job nào cần hơn thì xin riêng. Đăng nhập cloud thì dùng OIDC: GitHub cấp một token có hạn vài phút để đổi lấy quyền tạm, không còn access key dài hạn để lộ. Tránh `pull_request_target` rồi checkout code của PR, vì khi đó code của người lạ chạy trong job đọc được secret của bạn.

## Dependabot và AI review không thay người duyệt PR

Dependabot hoặc Renovate mở PR nâng version, AI đọc PR trước và chỉ ra lỗi rõ ràng, chỗ thiếu test, chỗ lộ secret. Cả hai đáng bật. Bản vá nhỏ qua hết check thì cho tự merge cũng được. Bản major, Spring Boot, JDK và base image thì cần người đọc changelog, và nhận xét của AI không được tính là một approve.

Nút duyệt trước production cũng vậy. Giữ nó nếu team thật sự cần chọn giờ phát hành, như ngân hàng hay thanh toán. Còn nếu ai cũng bấm mà không nhìn, hãy đo tỉ lệ deploy lỗi và thời gian khôi phục, rồi cân nhắc bỏ bước duyệt để deploy tự động.

## Bài tập

### Bài 1: Duyệt workflow deploy production do AI sửa

AI sửa job production và ghi: "nhanh hơn, không phải chờ job promote, vẫn an toàn vì có cache". Tìm lỗi và sửa.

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
Job này build lại image ở production, đúng lỗi đã nêu ở đầu bài. Cache làm build nhanh hơn, còn kết quả vẫn có thể khác bản đã test. Giữ job `promote`, tìm digest theo `sha-<commit>` rồi deploy digest đó.

Nó deploy `latest`, nên lúc cần rollback không xác định được image của bản trước. Bước quét chạy sau khi image đã push, lại thiếu `exit-code: '1'`, nên tìm ra lỗ hổng thì job vẫn chạy tiếp. Các action gọi theo tag trong một job đọc được secret production, mà job này không khai `permissions` riêng.

Muốn kiểm tra sau khi sửa, lấy digest đang chạy bằng `kubectl -n orders get deploy orders-service -o jsonpath='{..image}'` và so với digest đã lên staging từ cùng commit.
::::

### Bài 2: Duyệt migration đổi tên cột

Bảng `orders` có cột `customer_name`, cần đổi thành `full_name`. Service chạy 3 pod, rolling update, và phải rollback được một bản. AI viết `ALTER TABLE orders RENAME COLUMN customer_name TO full_name;`, ghi "không downtime vì lệnh chạy tức thì". Tìm lỗi và viết lại kế hoạch.

::::deep[Lời giải Bài 2]
Lệnh chạy tức thì thật. Nhưng ngay sau đó, những pod cũ còn đang chạy sẽ lỗi vì không thấy `customer_name`, và bản cũ khi rollback cũng lỗi y như vậy. Tách thành ba lần phát hành:

1. Thêm cột: `ADD COLUMN full_name varchar(200)`. Code ghi cả hai cột, đọc `COALESCE(full_name, customer_name)`.
2. Chép dữ liệu: `UPDATE orders SET full_name = customer_name WHERE full_name IS NULL`, chạy theo lô. Code chuyển sang đọc `full_name` và ngừng ghi cột cũ. Rollback về bản trước vẫn ổn, vì bản đó đọc `full_name` trước.
3. Bỏ cột: khi không còn bản nào đọc `customer_name` thì `DROP COLUMN`.
::::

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
