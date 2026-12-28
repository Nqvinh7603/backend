---
title: GitHub Actions
goal: Mỗi lần push, một máy khác tự chạy hết test, và chỉ khi xanh mới đóng image.
minutes: 40
---

Sáu giờ kém mười, bạn sửa một câu báo lỗi, thấy nhỏ quá nên push luôn không chạy test. Sáng hôm sau `main` hỏng, và người phát hiện là một người khác vừa kéo code về.

Quên thì ai cũng quên. Để khỏi phải nhớ, giao việc chạy test cho một chiếc máy khác, cứ có code mới là nó chạy. Việc này gọi là CI (continuous integration), và GitHub có sẵn dịch vụ làm nó, tên là GitHub Actions.

## Nhờ một máy khác chạy test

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

Cả file là một workflow. `on` nói khi nào chạy: có commit mới trên `main`, và có pull request. `permissions` chỉ cho nó đọc code.

Trong `jobs` có một job tên `test`, làm lần lượt từng step. Dòng `uses` gọi một step người khác viết sẵn, tên là action: `checkout` tải code của bạn về, `setup-java` cài JDK 25 và giữ lại thư viện Maven đã tải cho lần sau. Dòng `run` là lệnh của bạn. `verify` biên dịch, chạy mọi test rồi đóng jar, còn `-B` tắt các câu hỏi, vì không có ai ngồi đó trả lời.

Push nhánh và mở pull request:

```bash
git add .github
git commit -m "Run the tests on every push"
git push -u origin them-ci
gh pr create --fill
gh pr checks --watch
```

Lệnh cuối đợi và báo kết quả. Muốn đọc log từng bước thì vào trang PR, bấm vào `test`.

Làm trên Windows thì lần đầu hay đỏ với câu `./mvnw: Permission denied`. Linux đòi file có quyền "được chạy", mà Windows không có quyền đó để ghi vào Git. Bật một lần rồi commit:

```bash
git update-index --chmod=+x mvnw
```

## Chiếc máy đó không biết gì về bạn

Máy chạy job gọi là runner, một máy ảo Linux vừa được tạo ra cho riêng job này, xong thì bỏ. Nó không có database của bạn, không có `.env`, không có file bạn quên commit. Vì vậy test xanh ở đó đáng tin hơn xanh trên máy bạn.

Runner không đọc chữ trong log để biết test hỏng. Nó nhìn mã thoát (exit code): lệnh nào kết thúc cũng trả về một số, 0 là ổn. Có test hỏng thì Maven trả số khác 0, step đó đỏ, các step sau bị bỏ qua, và cả job đỏ.

Gặp test lúc xanh lúc đỏ, đừng bấm chạy lại cho tới khi xanh. Thường nó có lỗi thật, về giờ giấc hoặc thứ tự chạy.

## Xanh rồi mới đóng image

Thêm job thứ hai để build image và đưa lên GHCR, registry của GitHub. YAML hiểu cấu trúc qua khoảng thụt đầu dòng, nên `image` phải thụt đúng bằng `test`. Lệch một dấu cách là GitHub báo `Invalid workflow file` ở tab Actions.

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

Dòng quan trọng là `needs: test`: test đỏ thì job này không chạy, code hỏng không thành image. Dòng `if` giới hạn thêm, chỉ push vào `main` mới tạo image, pull request thì không.

```mermaid
flowchart LR
    A["git push"] --> B["GitHub đọc ci.yml"]
    B --> C["Runner 1: test"]
    C -->|"xanh"| D["Runner 2: image"]
    C -->|"đỏ"| E["Dừng, báo lỗi"]
    D --> F["GHCR"]
```

Hai job là hai máy khác nhau, nên `image` phải `checkout` lại từ đầu. Vì runner nào cũng trống, `cache-from` và `cache-to` cất các layer lại cho lần sau.

`GITHUB_TOKEN` là mật khẩu GitHub tự tạo cho mỗi job và huỷ khi job xong, bạn không phải cất gì. Mỗi image có hai tên, `latest` và mã commit. `latest` luôn bị bản mới ghi đè, còn mã commit cho biết image nào ra từ code nào.

Repo public dùng runner thường của GitHub miễn phí. Repo private có một số phút miễn phí mỗi tháng, hết thì job không chạy nữa, trừ khi bạn trả thêm tiền.

## Tự làm

1. Tạo workflow chỉ có job `test`, mở PR, đợi xanh.
2. Trên nhánh đó, làm hỏng một luật: trong `rejectFutureDate` đổi `isAfter` thành `isBefore`. Commit, push. PR phải đỏ, và log chỉ đúng test hỏng.
3. Sửa lại, push, đợi xanh.
4. Thêm job `image`, push, rồi merge PR.

Bạn đã đúng khi:

- Trong PR, `image` ghi Skipped. Sau khi merge, tab Actions có `test` rồi `image` đều xanh.
- Trang GitHub của bạn, mục Packages, có image với hai tag: `latest` và một mã 40 ký tự. Mã đó trùng với `git log -1 --format=%H` trên `main` mới nhất.

## Tự kiểm tra

::::deep[Vì sao CI cần chạy trên pull request, không chỉ trên `main`?]
Trên `main` thì đã muộn, lỗi vào rồi. Chạy ở PR thì bạn biết trước khi gộp.
::::

::::deep[Test xanh trên máy bạn nhưng đỏ trên CI. Nghĩ tới những gì?]
Thứ máy bạn có mà repo không có: file quên commit, biến môi trường, database đang bật sẵn. Sau đó là khác biệt về múi giờ và hệ điều hành.
::::

::::deep[Vì sao image cần tag là mã commit khi đã có `latest`?]
`latest` luôn bị ghi đè bởi bản mới. Khi bản mới hỏng, bạn cần gọi đúng tên bản cũ để quay lại.
::::

## Khi phỏng vấn hỏi

:::interview[CI trong dự án của bạn làm những gì?]{level=junior}
**Mỗi pull request, một máy sạch biên dịch và chạy hết test, kể cả test với PostgreSQL thật. Gộp vào `main` thì nó chạy lại, rồi đóng image và đưa lên registry.**

Job đóng image cần job test xanh, nên bản hỏng không thành image. Mỗi image mang mã commit, nhờ vậy em biết bản nào đang chạy và quay lại được.
:::
