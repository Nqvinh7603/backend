---
title: Nhánh, merge và conflict
goal: Thử một ý mới mà không làm hỏng bản đang chạy, rồi gộp lại, kể cả khi hai bên sửa cùng một dòng.
minutes: 30
---

Bạn đang thêm báo cáo theo tuần cho Sổ chi tiêu, mới được một nửa nên chương trình chưa chạy được. Đúng lúc đó An nhắn: bản đang dùng cộng sai tiền, sửa ngay giúp. Bản đang dùng thì giờ lẫn với đống code dang dở.

Nếu lúc bắt đầu làm báo cáo bạn rẽ sang một nhánh (branch) thì đã khác. Commit của báo cáo nối vào nhánh đó, còn `main` vẫn là bản chạy được, lúc nào cũng quay về sửa được.

## Rẽ nhánh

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

Mở lại `Main.java`: dòng `bus` biến mất. Đừng lo, nó vẫn nằm ở nhánh `xe-buyt`. Khi bạn chuyển về `main`, Git thay file trong thư mục cho khớp với `main`.

## Gộp về main

Đứng ở nhánh muốn nhận, gọi tên nhánh muốn lấy. Việc này gọi là merge:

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

Chữ `Fast-forward` cho biết Git đã đi đường tắt. Từ lúc bạn rẽ ra, `main` chưa có gì mới, nên Git chỉ dời tên `main` lên commit mới nhất. Tên nhánh `xe-buyt` giờ thừa nên xoá được. Các commit vẫn còn, vì từ `main` đi tới được chúng.

## Hai bên sửa cùng một dòng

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

Trong lúc đó, trên `main` có người sửa đúng dòng này theo ý khác:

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

Đây là conflict (xung đột). Để gộp, Git tìm commit chung gần nhất, ở đây là "Thêm tiền xe buýt", rồi xem mỗi bên đã đổi gì so với nó. Chỗ nào chỉ một bên đổi thì lấy bên đó. Còn dòng này hai bên đổi theo hai cách, Git không biết ý ai đúng nên ghi cả hai vào file và chờ bạn:

```text same="Main.java"
<<<<<<< HEAD
    IO.println("Tổng: " + (coffee + lunch + bus) + " đồng");
=======
    IO.println("Tổng hôm nay: " + (coffee + lunch + bus));
>>>>>>> hom-nay
```

Phía trên `=======` là của nhánh bạn đang đứng, phía dưới là của nhánh kéo vào. Viết lại thành bản bạn muốn, ở đây là giữ cả hai ý, và xoá ba dòng dấu:

```java file="Main.java"
void main() {
    int coffee = 35_000;
    int lunch = 60_000;
    int bus = 7_000;
    IO.println("Tổng hôm nay: " + (coffee + lunch + bus) + " đồng");
}
```

Chạy thử chương trình trước đã. Git không cản bạn commit cả dấu `<<<<<<<`, tới lúc dịch Java mới kêu. Chạy đúng rồi thì `git add` để báo đã gỡ xong:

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

Lần này `main` có commit riêng nên không đi đường tắt được. Git tạo một commit gộp (merge commit) có hai cha:

```mermaid
flowchart RL
    M["Commit gộp"] --> D["Thêm đơn vị đồng"]
    M --> H["Ghi rõ là tổng hôm nay"]
    D --> B["Thêm tiền xe buýt"]
    H --> B
    N(["main"]) -.-> M
    T(["hom-nay"]) -.-> H
```

Merge kiểu này mà không có conflict thì Git mở Vim hỏi lời ghi, gõ `:wq` rồi `Enter` để nhận câu có sẵn. Gặp conflict mà chưa muốn gỡ, chạy `git merge --abort`, project trở về như trước khi merge.

## Một nhánh nặng bao nhiêu

```bash
git rev-parse main
git symbolic-ref HEAD
```

```output
7f5ad08b1259464d81997b9954cd9eec2508dfbe
refs/heads/main
```

Một nhánh chỉ là một cái tên giữ một mã commit, giống cái kẹp đánh dấu trang. Khi bạn commit, Git tạo commit mới có cha là commit hiện tại rồi dời cái kẹp sang. `HEAD` cho biết bạn đang đứng ở nhánh nào.

Tạo nhánh nhẹ như vậy nên cứ mỗi việc một nhánh. Chỉ cần nhớ commit trước khi chuyển. Thử thêm một dòng rồi chuyển ngay:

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

Git dừng lại để khỏi đè lên phần chưa lưu. (`stash` là cất tạm, bạn chưa cần.) Nhưng nếu file đó giống nhau ở hai nhánh thì Git cho đi, và phần sửa dở theo bạn sang nhánh kia. Nên xem `git status` trước khi chuyển.

Đọc tài liệu cũ bạn sẽ thấy `git checkout`, nó làm việc của cả `git switch` lẫn `git restore`.

## Tự làm

Tự gây một conflict trong Sổ chi tiêu rồi gỡ nó.

1. `git status` phải sạch và báo `On branch main`.
2. Tạo nhánh `doi-loi-bao`, đổi câu chương trình in ra khi ghi xong một khoản, rồi commit.
3. Về `main`, đổi đúng câu đó thành chữ khác, rồi commit.
4. Merge nhánh vào, gặp conflict thì `git merge --abort`. `git status` lại báo `working tree clean`.
5. Merge lại, gỡ conflict, chạy thử, `git add`, commit.

Bạn đã đúng khi `git log --oneline --graph` có hình tách ra rồi nhập lại, và `git grep "<<<<<<<"` (tìm chữ trong các file Git theo dõi) không in gì.

## Tự kiểm tra

::::deep[Vì sao tạo nhánh gần như tức thì, dù project có hàng nghìn file?]
Git chỉ ghi thêm một cái tên và một mã commit. Không file nào bị chép.
::::

::::deep[Một nhánh sửa đầu file, nhánh kia sửa cuối file. Merge có conflict không?]
Thường là không, vì mỗi chỗ chỉ một bên đổi. Nhưng chưa chắc đã đúng: một bên đổi tên hàm, bên kia vẫn gọi tên cũ. Gộp xong phải chạy lại.
::::

::::deep[Xoá nhánh `hom-nay` sau khi gộp thì có mất commit nào không?]
Không. Commit gộp có hai cha, nên từ `main` vẫn tới được commit của nhánh đó.
::::

## Khi phỏng vấn hỏi

:::interview[Fast-forward và merge commit khác nhau thế nào?]{level=junior}
**Fast-forward chỉ dời tên nhánh lên trước, merge commit (commit gộp) là một commit mới có hai cha.**

Nhánh đích chưa có gì mới từ lúc tách thì chỉ cần dời tên. Cả hai bên đều có commit mới thì phải có một commit nối hai đường lại.
:::
