---
title: GitHub Actions
goal: Mỗi lần push, GitHub tự chạy hết test, và chỉ build image khi mọi test đều qua.
minutes: 40
---

Sáu giờ kém mười, bạn sửa một câu báo lỗi, thấy nhỏ quá nên push luôn không chạy test. Sáng hôm sau `main` hỏng, và người phát hiện là một người khác vừa kéo code về.

Ai cũng có lúc quên, nên các nhóm thường để một máy khác tự chạy test mỗi khi có code mới. Việc này gọi là CI (continuous integration), và GitHub có sẵn dịch vụ để làm, tên là GitHub Actions.

## Viết workflow GitHub Actions để tự động chạy test

Tạo nhánh `them-ci`, rồi tạo file dưới đây. Phải đúng đường dẫn, vì GitHub chỉ tìm ở `.github/workflows`:

```yaml file=".github/workflows/ci.yml"
name: CI

on:
  push:
    branches: [main]
  pull_request:

permissions:
  contents: read

jobs:
  test:
    runs-on: ubuntu-latest
    timeout-minutes: 15
    steps:
      - uses: actions/checkout@v7
      - uses: actions/setup-java@v6
        with:
          distribution: temurin
          java-version: 25
          cache: maven
      # The runner has Docker, so Testcontainers can start a real PostgreSQL.
      - run: ./mvnw -B verify
```

Cả file là một workflow, tức là quy trình tự động GitHub chạy giúp bạn. `on` quy định khi nào chạy: khi có commit mới trên `main`, và khi có pull request. `permissions` chỉ cho workflow đọc code.

Trong `jobs` có một job (công việc) tên `test`, chạy lần lượt từng bước (step). Dòng `uses` dùng một bước người khác viết sẵn, gọi là action: `checkout` tải code của bạn về, `setup-java` cài JDK 25 và giữ lại thư viện Maven đã tải cho lần sau. Dòng `run` là lệnh bạn tự viết. `verify` biên dịch, chạy mọi test và đóng gói file jar, còn `-B` bảo Maven đừng dừng lại để hỏi.

Push nhánh và mở pull request:

```bash
git add .github
git commit -m "Run the tests on every push"
git push -u origin them-ci
gh pr create --fill
gh pr checks --watch
```

Lệnh cuối đợi rồi báo kết quả: xanh là đạt, đỏ là có lỗi. Muốn đọc log từng bước thì vào trang PR, bấm vào `test`.

Nếu bạn dùng Windows, lần đầu hay gặp lỗi `./mvnw: Permission denied`. Linux chỉ chạy file có quyền thực thi (execute), mà Windows không có quyền này nên Git chưa ghi lại. Bật một lần rồi commit:

```bash
git update-index --chmod=+x mvnw
```

## Runner chạy job trên máy ảo mới và báo lỗi qua exit code

Máy chạy job gọi là runner, ở đây là máy ảo Linux tạo riêng cho job này và bị xoá khi job xong. Nó không có database của bạn, không có `.env`, không có file bạn quên commit. Vì vậy test đạt trên runner đáng tin hơn test đạt trên máy bạn.

Runner không đọc chữ trong log để biết test hỏng. Nó xem mã thoát (exit code): lệnh nào kết thúc cũng trả về một số, 0 là thành công. Khi có test hỏng, Maven trả về số khác 0, step đó đỏ, các step sau bị bỏ qua, và cả job đỏ.

Test lúc đạt lúc hỏng dù code không đổi thì đừng bấm chạy lại cho tới khi xanh. Thường nó có lỗi thật, ví dụ phụ thuộc giờ chạy hoặc thứ tự các test.

## Build Docker image và đẩy lên GHCR sau khi test đạt

Thêm job thứ hai để build image và đưa lên GHCR, kho chứa image (registry) của GitHub. YAML hiểu cấu trúc qua khoảng thụt đầu dòng, nên `image` phải thụt vào đúng bằng `test`. Lệch một dấu cách là GitHub báo `Invalid workflow file` ở tab Actions.

```yaml file=".github/workflows/ci.yml"
  image:
    needs: test
    if: github.event_name == 'push'
    runs-on: ubuntu-latest
    timeout-minutes: 15
    permissions:
      contents: read
      packages: write
    steps:
      - uses: actions/checkout@v7
      - uses: docker/setup-buildx-action@v4
      - uses: docker/login-action@v4
        with:
          registry: ghcr.io
          username: ${{ github.actor }}
          password: ${{ secrets.GITHUB_TOKEN }}
      # Makes the tags, and turns the repository name into lower case, which an image name must be.
      - uses: docker/metadata-action@v6
        id: meta
        with:
          images: ghcr.io/${{ github.repository }}
          tags: |
            type=raw,value=latest
            type=sha,format=long,prefix=
      - uses: docker/build-push-action@v7
        with:
          context: .
          push: true
          tags: ${{ steps.meta.outputs.tags }}
          labels: ${{ steps.meta.outputs.labels }}
          cache-from: type=gha
          cache-to: type=gha,mode=max
```

Dòng quan trọng là `needs: test`: job `image` chỉ chạy khi job `test` đạt, nên code có test hỏng không thành image. Dòng `if` giới hạn thêm: chỉ push vào `main` mới tạo image.

```mermaid
flowchart LR
    A["git push"] --> B["GitHub đọc ci.yml"]
    B --> C["Runner 1: test"]
    C -->|"xanh"| D["Runner 2: image"]
    C -->|"đỏ"| E["Dừng, báo lỗi"]
    D --> F["GHCR"]
```

Hai job là hai máy khác nhau, nên `image` phải `checkout` lại từ đầu. Runner mới không giữ gì từ lần trước, nên `cache-from` và `cache-to` lưu các layer (các lớp tạo nên image) để lần sau build nhanh hơn.

`GITHUB_TOKEN` là mật khẩu tạm GitHub tự tạo cho mỗi job và huỷ khi job xong, bạn không phải lưu gì. Mỗi image có hai tag (nhãn phiên bản): `latest` và mã commit. `latest` luôn chuyển sang bản mới nhất, còn mã commit cho biết image được build từ code nào.

Repo public được dùng runner tiêu chuẩn của GitHub miễn phí. Repo private có một số phút miễn phí mỗi tháng, dùng hết thì job không chạy nữa, trừ khi bạn trả thêm tiền.

## Tự làm

1. Tạo workflow chỉ có job `test`, mở PR, đợi xanh.
2. Trên nhánh đó, cố ý làm sai một điều kiện kiểm tra: trong `rejectFutureDate` đổi `isAfter` thành `isBefore`. Commit, push. PR phải đỏ, và log ghi đúng tên test hỏng.
3. Sửa lại, push, đợi xanh.
4. Thêm job `image`, push, rồi merge PR.

Bạn đã đúng khi:

- Trong PR, `image` ghi Skipped. Sau khi merge, tab Actions có `test` rồi `image` đều xanh.
- Trang GitHub của bạn, mục Packages, có image với hai tag: `latest` và một mã 40 ký tự. Mã đó trùng với `git log -1 --format=%H` trên `main` mới nhất.

## Tự kiểm tra

::::deep[Vì sao CI cần chạy trên pull request, không chỉ trên `main`?]
Chạy trên `main` thì lúc biết, code lỗi đã được gộp. Chạy trên PR thì bạn biết trước khi gộp.
::::

::::deep[Test xanh trên máy bạn nhưng đỏ trên CI. Nghĩ tới những gì?]
Những thứ máy bạn có mà repo không có: file quên commit, biến môi trường, database đang bật sẵn. Sau đó là khác biệt về múi giờ và hệ điều hành.
::::

::::deep[Vì sao image cần tag là mã commit khi đã có `latest`?]
`latest` luôn chuyển sang bản mới. Khi bản mới có lỗi, bạn cần tag của bản cũ để chạy lại nó.
::::

## Khi phỏng vấn hỏi

:::interview[CI trong dự án của bạn làm những gì?]{level=junior}
**Với mỗi pull request, một máy ảo mới biên dịch code và chạy hết test, kể cả test với PostgreSQL thật. Khi gộp vào `main`, CI chạy lại test, rồi build image và đẩy lên registry.**

Job build image chỉ chạy khi job test đạt, nên code có test hỏng không thành image. Mỗi image có tag là mã commit, nhờ vậy em biết bản nào đang chạy và quay lại bản cũ được.
:::
