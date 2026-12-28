---
title: Lưu lịch sử code với Git
goal: Lưu từng mốc của project, xem mình đã sửa gì, và quay lại được khi sửa hỏng.
minutes: 30
---

Sổ chi tiêu đang chạy tốt. Trước khi sửa lớn, bạn chép thư mục thành `code-final`, rồi `code-final-2`. Tới bản thứ sáu, bạn không nhớ bản nào chạy được.

## Nói dễ hiểu

**Git** là chương trình ghi lại lịch sử của một thư mục. Mỗi mốc gọi là một **commit**. Một file đi qua ba nơi:

| Nơi | Là gì |
| --- | --- |
| **Thư mục làm việc** (working tree) | Các file bạn đang sửa |
| **Vùng chờ** (staging area) | Bản nháp của commit kế tiếp, do bạn chọn |
| **Kho** (repository, gọi tắt là repo) | Mọi commit, nằm trong thư mục ẩn `.git` |

Vùng chờ giống thùng hàng chưa dán: chọn món bỏ vào, xong mới dán và ghi nhãn. Sửa năm file, bạn vẫn lưu riêng được hai file.

## Viết thử

**Bước 1: cài và khai báo tên.**

```bash
git --version
```

```output
git version 2.56.0
```

Cần bản 2.28 trở lên. Chưa có thì cài rồi mở cửa sổ mới:

- Windows: `winget install --id Git.Git -e --source winget`
- macOS: `xcode-select --install`
- Ubuntu, Debian: `sudo apt install git`

Khai báo tên và email, ai xem được repo cũng đọc được:

```bash
git config --global user.name "Lan Nguyen"
git config --global user.email "lan@example.com"
git config --global init.defaultBranch main
```

Dòng cuối đặt tên `main` cho nhánh đầu tiên, bài sau dùng.

**Bước 2: lưu mốc đầu tiên.** Tập trong một thư mục nháp:

```bash
mkdir nhap-git
cd nhap-git
git init
```

```output
Initialized empty Git repository in /Users/lan/nhap-git/.git/
```

Mở thư mục này trong IntelliJ bằng **File**, **Open**, rồi tạo file `Main.java`:

```java file="Main.java"
void main() {
    int coffee = 35_000;
    int lunch = 60_000;
    IO.println("Tổng: " + (coffee + lunch));
}
```

Và file `.gitignore`, những thứ Git phải bỏ qua:

```text file=".gitignore"
.idea/
out/
target/
.env
so-chi-tieu.csv
```

Đó là cài đặt IntelliJ, hai thư mục bytecode (dịch lại là có), file hay cất mật khẩu, và khoản chi thật của bạn.

```bash
git status
```

```output
On branch main

No commits yet

Untracked files:
  (use "git add <file>..." to include in what will be committed)
	.gitignore
	Main.java

nothing added to commit but untracked files present (use "git add" to track)
```

`Untracked` là chưa được theo dõi. Đưa cả hai vào vùng chờ rồi lưu, `-m` là lời ghi:

```bash
git add Main.java .gitignore
git commit -m "Tính tổng hai khoản chi"
```

```output
[main (root-commit) de212b5] Tính tổng hai khoản chi
 2 files changed, 10 insertions(+)
 create mode 100644 .gitignore
 create mode 100644 Main.java
```

Windows có thể nhắc `LF will be replaced by CRLF` (đổi kiểu xuống dòng), cứ làm tiếp.

**Bước 3: sửa, xem lại, lưu tiếp.** Thêm tiền xe buýt:

```java file="Main.java"
void main() {
    int coffee = 35_000;
    int lunch = 60_000;
    int bus = 7_000;
    IO.println("Tổng: " + (coffee + lunch + bus));
}
```

```bash
git diff
```

```output
diff --git a/Main.java b/Main.java
index c601d26..b49efd4 100644
--- a/Main.java
+++ b/Main.java
@@ -1,5 +1,6 @@
 void main() {
     int coffee = 35_000;
     int lunch = 60_000;
-    IO.println("Tổng: " + (coffee + lunch));
+    int bus = 7_000;
+    IO.println("Tổng: " + (coffee + lunch + bus));
 }
```

`-` là dòng cũ, `+` là dòng mới. Đúng ý thì lưu, rồi xem lịch sử:

```bash
git add Main.java
git commit -m "Thêm tiền xe buýt"
git log --oneline
```

```output
[main 0a15234] Thêm tiền xe buýt
 1 file changed, 2 insertions(+), 1 deletion(-)
0a15234 (HEAD -> main) Thêm tiền xe buýt
de212b5 Tính tổng hai khoản chi
```

Mới nhất ở trên cùng. Đầu dòng là **mã commit**, máy bạn ra mã khác. `HEAD` để bài sau. Lịch sử dài thì bấm `q` để thoát.

**Bước 4: quay lại.**

| Thay đổi đang ở đâu | Lệnh |
| --- | --- |
| Chưa `add` | `git restore Main.java`. Phần vừa sửa **mất hẳn** |
| Đã `add` | `git restore --staged Main.java`: rút khỏi vùng chờ, file giữ nguyên |
| Đã commit | `git revert --no-edit` kèm mã commit |

Bỏ commit xe buýt (dùng mã trên máy bạn):

```bash
git revert --no-edit 0a15234
git log --oneline
```

```output
[main a89cf71] Revert "Thêm tiền xe buýt"
 Date: Sun Dec 27 10:20:00 2026 +0700
 1 file changed, 1 insertion(+), 2 deletions(-)
a89cf71 (HEAD -> main) Revert "Thêm tiền xe buýt"
0a15234 Thêm tiền xe buýt
de212b5 Tính tổng hai khoản chi
```

`revert` không xoá gì, nó thêm một commit làm ngược lại.

## Bên trong máy

Xem bên trong commit thứ hai:

```bash
git cat-file -p 0a15234
```

```output
tree a2ecb0cffd3b960644acc0b4b04466868bb69dda
parent de212b5fc58b62ed9e4980d722e153ef985d0104
author Lan Nguyen <lan@example.com> 1798341000 +0700
committer Lan Nguyen <lan@example.com> 1798341000 +0700

Thêm tiền xe buýt
```

- `tree`: mã của ảnh chụp **mọi** file Git theo dõi.
- `parent`: commit cha, mốc ngay trước.
- Còn lại là người viết, người lưu, giờ và lời ghi.

```mermaid
flowchart RL
    C2["Commit 2: thêm xe buýt"] -->|"cha"| C1["Commit 1: hai khoản chi"]
    C1 --> M1["Main.java cũ"]
    C1 --> G[".gitignore"]
    C2 --> M2["Main.java mới"]
    C2 --> G
```

File không đổi thì hai commit dùng chung một bản.

Mã commit được **băm** (hash) từ nội dung trên và một đoạn đầu ngắn: phép tính biến dữ liệu thành 40 ký tự, khác một chữ là mã khác hẳn. Trong đó có mã của cha, nên sửa một commit cũ thì mọi commit sau cũng đổi mã. Vì thế `revert` không đụng mốc cũ.

## Chỗ hay sai

**Sửa xong mà quên `git add`.** Đổi `coffee` thành `39_000` rồi commit ngay:

```java file="Main.java"
void main() {
    int coffee = 39_000;
    int lunch = 60_000;
    IO.println("Tổng: " + (coffee + lunch));
}
```

```bash fails
git commit -m "Cà phê tăng giá"
```

```output
On branch main
Changes not staged for commit:
  (use "git add <file>..." to update what will be committed)
  (use "git restore <file>..." to discard changes in working directory)
	modified:   Main.java

no changes added to commit (use "git add" and/or "git commit -a")
```

Vùng chờ chưa có gì mới. Chạy `git add` rồi commit lại.

**Quên `-m`.** Git mở trình soạn thảo, thường là Vim. Bấm `Esc`, gõ `:q!`, `Enter` để thoát rồi commit lại.

**`.gitignore` không có tác dụng.** Nó chỉ bỏ qua file chưa theo dõi. Lỡ commit `.idea` thì chạy `git rm -r --cached .idea` rồi commit. File trên máy vẫn còn.

## Tự làm

Đưa Sổ chi tiêu thật của bạn vào Git.

1. Vào thư mục project, chạy `git status`. Báo `not a git repository` thì chạy `git init`.
2. Tạo `.gitignore` như trên. Có sẵn rồi thì thêm dòng còn thiếu.
3. Chạy `git add .` (dấu chấm là cả thư mục), đọc `git status`, rồi mới commit.
4. Đổi một câu mà chương trình in ra, xem `git diff`, commit, rồi bỏ commit đó bằng `git revert --no-edit`.
5. Xoá bừa một dòng code rồi cứu lại bằng `git restore` kèm tên file.

**Bạn đã làm đúng khi**:

- `git status` báo `nothing to commit, working tree clean`.
- `git log --oneline` có thêm ba dòng, trên cùng là `Revert`.
- `git ls-files` (các file Git theo dõi) không có `.idea`, `out` hay `so-chi-tieu.csv`.

## Tự kiểm tra

::::deep[Bạn `git add`, sửa thêm một dòng rồi commit. Dòng mới có trong commit không?]
Không. `git add` chép nội dung file lúc đó vào vùng chờ. Sửa thêm thì `add` lại.
::::

::::deep[Vì sao `git restore` nguy hiểm hơn `git revert`?]
`git restore` bỏ phần chưa lưu ở đâu cả, nên mất là mất. `git revert` chỉ thêm commit, bản cũ vẫn còn.
::::

::::deep[Hai người commit cùng các file, cùng lời ghi. Mã commit có giống nhau không?]
Không, vì tên người và giờ lưu cũng được băm. Riêng `tree` giống, vì chỉ băm từ các file.
::::

## Khi phỏng vấn hỏi

:::interview[Commit lưu cả project hay chỉ lưu phần thay đổi?]{level=junior}
**Một commit là ảnh chụp cả project, kèm tác giả, lời ghi và mã của commit cha.**

File không đổi thì dùng chung với commit trước. Phần thay đổi được tính lúc bạn xem, bằng cách so hai ảnh.
:::
