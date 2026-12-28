---
title: GitHub và pull request
goal: Đưa code lên GitHub, gộp thay đổi qua pull request, và không để lộ mật khẩu.
minutes: 35
---

Mọi commit của bạn đang nằm trên một chiếc máy. Máy hỏng là mất hết. Nhà tuyển dụng không xem được code, cũng không ai góp ý được.

## Nói dễ hiểu

Git là chương trình trên máy bạn. **GitHub** là trang web cất thêm một bản repo và cho người khác vào xem. Bản ở nơi khác gọi là **remote**, thường tên là `origin`.

| Từ | Nghĩa |
| --- | --- |
| **push** | Gửi commit từ máy lên remote |
| **pull** | Lấy commit từ remote về rồi gộp vào nhánh đang đứng |
| **clone** | Chép cả repo, kèm lịch sử, về máy |
| **pull request** (PR) | Đề nghị gộp một nhánh, có chỗ xem diff và góp ý |

## Viết thử

**Bước 1: đăng nhập.** Tạo tài khoản ở [github.com](https://github.com), rồi cài `gh`, công cụ dòng lệnh của GitHub. Windows: `winget install --id GitHub.cli`. macOS, Linux: xem [cli.github.com](https://cli.github.com). Mở cửa sổ mới:

```bash skip
gh auth login
```

Chọn `GitHub.com`, `HTTPS`, trả lời `Y` khi hỏi dùng tài khoản này cho Git, rồi `Login with a web browser`.

**Bước 2: tạo repo và push.** Repo nháp này chỉ có `README.md`, bài giới thiệu mà GitHub hiện ở trang đầu của repo:

```bash
mkdir nhap-github
cd nhap-github
git init
```

```output
Initialized empty Git repository in /Users/lan/nhap-github/.git/
```

```text file="README.md"
# Sổ chi tiêu

Ghi khoản chi mỗi ngày và báo cáo theo tháng.
```

```bash
git add README.md
git commit -m "Thêm README"
```

```output
[main (root-commit) b8b7183] Thêm README
 1 file changed, 3 insertions(+)
 create mode 100644 README.md
```

Tạo repo trên GitHub. `--private` là chỉ bạn xem được, `--public` là ai cũng xem được:

```bash skip
gh repo create nhap-github --private --source=. --remote=origin
```

Lệnh này cũng khai báo `origin` cho repo trên máy. Dưới đây, `tenban` là tên tài khoản của bạn:

```bash
git remote -v
git push -u origin main
```

```output
origin	https://github.com/tenban/nhap-github.git (fetch)
origin	https://github.com/tenban/nhap-github.git (push)
To https://github.com/tenban/nhap-github.git
 * [new branch]      main -> main
branch 'main' set up to track 'origin/main'.
```

`-u` ghi nhớ `main` đi với `origin/main`, từ sau chỉ cần `git push`. Các dòng đếm khác bỏ qua được.

**Bước 3: làm trên nhánh, mở PR.**

```bash
git switch -c cach-chay
```

```output
Switched to a new branch 'cach-chay'
```

Sửa `README.md`, `#` là tiêu đề, `##` là tiêu đề nhỏ:

```text file="README.md"
# Sổ chi tiêu

Ghi khoản chi mỗi ngày và báo cáo theo tháng.

## Cách chạy

Cần JDK 25. Chạy: java Main.java
```

```bash
git add README.md
git commit -m "Hướng dẫn cách chạy"
git push -u origin cach-chay
```

```output
[cach-chay a6ad8ad] Hướng dẫn cách chạy
 1 file changed, 4 insertions(+)
To https://github.com/tenban/nhap-github.git
 * [new branch]      cach-chay -> cach-chay
branch 'cach-chay' set up to track 'origin/cach-chay'.
```

`--fill` lấy tên và mô tả của PR từ commit:

```bash skip
gh pr create --fill
```

Mở link mà lệnh in ra, vào **Files changed** đọc từng dòng như đọc code của người khác. Việc này gọi là **review**. Ổn thì bấm **Merge pull request**, **Confirm merge**, rồi **Delete branch**.

**Bước 4: lấy về máy.**

```bash
git switch main
git pull
git branch -d cach-chay
```

```output
Switched to branch 'main'
Your branch is up to date with 'origin/main'.
From https://github.com/tenban/nhap-github
   b8b7183..4082253  main       -> origin/main
Updating b8b7183..4082253
Fast-forward
 README.md | 4 ++++
 1 file changed, 4 insertions(+)
Deleted branch cach-chay (was a6ad8ad).
```

Sang máy khác thì clone:

```bash
cd ..
git clone https://github.com/tenban/nhap-github.git ban-sao
```

```output
Cloning into 'ban-sao'...
```

## Bên trong máy

```mermaid
flowchart LR
    A["main trên máy"] -->|"switch -c"| B["Nhánh trên máy"]
    B -->|"push"| C["Nhánh trên GitHub"]
    C -->|"PR: đọc, góp ý, merge"| D["main trên GitHub"]
    D -->|"pull"| A
```

Ở bước 4, Git báo `up to date with 'origin/main'` dù GitHub đã có commit mới. Vì `origin/main` là ghi chép **trên máy bạn** về lần liên lạc gần nhất. `git pull` mới hỏi GitHub: nó tải commit còn thiếu, dời `origin/main`, rồi merge vào `main`.

Khi push, Git gửi commit mà GitHub chưa có, rồi xin dời tên nhánh ở đó. GitHub chỉ đồng ý khi commit mới nối tiếp commit cũ. Nhờ vậy bạn không lỡ đè mất việc của người khác.

## Chỗ hay sai

**Đẩy mật khẩu lên.** Đừng push mật khẩu, khoá API (chuỗi bí mật để gọi một dịch vụ dưới tên bạn), file `.env` hay dữ liệu riêng của ai. Xoá file rồi commit không cứu được, vì commit cũ vẫn giữ nó. Đã push thì coi như lộ: **đổi mật khẩu, huỷ khoá cũ ngay**, rồi mới dọn.

**Push bị từ chối** (`rejected`, `fetch first`). GitHub có commit mà máy bạn chưa có. Chạy `git pull --no-rebase --no-edit` để gộp, rồi push lại. Đừng thêm `--force`: nó làm nhánh trên GitHub mất các commit kia.

**PR quá to.** Mỗi PR một việc, để người đọc xem hết trong một lần. Lời ghi commit nói rõ đã đổi gì: "Chặn số tiền âm", không phải "sửa code".

### Khi để AI viết code

AI agent tự sửa file và chạy lệnh thay bạn. Cho nó làm trên một nhánh riêng. Trước khi merge, xem `git status` để thấy file lạ, và `git diff main` để đọc mọi dòng đã đổi. Còn dòng chưa hiểu thì chưa merge.

## Tự làm

Đưa Sổ chi tiêu thật lên GitHub.

1. Viết `README.md`: chương trình làm gì, cách chạy, một ví dụ gõ vào và kết quả.
2. Chạy `git log --oneline -- "*.env" "*.csv"`. Không in gì là được. Có in thì xoá thư mục `.git`, sửa `.gitignore`, rồi `git init` và commit lại.
3. Tạo repo `so-chi-tieu` với `--public`, rồi push `main`.
4. Tạo nhánh, sửa một việc nhỏ, mở PR có mô tả: đổi gì, đã thử thế nào.
5. Đọc **Files changed**, merge, rồi pull.

**Bạn đã làm đúng khi**:

- `git status` báo `up to date with 'origin/main'` và `working tree clean`.
- `git log --oneline --graph` có `Merge pull request #1` ở trên cùng.
- Mở link repo trong cửa sổ ẩn danh thì thấy README, không thấy `.idea` hay file `.csv`.

## Tự kiểm tra

::::deep[Bạn commit ba lần, chưa push thì máy hỏng. GitHub còn gì?]
Chỉ còn tới lần push cuối. Commit chỉ ghi vào repo trên máy.
::::

::::deep[Repo để private thì commit mật khẩu có sao không?]
Có. Ai được mời vào đều đọc được, và một ngày repo có thể thành public. Bí mật phải nằm ngoài Git.
::::

::::deep[Làm một mình thì mở PR để làm gì?]
Để đọc lại toàn bộ thay đổi trước khi vào `main`, và giữ lại lý do của nó.
::::

## Khi phỏng vấn hỏi

:::interview[Bạn lỡ push mật khẩu database lên GitHub. Làm gì trước?]{level=junior}
**Đổi mật khẩu ngay, vì đã push là coi như lộ.**

Xoá file hay xoá lịch sử không lấy lại được bản người khác đã tải. Đổi xong thì báo cho nhóm, xem mật khẩu cũ có bị ai dùng không, rồi đưa nó ra khỏi code.
:::
