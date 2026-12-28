---
title: Nhánh, merge và conflict
goal: Thử một ý mới mà không làm hỏng bản đang chạy, rồi gộp lại, kể cả khi hai bên sửa cùng một dòng.
minutes: 30
---

Bạn đang thêm báo cáo theo tuần cho Sổ chi tiêu, mới được một nửa nên chương trình chưa chạy được. Đúng lúc đó An nhắn: bản đang dùng cộng sai tiền, sửa ngay giúp. Nhưng code bản đó giờ đã lẫn với phần báo cáo viết dở.

Để tránh chuyện này, hãy tạo một nhánh (branch), tức là một chuỗi commit tách riêng, trước khi làm báo cáo. Commit của báo cáo nằm trên nhánh đó, còn nhánh chính `main` vẫn là bản chạy được.

## Tạo nhánh mới bằng git switch -c

Tập trong một repo nháp:

```bash
mkdir nhap-nhanh
cd nhap-nhanh
git init
```

```output
Initialized empty Git repository in /Users/lan/nhap-nhanh/.git/
```

```java file="Main.java"
void main() {
    int coffee = 35_000;
    int lunch = 60_000;
    IO.println("Tổng: " + (coffee + lunch));
}
```

```bash
git add Main.java
git commit -m "Tính tổng hai khoản chi"
```

```output
[main (root-commit) 1e69496] Tính tổng hai khoản chi
 1 file changed, 5 insertions(+)
 create mode 100644 Main.java
```

Tạo nhánh mới rồi chuyển sang luôn, `-c` là create:

```bash
git switch -c xe-buyt
```

```output
Switched to a new branch 'xe-buyt'
```

Sửa file để thêm tiền xe buýt:

```java file="Main.java"
void main() {
    int coffee = 35_000;
    int lunch = 60_000;
    int bus = 7_000;
    IO.println("Tổng: " + (coffee + lunch + bus));
}
```

```bash
git add Main.java
git commit -m "Thêm tiền xe buýt"
git switch main
```

```output
[xe-buyt c222ad3] Thêm tiền xe buýt
 1 file changed, 2 insertions(+), 1 deletion(-)
Switched to branch 'main'
```

Mở lại `Main.java`, bạn không còn thấy dòng `bus`. Nó vẫn nằm trong commit ở nhánh `xe-buyt`. Khi bạn chuyển về `main`, Git thay file trong thư mục cho khớp với `main`.

## Gộp nhánh vào main bằng git merge

Gộp một nhánh vào nhánh khác gọi là merge. Khi đang ở nhánh nhận thay đổi (`main`), chạy `git merge` kèm tên nhánh cần gộp, rồi xoá nhánh đó:

```bash
git merge xe-buyt
git branch -d xe-buyt
```

```output
Updating 1e69496..c222ad3
Fast-forward
 Main.java | 3 ++-
 1 file changed, 2 insertions(+), 1 deletion(-)
Deleted branch xe-buyt (was c222ad3).
```

Chữ `Fast-forward` cho biết Git không phải tạo thêm commit nào. Từ lúc bạn tách nhánh, `main` chưa có commit mới, nên Git chỉ chuyển tên `main` sang commit mới nhất của `xe-buyt`. Xoá tên nhánh `xe-buyt` thì các commit vẫn còn, vì giờ chúng nằm trong lịch sử của `main`.

## Gỡ conflict khi hai nhánh sửa cùng một dòng

Nhánh `hom-nay` đổi câu chữ của dòng in:

```bash
git switch -c hom-nay
```

```output
Switched to a new branch 'hom-nay'
```

```java file="Main.java"
void main() {
    int coffee = 35_000;
    int lunch = 60_000;
    int bus = 7_000;
    IO.println("Tổng hôm nay: " + (coffee + lunch + bus));
}
```

```bash
git add Main.java
git commit -m "Ghi rõ là tổng hôm nay"
git switch main
```

```output
[hom-nay 2f7d250] Ghi rõ là tổng hôm nay
 1 file changed, 1 insertion(+), 1 deletion(-)
Switched to branch 'main'
```

Trong lúc đó, trên `main` có người sửa đúng dòng này theo cách khác:

```java file="Main.java"
void main() {
    int coffee = 35_000;
    int lunch = 60_000;
    int bus = 7_000;
    IO.println("Tổng: " + (coffee + lunch + bus) + " đồng");
}
```

```bash fails
git add Main.java
git commit -m "Thêm đơn vị đồng"
git merge hom-nay
```

```output
[main d5594e0] Thêm đơn vị đồng
 1 file changed, 1 insertion(+), 1 deletion(-)
Auto-merging Main.java
CONFLICT (content): Merge conflict in Main.java
Automatic merge failed; fix conflicts and then commit the result.
```

Đây là conflict (xung đột). Để gộp, Git tìm commit chung gần nhất, ở đây là "Thêm tiền xe buýt", rồi xem mỗi bên đã đổi gì so với nó. Chỗ nào chỉ một bên đổi thì lấy bên đó. Còn dòng này hai bên đổi theo hai cách, Git không biết nên lấy bản nào nên ghi cả hai vào file và chờ bạn chọn:

```text same="Main.java"
<<<<<<< HEAD
    IO.println("Tổng: " + (coffee + lunch + bus) + " đồng");
=======
    IO.println("Tổng hôm nay: " + (coffee + lunch + bus));
>>>>>>> hom-nay
```

Phía trên `=======` là bản của nhánh hiện tại (`HEAD`), phía dưới là của nhánh được gộp vào. Viết lại thành bản bạn muốn, ở đây là giữ cả hai thay đổi, và xoá ba dòng đánh dấu:

```java file="Main.java"
void main() {
    int coffee = 35_000;
    int lunch = 60_000;
    int bus = 7_000;
    IO.println("Tổng hôm nay: " + (coffee + lunch + bus) + " đồng");
}
```

Chạy thử trước khi commit. Nếu bạn quên xoá dấu `<<<<<<<`, Git vẫn cho commit, tới lúc biên dịch Java mới báo lỗi. Chạy đúng rồi thì `git add` để báo đã gỡ xong conflict:

```bash
git add Main.java
git commit -m "Gộp nhánh hom-nay"
git log --oneline --graph
```

```output
[main 7f5ad08] Gộp nhánh hom-nay
*   7f5ad08 (HEAD -> main) Gộp nhánh hom-nay
|\  
| * 2f7d250 (hom-nay) Ghi rõ là tổng hôm nay
* | d5594e0 Thêm đơn vị đồng
|/  
* c222ad3 Thêm tiền xe buýt
* 1e69496 Tính tổng hai khoản chi
```

Lần này `main` có commit riêng nên không fast-forward được. Git tạo một commit gộp (merge commit). Commit thường có một cha là commit ngay trước nó, còn commit gộp có hai cha:

```mermaid
flowchart RL
    M["Commit gộp"] --> D["Thêm đơn vị đồng"]
    M --> H["Ghi rõ là tổng hôm nay"]
    D --> B["Thêm tiền xe buýt"]
    H --> B
    N(["main"]) -.-> M
    T(["hom-nay"]) -.-> H
```

Nếu merge kiểu này không có conflict, Git mở trình soạn thảo, thường là Vim, để hỏi lời ghi. Gõ `:wq` rồi `Enter` để dùng câu có sẵn. Chưa muốn gỡ conflict thì chạy `git merge --abort`, project trở về như trước.

## Nhánh trong Git là một cái tên trỏ tới commit

Xem Git lưu gì cho nhánh `main` và `HEAD`:

```bash
git rev-parse main
git symbolic-ref HEAD
```

```output
7f5ad08b1259464d81997b9954cd9eec2508dfbe
refs/heads/main
```

Một nhánh chỉ là một cái tên đi kèm mã của một commit. Khi bạn commit, Git tạo commit mới có cha là commit hiện tại, rồi cho tên nhánh trỏ sang đó. `HEAD` cho biết bạn đang ở nhánh nào.

Tạo nhánh rất nhanh và gần như không tốn chỗ, nên mỗi việc cứ tạo một nhánh. Nhớ commit trước khi chuyển nhánh. Thử thêm một dòng rồi chuyển mà không commit:

```java file="Main.java"
void main() {
    int coffee = 35_000;
    int lunch = 60_000;
    int bus = 7_000;
    IO.println("Tổng hôm nay: " + (coffee + lunch + bus) + " đồng");
    IO.println("Hết");
}
```

```bash fails
git switch hom-nay
```

```output
error: Your local changes to the following files would be overwritten by checkout:
	Main.java
Please commit your changes or stash them before you switch branches.
Aborting
```

Git dừng lại để khỏi ghi đè lên phần chưa commit. (`stash` là cất tạm, bạn chưa cần.) Nhưng nếu file đó giống nhau ở hai nhánh thì Git vẫn cho chuyển, và phần sửa dở đi theo sang nhánh kia. Nên xem `git status` trước khi chuyển.

Tài liệu cũ dùng `git checkout` cho cả hai việc: chuyển nhánh (`git switch`) và bỏ thay đổi trong file (`git restore`).

## Tự làm

Tự gây một conflict trong Sổ chi tiêu rồi gỡ nó.

1. `git status` phải sạch và báo `On branch main`.
2. Tạo nhánh `doi-loi-bao`, đổi câu chương trình in ra khi ghi xong một khoản, rồi commit.
3. Về `main`, đổi đúng câu đó thành chữ khác, rồi commit.
4. Merge nhánh vào, gặp conflict thì `git merge --abort`. `git status` lại báo `working tree clean`.
5. Merge lại, gỡ conflict, chạy thử, `git add`, commit.

Bạn đã đúng khi `git log --oneline --graph` có hai đường tách ra rồi nhập lại, và `git grep "<<<<<<<"` (tìm chữ trong các file Git theo dõi) không in gì.

## Tự kiểm tra

::::deep[Vì sao tạo nhánh gần như tức thì, dù project có hàng nghìn file?]
Git chỉ ghi thêm một cái tên và một mã commit, không chép file nào của project.
::::

::::deep[Một nhánh sửa đầu file, nhánh kia sửa cuối file. Merge có conflict không?]
Thường là không, vì mỗi chỗ chỉ một bên đổi. Nhưng code chưa chắc đúng: một bên đổi tên hàm, bên kia vẫn gọi tên cũ. Gộp xong phải chạy lại.
::::

::::deep[Xoá nhánh `hom-nay` sau khi gộp thì có mất commit nào không?]
Không. Commit gộp có hai cha, nên commit của nhánh đó vẫn nằm trong lịch sử của `main`.
::::

## Khi phỏng vấn hỏi

:::interview[Fast-forward và merge commit khác nhau thế nào?]{level=junior}
**Fast-forward chỉ chuyển tên nhánh sang commit mới hơn, merge commit (commit gộp) là một commit mới có hai cha.**

Nhánh đích chưa có commit mới từ lúc tách thì chỉ cần chuyển tên nhánh. Cả hai bên đều có commit mới thì cần thêm một commit để nối hai nhánh.
:::
