---
title: Nhánh, merge và conflict
goal: Thử một ý mới mà không làm hỏng bản đang chạy, rồi gộp lại, kể cả khi hai bên sửa cùng một dòng.
minutes: 30
---

Bạn đang thêm báo cáo theo tuần cho Sổ chi tiêu, mới được một nửa nên chương trình chưa chạy. Đúng lúc đó bạn thấy bản cũ cộng sai tiền, phải sửa ngay. Hai việc nằm lẫn trong một thư mục.

## Nói dễ hiểu

**Nhánh** (branch) là một cái tên chỉ vào một commit. Bạn đứng ở nhánh nào thì commit mới nối vào nhánh đó, các nhánh khác giữ nguyên.

Nhánh giống cái kẹp đánh dấu trang trong nhật ký: thêm kẹp thì sách không dày lên. Khác ở chỗ bạn viết thêm trang thì cái kẹp đang dùng tự dời theo.

**Merge** là gộp phần việc của một nhánh vào nhánh bạn đang đứng.

## Viết thử

**Bước 1: chuẩn bị.** Tạo một repo nháp:

```bash
mkdir nhap-nhanh
cd nhap-nhanh
git init
```

```output
Initialized empty Git repository in /Users/lan/nhap-nhanh/.git/
```

Tạo `Main.java` trong đó:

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

**Bước 2: tách nhánh.** `-c` là tạo mới (create) rồi chuyển sang luôn:

```bash
git switch -c xe-buyt
```

```output
Switched to a new branch 'xe-buyt'
```

Thêm tiền xe buýt rồi commit:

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

Mở lại `Main.java`: dòng `bus` biến mất. Nó vẫn nằm ở nhánh `xe-buyt`, còn thư mục đang hiện bản của `main`.

**Bước 3: gộp.** Bạn đang đứng ở `main`, nên kéo `xe-buyt` vào:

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

Gộp xong thì xoá tên nhánh được. Các commit vẫn còn, vì từ `main` đi tới được chúng.

**Bước 4: conflict.** Nhánh `hom-nay` đổi câu chữ của dòng in:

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

Trên `main`, sửa đúng dòng đó theo ý khác:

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

**Conflict** (xung đột) nghĩa là Git không tự chọn được. Nó ghi cả hai bản vào file:

```text same="Main.java"
<<<<<<< HEAD
    IO.println("Tổng: " + (coffee + lunch + bus) + " đồng");
=======
    IO.println("Tổng hôm nay: " + (coffee + lunch + bus));
>>>>>>> hom-nay
```

Phần trên `=======` là của nhánh bạn đang đứng, phần dưới là của nhánh kéo vào. Viết lại thành bản bạn muốn, ở đây là giữ cả hai ý, và xoá ba dòng dấu:

```java file="Main.java"
void main() {
    int coffee = 35_000;
    int lunch = 60_000;
    int bus = 7_000;
    IO.println("Tổng hôm nay: " + (coffee + lunch + bus) + " đồng");
}
```

Chạy thử chương trình. Đúng rồi thì `git add` để báo đã gỡ xong, và commit:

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

Chưa muốn gỡ thì chạy `git merge --abort` thay cho `git add`: project trở về như trước khi merge.

## Bên trong máy

Một nhánh chỉ chứa một mã commit. `HEAD` là chỗ bạn đang đứng, thường nó chỉ vào một nhánh:

```bash
git rev-parse main
git symbolic-ref HEAD
```

```output
7f5ad08b1259464d81997b9954cd9eec2508dfbe
refs/heads/main
```

Khi commit, Git tạo commit mới có cha là commit hiện tại, rồi dời tên nhánh sang đó. Khi `switch`, Git đổi `HEAD` rồi thay file trong thư mục cho khớp với nhánh kia.

Merge có hai kiểu:

- **Fast-forward** (bước 3): `main` chưa có gì mới từ lúc tách nhánh. Git chỉ dời tên `main` lên.
- **Commit gộp** (merge commit, bước 4): cả hai bên đều có commit mới. Git tạo một commit có **hai cha**. Không có conflict thì nó mở Vim hỏi lời ghi, gõ `:wq` rồi `Enter` để nhận câu có sẵn.

```mermaid
flowchart RL
    M["Commit gộp"] --> D["Thêm đơn vị đồng"]
    M --> H["Ghi rõ là tổng hôm nay"]
    D --> B["Thêm tiền xe buýt"]
    H --> B
    N(["main"]) -.-> M
    T(["hom-nay"]) -.-> H
```

Để gộp, Git tìm commit chung gần nhất, ở đây là "Thêm tiền xe buýt", rồi xem mỗi bên đã đổi gì so với nó. Chỗ chỉ một bên đổi thì lấy bên đó. Hai bên đổi cùng một chỗ theo hai cách thì Git không biết ý ai đúng, nên hỏi bạn.

## Chỗ hay sai

**Chuyển nhánh khi còn sửa dở.** Thêm một dòng vào `Main.java` rồi chuyển nhánh ngay:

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

Git dừng lại để khỏi đè lên phần chưa lưu. Commit xong hãy chuyển (`stash` là cất tạm, bạn chưa cần). File giống nhau ở hai nhánh thì Git cho đi, và phần sửa dở theo bạn sang nhánh kia. Vì vậy hãy xem `git status` trước.

**Commit cả dấu `<<<<<<<`.** Git không cản, nhưng Java sẽ báo lỗi ở đúng dòng đó. Luôn chạy thử trước khi `git add`.

Tài liệu cũ dùng `git checkout` cho cả `git switch` lẫn `git restore`.

## Tự làm

Tự gây một conflict trong Sổ chi tiêu rồi gỡ nó.

1. `git status` phải sạch và báo `On branch main`.
2. Tạo nhánh `doi-loi-bao`. Đổi câu chương trình in ra khi ghi xong một khoản, rồi commit.
3. Về `main`, đổi đúng câu đó thành chữ khác, rồi commit.
4. Merge nhánh vào, gặp conflict thì `git merge --abort` và xem `git status`.
5. Merge lại. Lần này gỡ conflict, chạy thử, `git add`, commit.

**Bạn đã làm đúng khi**:

- Sau bước 4, `git status` báo `working tree clean`.
- Sau bước 5, `git log --oneline --graph` có hình tách ra rồi nhập lại, trên cùng là commit gộp.
- `git grep "<<<<<<<"` (tìm chữ trong các file Git theo dõi) không in gì.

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
