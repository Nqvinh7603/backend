---
title: GitHub và pull request
goal: Đưa code lên GitHub, gộp thay đổi qua pull request, và không để lộ mật khẩu.
minutes: 35
---

Một buổi chiều ly cà phê đổ lên laptop, máy hỏng luôn. Sổ chi tiêu với ba mươi commit chỉ nằm trong máy đó. Git giữ đủ lịch sử, nhưng giữ ngay trên chiếc máy vừa hỏng.

GitHub là trang web lưu thêm một bản repo của bạn trên mạng. Máy hỏng thì code vẫn còn, và người khác, kể cả nhà tuyển dụng, xem được code và góp ý.

## Đưa repo lên GitHub bằng gh và git push

Tạo tài khoản ở [github.com](https://github.com), rồi cài `gh`, công cụ dòng lệnh của GitHub. Windows: `winget install --id GitHub.cli`. macOS, Linux: xem [cli.github.com](https://cli.github.com). Mở cửa sổ dòng lệnh mới và đăng nhập:

```bash skip
gh auth login
```

Chọn `GitHub.com`, `HTTPS`, trả lời `Y` khi hỏi dùng tài khoản này cho Git, rồi `Login with a web browser`.

Tập với một repo nháp chỉ có `README.md`, bài giới thiệu mà GitHub hiện ở trang đầu:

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

Giờ tạo repo trên GitHub. `--private` là chỉ bạn xem được, `--public` là ai cũng xem được:

```bash skip
gh repo create nhap-github --private --source=. --remote=origin
```

Lệnh này cũng ghi địa chỉ repo trên GitHub vào repo trên máy. Bản repo ở nơi khác như vậy gọi là remote, ở đây tên là `origin`. Gửi commit lên remote gọi là push. Dưới đây `tenban` là tên tài khoản của bạn:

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

`-u` ghi nhớ `main` trên máy đi với `main` trên `origin`, lần sau chỉ cần `git push`. Git còn in vài dòng tiến độ, bạn bỏ qua được.

## Tạo pull request bằng gh pr create

Bạn muốn thêm hướng dẫn chạy chương trình vào README. Làm trên một nhánh:

```bash
git switch -c cach-chay
```

```output
Switched to a new branch 'cach-chay'
```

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

Nhánh đã ở trên GitHub nhưng `main` chưa đổi gì. Pull request (PR) là lời đề nghị gộp nhánh này vào `main`, có chỗ cho người khác xem từng dòng đổi và góp ý. `--fill` lấy tên và mô tả từ commit:

```bash skip
gh pr create --fill
```

Mở link mà lệnh in ra, vào Files changed đọc từng dòng như đang đọc code của người khác. Việc này gọi là review. Không thấy lỗi thì bấm Merge pull request, Confirm merge, rồi Delete branch.

PR nhỏ thì người review mới đọc kỹ được, nên mỗi PR chỉ làm một việc. Lời ghi commit cũng nên nói rõ đã đổi gì: "Chặn số tiền âm" rõ hơn "sửa code".

## Cập nhật main trên máy bằng git pull

PR được gộp trên GitHub, còn `main` trên máy bạn vẫn là bản cũ. Kéo commit mới về rồi xoá nhánh đã gộp:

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

Dòng thứ hai dễ gây hiểu lầm: Git báo `up to date with 'origin/main'` (đã khớp) dù GitHub đã có commit mới. `origin/main` chỉ ghi lại trạng thái của GitHub ở lần kết nối gần nhất. Khi chạy `git pull`, Git mới hỏi GitHub, tải commit còn thiếu, rồi merge vào `main`. Cả quy trình:

```mermaid
flowchart LR
    A["main trên máy"] -->|"switch -c"| B["Nhánh trên máy"]
    B -->|"push"| C["Nhánh trên GitHub"]
    C -->|"PR: đọc, góp ý, merge"| D["main trên GitHub"]
    D -->|"pull"| A
```

Có lúc lệnh push bị từ chối, kèm chữ `rejected` và `fetch first`. Nghĩa là GitHub có commit mà máy bạn chưa có, và nó từ chối để bạn không ghi đè code của người khác. Chạy `git pull --no-rebase --no-edit` để gộp commit của họ rồi push lại. Đừng thêm `--force`, vì nó làm nhánh trên GitHub mất các commit của họ.

Trên máy mới, tải cả repo kèm lịch sử về bằng `git clone`:

```bash
cd ..
git clone https://github.com/tenban/nhap-github.git ban-sao
```

```output
Cloning into 'ban-sao'...
```

## Không push mật khẩu và khoá API lên GitHub

Đừng push mật khẩu, khoá API (chuỗi bí mật để gọi một dịch vụ dưới tên bạn), file `.env` hay dữ liệu riêng của ai. Xoá file rồi commit lại cũng không có tác dụng, vì commit cũ vẫn còn file đó. Lỡ push thì coi như đã lộ: đổi mật khẩu, huỷ khoá ngay, sau đó mới xoá khỏi lịch sử Git.

Để AI viết code giúp cũng dễ gặp lỗi này, vì nó tự sửa file và chạy lệnh thay bạn. Cho nó làm trên một nhánh riêng. Trước khi merge, xem `git status` để phát hiện file lạ và đọc mọi dòng trong `git diff main`. Nếu còn dòng chưa hiểu thì chưa merge.

## Tự làm

Đưa Sổ chi tiêu thật lên GitHub.

1. Viết `README.md`: chương trình làm gì, cách chạy, một ví dụ gõ vào và kết quả.
2. Chạy `git log --oneline -- "*.env" "*.csv"`. Không in gì là đạt. Nếu có in, xoá thư mục `.git` (mất luôn lịch sử commit cũ), sửa `.gitignore`, rồi `git init` và commit lại.
3. Tạo repo `so-chi-tieu` với `--public`, rồi push `main`.
4. Tạo nhánh, sửa một việc nhỏ, mở PR có mô tả: đổi gì, đã thử thế nào.
5. Đọc Files changed, merge, rồi pull.

Mở link repo trong cửa sổ ẩn danh: phải thấy README, không thấy `.idea` hay file `.csv`. Trên máy, `git log --oneline --graph` có `Merge pull request #1` ở trên cùng.

## Tự kiểm tra

::::deep[Bạn commit ba lần, chưa push thì máy hỏng. GitHub còn gì?]
Chỉ có các commit đã push trước đó. Commit chỉ ghi vào repo trên máy.
::::

::::deep[Repo để private thì commit mật khẩu có sao không?]
Có. Ai được mời vào đều đọc được, và sau này repo có thể thành public. Mật khẩu và khoá phải để ngoài Git.
::::

::::deep[Làm một mình thì mở PR để làm gì?]
Để đọc lại toàn bộ thay đổi trước khi vào `main`, và giữ lại lý do của nó.
::::

## Khi phỏng vấn hỏi

:::interview[Bạn lỡ push mật khẩu database lên GitHub. Làm gì trước?]{level=junior}
**Đổi mật khẩu ngay, vì mật khẩu đã push lên thì phải coi như đã lộ.**

Xoá file hay xoá lịch sử cũng không thu hồi được bản người khác đã tải. Đổi xong thì báo cho nhóm, kiểm tra xem có ai đã dùng mật khẩu cũ không, rồi chuyển mật khẩu ra khỏi code.
:::
