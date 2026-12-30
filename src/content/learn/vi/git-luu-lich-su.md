---
title: Lưu lịch sử code với Git
goal: Lưu từng mốc của project, xem mình đã sửa gì, và quay lại được khi sửa hỏng.
minutes: 30
---

Trong máy Lan có `code`, `code-final`, `code-final-2`, rồi `code-final-2-chay-duoc`. Tới bản chép thứ sáu thì Lan không nhớ nổi bản nào chạy được. Git là công cụ ghi lại lịch sử của một thư mục thay bạn, mỗi phiên bản bạn lưu gọi là một commit.

## Cài Git và khai báo tên, email

**Cần Git bản 2.28 trở lên. Mỗi commit ghi tên và email người lưu, ai xem được project cũng đọc được.**

```bash
git --version
```

```output
git version 2.56.0
```

Chưa có thì cài rồi mở cửa sổ mới:

- Windows: `winget install --id Git.Git -e --source winget`
- macOS: `xcode-select --install`
- Ubuntu, Debian: `sudo apt install git`

```bash
git config --global user.name "Lan Nguyen"
git config --global user.email "lan@example.com"
git config --global init.defaultBranch main
```

Dòng cuối đặt tên `main` cho nhánh (branch) đầu tiên, bài sau sẽ giải thích nhánh là gì.

## Tạo repo và commit đầu tiên với git add, git commit

**Git không tự lưu file nào cả. `git add` chọn thay đổi muốn lưu, `git commit` lưu chúng thành một commit.**

Tập trong một thư mục nháp:

```bash
mkdir nhap-git
cd nhap-git
git init
```

```output
Initialized empty Git repository in /Users/lan/nhap-git/.git/
```

Mở nó trong IntelliJ (File, Open), rồi tạo `Main.java`:

```java file="Main.java"
void main() {
    int coffee = 35_000;
    int lunch = 60_000;
    IO.println("Tổng: " + (coffee + lunch));
}
```

Tạo thêm `.gitignore` để Git bỏ qua cài đặt của IntelliJ, hai thư mục bytecode, file thường chứa mật khẩu và file ghi khoản chi thật:

```text file=".gitignore"
.idea/
out/
target/
.env
so-chi-tieu.csv
```

`Untracked` nghĩa là chưa được theo dõi:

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

Lưu hai file đó, `-m` là lời ghi mô tả commit:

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

`git add` đưa file vào vùng chờ (staging area), nơi giữ những thay đổi sẽ có trong commit tới. Commit nằm trong kho chứa (repository, gọi tắt là repo), ở thư mục ẩn `.git`.

Windows có thể hiện `LF will be replaced by CRLF`, chỉ là đổi ký tự xuống dòng, cứ làm tiếp.

## Xem thay đổi bằng git diff, hoàn tác bằng git revert

**Muốn bỏ một commit đã lưu, dùng `git revert`: nó thêm một commit làm ngược lại, commit cũ vẫn còn.**

Cộng thêm tiền xe buýt vào `Main.java`:

```java file="Main.java"
void main() {
    int coffee = 35_000;
    int lunch = 60_000;
    int bus = 7_000;
    IO.println("Tổng: " + (coffee + lunch + bus));
}
```

Xem mình vừa đổi gì, dấu `-` là dòng cũ, dấu `+` là dòng mới:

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

Đúng ý thì lưu. Commit mới nhất nằm trên cùng, lịch sử dài thì bấm `q` để thoát:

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

Đầu dòng là mã commit, máy bạn ra mã khác. Giờ bỏ tiền xe buýt, dùng mã trên máy bạn:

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

Nếu đổi ý lúc chưa commit:

- Chưa `git add`: `git restore Main.java` bỏ phần vừa sửa, phần đó mất hẳn.
- Đã `git add`: `git restore --staged Main.java` rút file khỏi vùng chờ, nội dung giữ nguyên.

## Lỗi no changes added to commit vì quên git add

**Sửa file rồi mà chưa `git add` thì vùng chờ trống, nên Git không có gì để commit.**

Giá cà phê tăng, bạn sửa file rồi commit luôn:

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

Chạy `git add Main.java` rồi commit lại. Hai lỗi khác hay gặp:

- Quên `-m` thì Git mở trình soạn thảo, thường là Vim. Bấm `Esc`, gõ `:q!`, `Enter` để thoát.
- Đã commit `.idea/` từ trước thì `.gitignore` không có tác dụng với nó. Chạy `git rm -r --cached .idea` rồi commit, file vẫn còn trên máy.

## Commit gồm tree, commit cha, tác giả và lời ghi

**Mỗi commit giữ mã của commit ngay trước, nên sửa một commit cũ thì mọi commit sau nó đều đổi mã.**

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

`tree` là mã của ảnh chụp (snapshot) nội dung mọi file Git theo dõi. `parent` là mã của commit ngay trước, gọi là commit cha. File nào không đổi thì hai commit dùng chung một bản:

```mermaid
flowchart RL
    C2["Commit 2: thêm xe buýt"] -->|"cha"| C1["Commit 1: hai khoản chi"]
    C1 --> M1["Main.java cũ"]
    C1 --> G[".gitignore"]
    C2 --> M2["Main.java mới"]
    C2 --> G
```

Mã commit được băm (hash) từ những dòng trên kèm một đoạn đầu ngắn: 40 ký tự, khác một chữ là ra mã khác hẳn. Vì vậy `revert` để yên các commit cũ.

## Tự làm

Đưa Sổ chi tiêu thật của bạn vào Git.

1. Vào thư mục project, chạy `git status`. Báo `not a git repository` thì chạy `git init`.
2. Tạo `.gitignore` như trên, có sẵn rồi thì thêm dòng còn thiếu.
3. Chạy `git add .` (dấu chấm là cả thư mục), đọc `git status`, rồi mới commit.
4. Đổi một câu chương trình in ra, xem `git diff`, commit, rồi bỏ commit đó bằng `git revert --no-edit`.
5. Xoá một dòng code bất kỳ rồi lấy lại bằng `git restore` kèm tên file.

Xong thì `git status` báo `nothing to commit, working tree clean`, `git log --oneline` có thêm ba dòng với `Revert` trên cùng, và `git ls-files` (các file Git theo dõi) không có `.idea`, `out` hay `so-chi-tieu.csv`.

## Tự kiểm tra

::::deep[Bạn `git add`, sửa thêm một dòng rồi commit. Dòng mới có trong commit không?]
Không. `git add` chép nội dung file lúc đó vào vùng chờ. Sửa thêm thì `add` lại.
::::

::::deep[Vì sao `git restore` nguy hiểm hơn `git revert`?]
`git restore` bỏ phần sửa chưa được lưu ở đâu cả, nên không lấy lại được. `git revert` chỉ thêm commit, bản cũ vẫn còn.
::::

::::deep[Hai người commit cùng các file, cùng lời ghi. Mã commit có giống nhau không?]
Không, vì tên người và giờ lưu cũng được băm. Riêng `tree` giống, vì chỉ băm từ các file.
::::

## Khi phỏng vấn hỏi

:::interview[Commit lưu cả project hay chỉ lưu phần thay đổi?]{level=junior}
**Một commit là ảnh chụp cả project, kèm tác giả, lời ghi và mã của commit cha.**

File không đổi thì dùng chung với commit trước. Phần thay đổi được tính lúc bạn xem, bằng cách so hai ảnh.
:::
