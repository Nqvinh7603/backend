---
title: "Git: commit là snapshot, staging area và object model"
description: "Sửa bug có 3 dòng mà commit kéo theo 300 dòng format và cả file .env. Làm lại buổi đó cho gọn: chọn đúng thứ vào commit, viết message, nhìn vào bên trong một commit, và sửa lại khi lỡ tay."
date: 2026-11-17
area: devops-tooling
level: junior
access: free
kind: concept
series: backend-fundamentals
tags: [staging-area, object-model, conventional-commits, commit-hygiene, git-amend]
---

> Cụm bài **Git**: **1. Commit và object model** · [2. Branching, merge, rebase và PR](/posts/git-branching-merge-rebase)

:::summary
Git gỡ lại được từng commit một, nên mỗi commit chỉ nên chứa một ý. Chọn bằng `git add -p`, đọc lại bằng `git diff --staged` rồi mới commit. Commit chưa push thì sửa thoải mái, đã push thì thêm commit mới, còn lỡ push mật khẩu hay key thì đổi key trước rồi hẵng dọn lịch sử.
:::

::::sheet
### Git là hệ thống quản lý phiên bản phân tán
Hệ thống quản lý phiên bản (VCS) theo dõi thay đổi của file. Git là loại phân tán, vì mỗi bản clone có đủ lịch sử.

| | Tập trung (SVN) | Phân tán (Git) |
| --- | --- | --- |
| Lịch sử nằm ở | Chỉ server | Mỗi máy |
| Không có mạng | Hầu như không làm được | Vẫn commit được |
| Branch | Tạo tốn công, ít dùng | Tạo nhanh, dùng hằng ngày |

### Working directory, staging area và repository
Bạn sửa file ở working directory. `git add` đưa thay đổi vào **staging area**, tức bản nháp của commit. `git commit` lưu bản nháp vào repository.

```mermaid
flowchart TD
  W["Working directory"] -->|git add| S["Staging area"]
  S -->|git commit| R["Repository (.git)"]
  S -->|"git restore --staged"| W
```

### Object model của Git: blob, tree và commit
Git lưu mỗi object theo hash của nội dung. Commit là **snapshot** của toàn bộ thư mục, file không đổi thì dùng lại blob cũ.

- blob: nội dung một file, không kèm tên
- tree: một thư mục, ghi `tên → blob/tree`
- commit: tree gốc, commit cha, tác giả, message
- branch: file chứa hash của commit; HEAD trỏ tới branch đang dùng

### Viết commit message theo Conventional Commits
Message có dạng `type(scope): description`, nhờ đó công cụ tự tính được version và sinh changelog. Mỗi commit chỉ chứa một ý, build được và qua hết test.

```text
feat(search): filter hotels by price
fix(booking): reject end date before start
style: reformat with google-java-format
feat(api)!: drop v1 endpoints
```

### Hoàn tác bằng git restore và git commit --amend
Commit không đổi được, nên amend tạo commit mới có hash mới. Chưa push thì cứ amend, đã push thì thêm một commit sửa.

- `git restore file`: bỏ hẳn thay đổi chưa stage
- `git restore --staged file`: bỏ stage, giữ thay đổi
- `git commit --amend`: thay commit cuối
- Lỡ push key: thu hồi key trước tiên

### Ghi nhớ
- Mỗi bản clone có đủ lịch sử.
- Hai file cùng nội dung dùng chung một blob.
- Branch chỉ là một file chứa hash của commit.
- Chỉ amend commit chưa push.
### Điểm phỏng vấn
- Commit lưu snapshot hay diff? → Lưu snapshot, file không đổi thì dùng lại blob cũ.
- Staging area để làm gì? → Để chọn chính xác thay đổi nào vào commit.
- Lỡ push API key thì làm gì? → Thu hồi key ngay, dọn lịch sử sau.
### Lỗi thường gặp
- Gõ `git add .` rồi đưa nhầm file rác hoặc file chứa key vào commit.
- Ghi `refactor` cho commit chỉ sửa format, đúng ra là `style`.
- Amend commit đã push lên nhánh người khác đang dùng.
::::

Bug tính phí giao hàng sửa có 3 dòng. Nhưng lúc lưu file, công cụ format xếp lại thêm 300 dòng ở 14 file. AI agent, con bot đang viết code giúp bạn, gõ `git add .` kéo luôn file `.env` có key của cổng thanh toán, rồi commit lên `main` với lời ghi "fix stuff".

Ba ngày sau, cách tính phí mới hoá ra sai và cần gỡ gấp. Git có sẵn lệnh `git revert` để gỡ, nhưng nó gỡ cả commit. Muốn bỏ 3 dòng thì phải bỏ luôn 300 dòng kia. Còn cái key thì ai đọc được repo cũng đã thấy.

Mình làm lại từ lúc vừa sửa xong 3 dòng.

## Chọn thay đổi cho từng commit bằng git add -p

Commit là một mốc ghi lại trạng thái của code. Từ lúc bạn sửa file tới lúc thành commit, Git có một vùng trung gian tên là staging area, coi như bản nháp của commit sắp tới. `git add` đưa thay đổi vào bản nháp, `git commit` lưu bản nháp thành một mốc.

```bash
git status                     # file nào sửa, stage, chưa theo dõi
git add -p                     # chọn từng đoạn: chỉ phần sửa phí
git diff --staged              # đọc đúng thứ sắp vào commit
git commit -m "fix(fee): apply member discount before express surcharge"
git add -p && git commit -m "style: reformat with google-java-format"
git restore --staged .env      # lỡ stage: bỏ stage, file vẫn còn
git commit --amend --no-edit   # gộp thay đổi đang stage vào commit cuối (chưa push)
git log --oneline --graph --decorate
```

`git add -p` đưa ra từng đoạn đã sửa và hỏi có lấy không, bạn gõ `y` hoặc `n`. Nhờ vậy 3 dòng sửa phí thành một commit, 300 dòng format thành commit khác. Ba ngày sau chỉ cần `git revert` đúng cái đầu.

Nếu chỉ tập được một thói quen thì hãy tập `git diff --staged`. Nó cho bạn đọc lại đúng những gì sắp vào commit, và bạn sẽ thấy `.env` ở đó. Để agent tự commit thì càng phải đọc, vì nó hay gom hết mọi file đã đổi. Ghi `.env` vào file `.gitignore` ngay từ đầu thì `git add .` cũng bỏ qua nó.

## Viết commit message theo Conventional Commits

Lời ghi "fix stuff" không cho người đọc sau biết commit sửa gì. Nhiều team viết theo Conventional Commits, dạng `loại(phạm vi): mô tả`, như hai commit ở trên. Hay gặp nhất là `feat` cho tính năng mới, `fix` cho sửa bug, `style` khi chỉ đổi cách trình bày, `refactor` khi viết lại mà chương trình vẫn chạy y như cũ. Thêm dấu `!` trước dấu hai chấm khi thay đổi làm hỏng code của người đang dùng.

Dòng đầu viết ngắn, khoảng 72 ký tự, bằng động từ nguyên thể như "add", "remove". Cần nói thêm thì cách một dòng rồi viết lý do. Đã sửa cái gì thì mở diff ra là thấy, còn lý do sửa thì phải ghi ra người khác mới biết.

## Xem blob, tree và hash bên trong một commit

Nhiều người nghĩ commit lưu phần khác nhau giữa hai lần. Thử tạo một repo nhỏ có hai file, commit hai lần mà lần sau chỉ sửa `b.txt`:

```bash
git init -b main lab && cd lab
echo "hello" > a.txt && echo "world" > b.txt
git add . && git commit -qm "first"
echo "world v2" > b.txt && git commit -qam "second"
git ls-tree HEAD~1               # commit đầu:  a.txt ce01362…  b.txt cc628cc…
git ls-tree HEAD                 # commit sau:  a.txt ce01362…  b.txt bfb3e77…
cat .git/refs/heads/main         # branch chỉ là một dòng hash
```

Commit thứ hai vẫn ghi đủ cả hai file. Nó là ảnh chụp (snapshot) của toàn bộ thư mục. `ce01362` là mã tính ra từ chính nội dung file, gọi là hash. `a.txt` không đổi nên hash vẫn vậy, và Git dùng lại bản đã lưu, không tốn thêm chỗ.

```mermaid
flowchart TD
  W["Working directory"] -->|"git add"| S["Staging area"]
  S -->|"git commit"| C["Commit = snapshot"]
  C --> T["tree, blob theo hash"]
  B["Branch = file chứa hash"] --> C
```

Trong hình, blob là nội dung một file, tree là danh sách tên file của một thư mục. Commit cũng có hash riêng, tính từ tree, commit trước nó, tác giả và lời ghi. Sửa bất cứ thứ gì trong đó thì ra một hash khác, tức là một commit khác. Còn nhánh (branch) chỉ là cái tên trỏ tới một commit, nên tạo nhánh gần như không tốn gì.

## Hoàn tác bằng git commit --amend và git restore

`git commit --amend` gộp thêm thay đổi vào commit cuối. Theo đoạn trên thì thật ra nó tạo commit mới thay cho commit cũ. Chưa push thì cứ dùng. Đã push lên nhánh có người khác làm chung thì họ còn giữ commit cũ, hai bên sẽ lệch nhau, nên hãy thêm một commit sửa.

`git restore <file>` bỏ những gì bạn sửa mà chưa `git add`, và mất hẳn, không lấy lại được. Thêm `--staged` thì chỉ rút khỏi bản nháp, file vẫn còn nguyên.

Riêng key đã push thì coi như lộ. Vào trang của bên cấp key, thu hồi nó và lấy key mới, xong mới tính chuyện xoá khỏi lịch sử.

Làm một mình thì chừng này đủ dùng. Có thêm người thì cần tới [nhánh, merge và rebase](https://steelreed.com/posts/git-branching-merge-rebase/).

## Bài tập

### Bài 1: Kiểm tra một commit ghi là refactor

Agent báo: "Đã refactor phần tính phí cho gọn, không đổi hành vi." Commit chưa push. Trong `FeeCalculator.java` có dòng `- if (subtotal >= 500_000)` đổi thành `+ if (subtotal > 500_000)`. Có những vấn đề gì, chứng minh thế nào, và bạn làm lại commit này ra sao?

```text
refactor(fee): clean up FeeCalculator

 .env                                     |   2 +
 src/main/java/fee/FeeCalculator.java     |  41 ++---
 src/main/java/fee/MemberDiscount.java    | 212 ++++++------
 src/test/java/fee/FeeCalculatorTest.java |   6 +-
```

::::deep[Lời giải Bài 1]
File `.env` nằm trong commit. May là chưa push. Nếu đã push thì phải đổi key trước mọi việc khác.

Chữ "refactor" không đúng, vì `>=` thành `>` làm giỏ hàng đúng 500.000 mất miễn phí giao hàng. Viết một test với `subtotal = 500_000` là thấy. File test cũ cũng bị sửa 6 dòng, nên xem kỹ: có khi agent đã chỉnh test cho khớp với code mới.

212 dòng ở `MemberDiscount.java` gần như chắc chắn chỉ là format, nên tách thành commit `style`.

Làm lại: `git reset HEAD~1` bỏ commit cuối nhưng giữ nguyên mọi thay đổi trong file, và đưa chúng ra khỏi staging. Thêm `.env` vào `.gitignore`. Sau đó `git add -p` để chia thành `style: ...` và `refactor(fee): ...`, lần này không động tới test cũ. Nếu đổi sang `>` là cố ý thì cho nó một commit `fix(fee): ...` riêng, ghi rõ lý do.
::::

### Bài 2: Xử lý khi lỡ push API key lên Git

10:02 agent push một commit có `.env` chứa key cổng thanh toán. 10:40 bạn phát hiện. Đồng nghiệp bảo: "Chạy `git filter-repo` xoá khỏi lịch sử rồi force push là xong." Bạn làm gì trong 15 phút đầu, và làm sao để không lặp lại?

::::deep[Lời giải Bài 2]
Thu hồi key cũ, lấy key mới và cập nhật vào nơi app đọc cấu hình. Sau đó xem key cũ đã được dùng ở đâu từ 10:02, và báo người phụ trách bảo mật.

Xoá lịch sử không thu hồi được key. Ai đã clone, fork, hoặc máy CI nào đã tải code về từ 10:02 thì vẫn còn commit cũ. `git filter-repo` để dọn dẹp về sau cũng được, nhớ báo mọi người clone lại.

Để không lặp lại: đưa `.env` vào `.gitignore`, để key trong một nơi giữ bí mật (secret manager), cho công cụ quét key chạy trước mỗi commit và trên CI, và không cho agent tự push lên nhánh chung.
::::

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| version control | /ˈvɜːʒn kənˈtroʊl/ | quản lý phiên bản | "Version control lets us see who changed what and roll back safely." |
| repository | /rɪˈpɑːzətɔːri/ | kho chứa code và lịch sử | "Each service lives in its own repository." |
| staging area | /ˈsteɪdʒɪŋ ˈeriə/ | vùng chuẩn bị commit | "I use the staging area to split my work into focused commits." |
| commit | /kəˈmɪt/ | ghi một mốc thay đổi | "Every commit on main should build and pass the tests." |
| snapshot | /ˈsnæpʃɑːt/ | ảnh chụp trạng thái | "A commit is a snapshot of the whole tree, not a diff." |
| hash | /hæʃ/ | mã băm định danh object | "Every object is identified by the hash of its content." |
| content-addressable | /ˈkɑːn.tent əˈdres.ə.bəl/ | định địa chỉ theo nội dung | "Git is a content-addressable store, so identical files share one blob." |
| amend | /əˈmend/ | sửa commit cuối | "I only amend commits that I haven't pushed yet." |
| imperative mood | /ɪmˈper.ə.tɪv muːd/ | thể mệnh lệnh | "I write commit subjects in the imperative mood, like 'add retry to the payment client'." |
