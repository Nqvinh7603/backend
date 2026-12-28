---
title: GitHub Actions
goal: Mỗi lần push, một máy khác tự chạy hết test, và chỉ khi xanh mới đóng image.
minutes: 40
---

Bạn có test, nhưng phải tự nhớ chạy. Một hôm vội, bạn push luôn, và `main` hỏng mà không ai biết. Cũng có khi test xanh trên máy bạn vì máy bạn có sẵn một thứ mà repo thiếu.

## Nói dễ hiểu

**CI** (continuous integration) là để một máy khác tự build và chạy test mỗi khi code thay đổi. **GitHub Actions** là dịch vụ làm việc đó, đọc file YAML nằm ngay trong repo.

| Từ | Là gì |
| --- | --- |
| **Workflow** | Cả file: khi nào chạy, làm gì |
| **Job** | Một nhóm việc, chạy trên một máy riêng |
| **Step** | Một việc trong job, làm lần lượt |
| **Runner** | Cái máy chạy job. GitHub cho mượn, xong thì bỏ |
| **Action** | Một step người khác viết sẵn, gọi bằng `uses` |

## Viết thử

**Bước 1.** Tạo nhánh `them-ci`, rồi tạo file này. Đường dẫn phải đúng, vì GitHub chỉ tìm ở `.github/workflows`:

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

- `on`: chạy khi có commit mới trên `main`, và khi có pull request.
- `permissions`: workflow chỉ được đọc code. Cần thêm quyền gì thì job đó tự xin.
- `checkout` tải code của bạn về runner. Runner mới tinh, chưa có gì.
- `setup-java` cài JDK 25. `cache: maven` giữ lại thư viện đã tải cho lần sau.
- `verify` biên dịch, chạy mọi test rồi đóng jar. `-B` tắt các câu hỏi, vì không có ai ngồi đó trả lời.

**Bước 2.** Push nhánh và mở pull request:

```bash
git add .github
git commit -m "Run the tests on every push"
git push -u origin them-ci
gh pr create --fill
gh pr checks --watch
```

Lệnh cuối đợi và báo kết quả. Trên trang PR, bấm vào `test` để đọc log từng bước.

**Bước 3.** Thêm job thứ hai, đóng image và đưa lên **GHCR**, registry của GitHub. Nó ngang hàng với `test`:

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

- `needs: test`: test đỏ thì job này không chạy.
- `if`: chỉ chạy khi push vào `main`. Pull request không tạo image.
- `GITHUB_TOKEN`: GitHub tự tạo cho mỗi job và huỷ khi job xong. Bạn không phải cất gì.
- Mỗi image có hai tên: `latest`, và mã commit. Nhờ mã commit, bạn biết image nào ra từ code nào.
- `cache-from`, `cache-to`: cất các layer cho lần sau, vì runner nào cũng bắt đầu từ trống.

## Bên trong máy

```mermaid
flowchart LR
    A["git push"] --> B["GitHub đọc ci.yml"]
    B --> C["Runner 1: test"]
    C -->|"xanh"| D["Runner 2: image"]
    C -->|"đỏ"| E["Dừng, báo lỗi"]
    D --> F["GHCR"]
```

Runner là một máy ảo Linux vừa được tạo ra cho job này. Nó không có database của bạn, không có `.env`, không có JDK bạn cài. Thứ gì không nằm trong repo hay trong workflow thì không tồn tại. Vì vậy CI xanh nói được nhiều hơn "chạy trên máy tôi".

Hai job là hai máy khác nhau, nên job `image` phải `checkout` lại từ đầu.

Máy biết đỏ hay xanh bằng **mã thoát** (exit code): mỗi lệnh kết thúc trả về một số, 0 là ổn. Maven có test hỏng thì trả số khác 0. Step đỏ, các step sau bị bỏ qua, job đỏ.

## Chỗ hay sai

**`./mvnw: Permission denied`.** Linux đòi file có quyền "được chạy", còn Windows không có quyền đó để ghi vào Git. Bật một lần rồi commit:

```bash
git update-index --chmod=+x mvnw
```

**Sai một dấu cách.** YAML hiểu cấu trúc qua khoảng thụt đầu dòng. Job `image` phải thụt đúng bằng `test`. Sai thì GitHub báo `Invalid workflow file` ở tab **Actions**.

**Test đỏ, chạy lại tới khi xanh.** Test lúc xanh lúc đỏ là có lỗi thật, thường do giờ giấc hoặc thứ tự chạy. Tìm nguyên nhân, đừng bấm lại.

Repo public dùng runner thường của GitHub miễn phí. Repo private có một số phút miễn phí mỗi tháng.

## Tự làm

1. Làm bước 1 và 2, đợi `test` xanh.
2. Trên nhánh đó, làm hỏng một luật: trong `rejectFutureDate` đổi `isAfter` thành `isBefore`. Commit, push. PR phải **đỏ**, và log chỉ đúng test hỏng.
3. Sửa lại, push, đợi xanh.
4. Thêm job `image`, push, rồi merge PR.

Bạn đã đúng khi:

- Trong PR, `image` ghi **Skipped**. Sau khi merge, tab **Actions** có `test` rồi `image` đều xanh.
- Trang GitHub của bạn, mục **Packages**, có image với hai tag: `latest` và một mã 40 ký tự. Mã đó trùng với `git log -1 --format=%H` trên `main` mới nhất.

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
