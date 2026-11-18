---
title: "Git: branching, merge vs rebase, conflict, reflog và quy trình Pull Request"
description: "Branch và fast-forward, giải quyết merge conflict, merge hay rebase, interactive rebase, cherry-pick, revert, reset, Git Flow vs trunk-based, reflog, bisect và quy trình review qua Pull Request."
date: 2026-11-17
area: devops-tooling
level: mid
kind: concept
series: backend-fundamentals
tags: [branching-strategy, merge-vs-rebase, merge-conflict, reflog, git-bisect, pull-request]
---

> Cụm bài **Git**: [1. Commit và object model](/posts/git) · [2. Remote, tag và backup](/posts/git-remote-tag-va-backup) · **3. Branching, merge, rebase và PR**

[Phần 1](/posts/git) đã nói Git lưu lịch sử thế nào: commit là snapshot, branch chỉ là một con trỏ tới commit, HEAD trỏ tới branch hiện tại. Phần này dựa trên nền đó để đi vào chuyện làm việc nhóm: tạo và gộp branch, xử lý conflict, chọn merge hay rebase, các lệnh viết lại và hoàn tác lịch sử (interactive rebase, cherry-pick, revert, reset), chiến lược branching của team, cứu dữ liệu bằng reflog, tìm bug bằng bisect, và quy trình review qua Pull Request.

## 1. Branching

Bài toán trong slide: Dev A làm tính năng Hotel, Dev B làm tính năng Room, cùng sửa trên một dòng code chung. Code lỗi của A làm hỏng luôn phần của B. **Branch** tạo ra những ngữ cảnh độc lập để hai người làm song song mà không giẫm chân nhau, rồi gộp lại khi xong.

```mermaid
gitGraph
  commit id: "init"
  branch feature/hotel
  checkout feature/hotel
  commit id: "hotel entity"
  checkout main
  branch feature/room
  checkout feature/room
  commit id: "room entity"
  checkout feature/hotel
  commit id: "hotel api"
  checkout main
  merge feature/hotel
  merge feature/room
```

```bash
git checkout -b feature/hotel     # tạo và chuyển sang branch mới (cách cũ)
git switch -c feature/hotel       # cách mới, Git >= 2.23 — rõ nghĩa hơn
git checkout main                 # chuyển branch (cách cũ)
git switch main                   # cách mới
git merge feature/hotel           # gộp feature/hotel VÀO branch hiện tại
git branch -d feature/hotel       # xoá branch đã merge
```

:::til[Git 2.23 tách `git checkout` thành `git switch` và `git restore`]{level=junior}
`git checkout` làm quá nhiều việc (đổi branch, khôi phục file, detached HEAD). Git 2.23 tách ra `git switch` (đổi branch) và `git restore` (khôi phục file). Slide dùng `checkout` vẫn đúng, nhưng nên quen cả hai.
:::

### Đặt tên branch

Quy ước trong slide khớp với commit type: `feature/<tên>`, `fix/<tên>`, `refactor/<tên>`, `chore/<tên>`, `docs/<tên>`. Thực tế còn hay kèm mã ticket: `feature/BK-123-search-by-city`. Branch được tách từ đâu (release gần nhất, `develop` hay `main`) phụ thuộc vào chiến lược branching của team — xem mục 4.

### Fast-forward và merge commit

:::tradeoff[Fast-forward vs merge commit (`--no-ff`)]{level=mid}
Khi bạn `git merge feature/x` vào `main`:

- Nếu `main` chưa có commit nào mới kể từ lúc tách branch, Git chỉ việc dời con trỏ `main` lên đầu `feature/x` — gọi là **fast-forward**, không tạo commit mới.
- Nếu cả hai đều có commit mới, Git tìm **merge base** (tổ tiên chung gần nhất), làm *three-way merge* và tạo một **merge commit** có hai cha.

`git merge --no-ff` ép luôn tạo merge commit để giữ dấu vết "đây là một feature".
:::

## 2. Merge conflict

Conflict xảy ra khi Git không tự quyết được nên lấy bên nào. Các trường hợp điển hình:

- Hai nhánh cùng sửa **cùng một vùng dòng** trong cùng file.
- Một nhánh **sửa** file X, nhánh kia **xoá** file X (*modify/delete conflict*).
- Hai nhánh cùng đổi tên một file thành hai tên khác nhau (*rename/rename*).

Git đánh dấu chỗ xung đột trong file:

```java
public BigDecimal totalPrice(Booking b) {
<<<<<<< HEAD
    return b.nightlyPrice().multiply(BigDecimal.valueOf(b.nights()));
=======
    return b.nightlyPrice().multiply(BigDecimal.valueOf(b.nights())).subtract(b.discount());
>>>>>>> feature/coupon
}
```

Các bước giải quyết:

1. Mở file bị conflict (`git status` liệt kê các file "both modified").
2. Sửa nội dung, chọn một trong ba hướng: giữ bên hiện tại, giữ bên kia, hoặc **kết hợp** cả hai (thường là đúng nhất — như ví dụ trên, ta cần cả discount).
3. **Xoá hết các dấu** `<<<<<<<`, `=======`, `>>>>>>>`.
4. `git add <file>` rồi `git commit` (hoặc `git rebase --continue` nếu đang rebase).

Những điều senior làm thêm:

:::pitfall[Conflict đã resolve sạch vẫn có thể sai logic]{level=junior}
**Build và chạy test sau khi resolve merge conflict.** Conflict "sạch" về cú pháp vẫn có thể sai về logic (gọi hàm mà nhánh kia đã đổi chữ ký).
:::

:::til[`merge.conflictstyle zdiff3` hiện cả nội dung gốc khi conflict]{level=mid}
Bật `git config --global merge.conflictstyle zdiff3` để conflict marker hiện cả **nội dung gốc** ở merge base (tổ tiên chung) bên cạnh hai phía — biết được mỗi bên đã đổi gì so với ban đầu.
:::

:::pitfall[Khi rebase, "ours" và "theirs" bị đảo ngược]{level=mid}
Khi resolve conflict, `git checkout --ours file` / `--theirs file` lấy nguyên một bên. **Lưu ý:** khi rebase, "ours" và "theirs" bị đảo ngược (ours là nhánh bạn đang rebase lên, theirs là commit của bạn đang được chép lại).
:::

- `git merge --abort` / `git rebase --abort` để quay về trạng thái trước khi bắt đầu.
- `git rerere` ghi nhớ cách bạn đã resolve một conflict để tự áp dụng lại lần sau.
- **Phòng hơn chữa**: branch sống ngắn, rebase/merge `main` vào thường xuyên, tách refactor lớn ra PR riêng, thống nhất formatter để tránh conflict do khoảng trắng.

## 3. Merge vs rebase

Cả hai đều đưa thay đổi của nhánh này vào nhánh kia, nhưng tạo ra lịch sử khác nhau.

```bash
# Đang ở feature/coupon, main đã có commit mới
git merge main      # tạo merge commit trên feature/coupon
git rebase main     # "nhấc" các commit của feature/coupon, đặt lại lên đầu main
```

```mermaid
gitGraph
  commit id: "A"
  commit id: "B"
  branch feature
  checkout feature
  commit id: "X"
  commit id: "Y"
  checkout main
  commit id: "C"
  checkout feature
  merge main id: "merge main"
```

:::tradeoff[Merge vs rebase]{level=mid}
Rebase nhánh feature (`X`, `Y`) lên `main` (`A - B - C`) cho lịch sử thẳng: `A - B - C - X' - Y'`. Chú ý dấu phẩy: `X'` và `Y'` là **commit mới** với hash mới, vì cha của chúng đã đổi.

| | Merge | Rebase |
| --- | --- | --- |
| Lịch sử | Giữ nguyên, đúng như thực tế đã xảy ra; có merge commit | Thẳng, dễ đọc, như thể code được viết tuần tự |
| Viết lại commit | Không | Có (hash mới) |
| An toàn với nhánh đã chia sẻ | An toàn | **Nguy hiểm** — người khác đang dựa trên commit cũ |
| Resolve conflict | Một lần cho cả nhánh | Có thể phải resolve lần lượt ở từng commit |
| `git bisect`, `git log` | Rối hơn khi nhiều merge | Gọn |
| Truy vết "feature này vào lúc nào" | Rõ nhờ merge commit | Mất, trừ khi dùng `--no-ff` khi merge cuối |
:::

:::pitfall[Rebase commit đã chia sẻ làm hỏng nhánh của người khác]{level=mid}
**Quy tắc vàng:** *không rebase những commit đã push lên nhánh mà người khác đang dùng.* Rebase nhánh feature của riêng bạn thì thoải mái; nếu đã push nó lên, dùng `git push --force-with-lease` (không phải `--force`) — lệnh này từ chối ghi đè nếu trên remote có commit mà bạn chưa thấy.
:::

Chiến lược phổ biến ở các team mình thấy hiệu quả:

- Trong lúc làm: `git pull --rebase` để cập nhật nhánh feature cá nhân.
- Trước khi mở PR: `git rebase -i main` để gộp/sửa commit cho sạch.
- Khi merge PR: chọn một trong *merge commit*, *squash and merge* (gộp cả PR thành một commit — phổ biến nhất với trunk-based), hoặc *rebase and merge*.

### Interactive rebase, squash, cherry-pick, revert

Slide gợi ý đọc thêm ba khái niệm này, nên mình viết luôn:

```bash
git rebase -i HEAD~4
# Mở editor:
# pick   1a2b3c feat(booking): add entity
# squash 4d5e6f wip            -> gộp vào commit phía trên
# fixup  7a8b9c fix typo       -> gộp, bỏ message
# reword 0c1d2e add api        -> sửa message

git commit --fixup=1a2b3c         # đánh dấu commit này là bản sửa cho 1a2b3c
git rebase -i --autosquash main   # tự xếp và gộp các commit fixup

git cherry-pick 9f8e7d            # chép một commit cụ thể sang nhánh hiện tại (vd: đưa hotfix sang nhánh release)
git cherry-pick -x 9f8e7d         # thêm dòng "cherry picked from ..." để truy vết

git revert 9f8e7d                 # tạo commit MỚI đảo ngược 9f8e7d — an toàn trên nhánh chung
git revert -m 1 <merge-commit>    # revert một merge commit, giữ cha thứ nhất
```

- **Squash**: gộp nhiều commit thành một.
- **Cherry-pick**: áp dụng thay đổi của một commit lên nhánh khác (tạo commit mới với hash khác). Dùng nhiều sẽ sinh ra commit trùng nội dung ở hai nhánh — chấp nhận được cho hotfix, không nên làm cách tích hợp chính.
- **Revert**: hoàn tác bằng cách thêm commit ngược lại, không viết lại lịch sử. Đây là cách đúng để hoàn tác trên `main`.

### reset — ba chế độ

:::tradeoff[reset vs revert để hoàn tác commit]{level=mid}
```bash
git reset --soft HEAD~1    # bỏ commit cuối, thay đổi vẫn nằm trong staging
git reset --mixed HEAD~1   # (mặc định) bỏ commit, thay đổi về working directory
git reset --hard HEAD~1    # bỏ commit VÀ xoá thay đổi — cẩn thận
```

`reset` di chuyển con trỏ branch, nên cũng là viết lại lịch sử. Trên nhánh chung, dùng `revert`.
`git revert <hash>` thì tạo commit mới đảo ngược thay đổi, không viết lại lịch sử.
:::

## 4. Chiến lược branching: Git Flow vs trunk-based

:::tradeoff[Git Flow vs GitHub Flow vs trunk-based development]{level=senior}
| | Git Flow | GitHub Flow | Trunk-based development |
| --- | --- | --- | --- |
| Nhánh sống lâu | `main`, `develop` | `main` | `main` (trunk) |
| Nhánh tạm | `feature/*`, `release/*`, `hotfix/*` | `feature/*` | Nhánh rất ngắn (< 1–2 ngày) hoặc commit thẳng |
| Release | Cắt `release/x.y` từ `develop`, ổn định rồi merge vào `main` + tag | Merge vào `main` là deploy | `main` luôn deploy được; release từ trunk hoặc nhánh release cắt ra |
| Tính năng dở dang | Nằm trên feature branch dài ngày | Nằm trên feature branch | Ẩn sau **feature flag** |
| Hợp với | Sản phẩm có phiên bản (mobile app, thư viện, phần mềm on-premise), nhiều version cần hỗ trợ song song | Web app nhỏ/vừa, deploy thường xuyên | Team có CI/CD mạnh, test tự động tốt, deploy nhiều lần/ngày |
| Rủi ro | Branch dài → merge hell, tích hợp muộn | Cần CI tốt | Cần kỷ luật: test, feature flag, review nhanh |
:::

```mermaid
gitGraph
  commit id: "v1.0" tag: "v1.0"
  branch develop
  checkout develop
  commit id: "dev"
  branch feature/search
  checkout feature/search
  commit id: "search"
  checkout develop
  merge feature/search
  branch release/1.1
  checkout release/1.1
  commit id: "bump version"
  checkout main
  merge release/1.1 tag: "v1.1"
  checkout develop
  merge release/1.1
```

Câu "tách branch từ release gần nhất" trong slide đúng với mô hình kiểu Git Flow / release branch. Với trunk-based, bạn luôn tách từ `main` mới nhất.

Góc nhìn senior: nghiên cứu DORA (*Accelerate*) cho thấy các team hiệu suất cao thường dùng branch ngắn và tích hợp liên tục. Git Flow không "sai", nhưng chi phí của nó (merge muộn, conflict lớn, release chậm) chỉ đáng khi bạn thực sự phải duy trì nhiều phiên bản song song. Khi chọn, hãy hỏi: *chúng ta deploy bao lâu một lần? có phải hỗ trợ nhiều version cùng lúc không? test tự động có đủ tin cậy để `main` luôn xanh không?*

## 5. Reflog: phao cứu sinh

Lỡ `reset --hard`, xoá nhầm branch, rebase hỏng? Gần như mọi thứ đều cứu được, vì Git ghi lại **mọi lần HEAD và các branch di chuyển** trong *reflog* (chỉ trên máy bạn, mặc định giữ khoảng 90 ngày với mục còn truy cập được, 30 ngày với mục không còn truy cập được).

```bash
git reflog
# 3f2a1b0 HEAD@{0}: reset: moving to HEAD~3
# 9c8d7e6 HEAD@{1}: commit: feat(booking): add cancel api
# ...

git switch -c rescue 9c8d7e6       # tạo branch tại commit tưởng đã mất
# hoặc
git reset --hard HEAD@{1}          # quay về trạng thái ngay trước lần reset

git reflog show feature/coupon     # reflog của riêng một branch
git branch feature/coupon <hash>   # khôi phục branch đã xoá
```

:::pitfall[Reflog không cứu được thay đổi chưa từng commit]{level=mid}
Giới hạn của `git reflog`: reflog **không** cứu được thay đổi chưa từng được commit hoặc stage. File chỉ nằm trong working directory mà bị `reset --hard` là mất. (Thay đổi đã `git add` thì còn blob "lơ lửng", tìm bằng `git fsck --lost-found`.) Bài học: commit sớm, commit thường xuyên trên nhánh của mình — dọn dẹp sau bằng rebase.
:::

Một công cụ nữa đáng biết: `git bisect` — tìm commit gây bug bằng tìm kiếm nhị phân.

```bash
git bisect start
git bisect bad                 # commit hiện tại lỗi
git bisect good v1.2.0         # tag này còn chạy đúng
git bisect run ./mvnw -q test -Dtest=BookingPriceTest   # tự động chạy test ở từng bước
git bisect reset
```

## 6. Quy trình code review với Pull Request

```mermaid
sequenceDiagram
  participant Dev
  participant GH as GitHub
  participant CI
  participant Rev as Reviewer
  Dev->>Dev: git switch -c feature/BK-42-cancel-booking
  Dev->>GH: git push -u origin feature/BK-42-cancel-booking
  Dev->>GH: Mở Pull Request (mô tả, cách test, ảnh/log)
  GH->>CI: Chạy build, test, lint, scan bảo mật
  CI-->>GH: Kết quả (bắt buộc xanh)
  Rev->>GH: Review, comment
  Dev->>GH: Push commit sửa (hoặc fixup)
  Rev->>GH: Approve
  GH->>GH: Squash/merge vào main, xoá branch
```

Từ phía **tác giả PR**:

- PR nhỏ (lý tưởng < 400 dòng thay đổi). PR khổng lồ sẽ được review hời hợt.
- Mô tả: *vấn đề gì, giải pháp gì, vì sao chọn cách này, test thế nào, rủi ro gì*.
- Tự review diff của mình trước khi nhờ người khác.
- Tách refactor thuần và thay đổi hành vi ra hai PR.

Từ phía **reviewer**, theo thứ tự ưu tiên:

1. Thiết kế và tính đúng đắn: có giải quyết đúng vấn đề không, edge case, concurrency, transaction.
2. Bảo mật và dữ liệu: input validation, phân quyền, secret, migration có an toàn không (khoá bảng? rollback được không?).
3. Test: có test cho hành vi mới và bug vừa sửa không.
4. Khả năng đọc, đặt tên.
5. Style — để cho formatter/linter lo, đừng tốn công người.

Cấu hình bảo vệ trên GitHub: *branch protection* cho `main` (cấm push thẳng, bắt buộc PR, bắt buộc CI xanh, ít nhất 1 approval), `CODEOWNERS` để tự động gán người review theo thư mục.

## Bài tập

**Đề (diễn đạt lại):** Tạo một repo GitHub để chứa bài tập của khoá. Đẩy toàn bộ bài tập đã làm lên theo cấu trúc: mỗi buổi học có một nhánh riêng (ví dụ buổi "toán tử và điều kiện", buổi "mảng, chuỗi, I/O"); từ nhánh buổi học, tạo nhánh con cho từng bài tập, đưa code vào, rồi merge các nhánh bài tập về nhánh buổi học.

:::pitfall[Branch `a/b` không thể tồn tại cùng branch `a/b/c`]{level=junior}
Nếu đặt tên nhánh buổi học là `feature/03-operators-conditions` và nhánh bài là `feature/03-operators-conditions/01`, Git sẽ báo lỗi:

```text
fatal: cannot lock ref 'refs/heads/feature/03-operators-conditions/01':
'refs/heads/feature/03-operators-conditions' exists; cannot create 'refs/heads/feature/03-operators-conditions/01'
```

Lý do nằm ở object model: branch được lưu dưới dạng file trong `.git/refs/heads/`. `feature/03-operators-conditions` đã là một **file**, nên không thể đồng thời là **thư mục** chứa `01`. (Đề cũng ghi hai tên repo hơi khác nhau, mình chọn một tên thống nhất.) Cách sửa: đặt nhánh buổi học ở một "lá" khác, ví dụ `lesson/03-operators-conditions` và nhánh bài là `exercise/03-operators-conditions/01`, hoặc dùng dấu gạch: `feature/03-operators-conditions-ex01`.
:::

**Lời giải:**

```bash
mkdir f01-homework && cd f01-homework
git init -b main
cat > .gitignore <<'EOF'
target/
out/
*.class
.idea/
*.iml
.DS_Store
EOF
echo "# Homework - Fundamentals of Backend" > README.md
git add .gitignore README.md
git commit -m "chore: init repository"

gh repo create f01-homework --private --source=. --remote=origin --push
# hoặc tạo trên web rồi: git remote add origin <url> && git push -u origin main

# --- Buổi 03 ---
git switch -c lesson/03-operators-conditions main
git push -u origin lesson/03-operators-conditions

git switch -c exercise/03-operators-conditions/01 lesson/03-operators-conditions
mkdir -p lesson03 && cp ~/old-code/lesson03/Ex01.java lesson03/
git add lesson03/Ex01.java
git commit -m "feat(lesson03): add exercise 01 - classify triangle"
git push -u origin exercise/03-operators-conditions/01

git switch lesson/03-operators-conditions
git merge --no-ff exercise/03-operators-conditions/01 -m "merge exercise 03/01 into lesson 03"
git push

# --- Buổi 05: lặp lại với exercise/05-arrays-text-io/02 ---
git switch -c lesson/05-arrays-text-io main
git switch -c exercise/05-arrays-text-io/02
# ... copy code, add, commit, push, switch về lesson, merge --no-ff

git log --oneline --graph --all     # kiểm tra cấu trúc
```

Giải thích:

- `--no-ff` giữ lại merge commit, nhìn `git log --graph` sẽ thấy rõ bài nào được gộp vào buổi nào — đúng mục đích của bài tập.
- Trong thực tế, bước merge nên đi qua **Pull Request** trên GitHub (exercise → lesson) để luyện quy trình review, thay vì merge ở máy.
- Đã có `.gitignore` ngay commit đầu nên không lỡ đẩy file `.class` hay cấu hình IDE lên.

**Bài thêm (tự đặt) — luyện conflict và reflog:**

```bash
git switch -c a main && echo "price = 100" > p.txt && git add p.txt && git commit -m "a"
git switch -c b main && echo "price = 120" > p.txt && git add p.txt && git commit -m "b"
git switch main && git merge a && git merge b        # conflict ở p.txt
# sửa p.txt, xoá marker, git add p.txt, git commit
git reset --hard HEAD~2                              # "lỡ tay"
git reflog                                           # tìm lại hash merge commit
git reset --hard HEAD@{1}                            # cứu lại
```

## Câu hỏi phỏng vấn

### Junior

:::interview[Merge conflict xảy ra khi nào và giải quyết thế nào?]{level=junior}
Khi hai nhánh sửa cùng vùng dòng của một file, hoặc một bên sửa còn bên kia xoá/đổi tên file. Mở file, chọn giữ bên nào hoặc kết hợp, xoá các marker `<<<<<<< ======= >>>>>>>`, `git add`, rồi `commit` (hoặc `rebase --continue`). Sau đó build và chạy test vì conflict có thể sai về logic dù đúng cú pháp.
:::

:::interview[Fast-forward merge là gì? Khi nào Git tạo merge commit?]{level=junior}
Nếu nhánh đích chưa có commit mới nào kể từ lúc tách nhánh, Git chỉ cần dời con trỏ của nhánh đích lên commit cuối của nhánh feature: đó là fast-forward, không có commit mới. Nếu cả hai nhánh đều có commit mới, Git làm three-way merge dựa trên merge base và tạo một merge commit có hai cha. `git merge --no-ff` ép tạo merge commit kể cả khi fast-forward được, để giữ dấu vết của feature.
:::

### Mid

:::interview[Merge và rebase khác nhau thế nào? Khi nào dùng cái nào?]{level=mid}
Merge giữ nguyên lịch sử và tạo merge commit có hai cha. Rebase chép lại các commit của bạn lên đầu nhánh đích, tạo commit mới với hash mới, cho lịch sử thẳng. Dùng rebase cho nhánh cá nhân chưa chia sẻ (cập nhật từ main, dọn commit trước PR); dùng merge (hoặc squash merge qua PR) để đưa vào nhánh chung. Không rebase commit đã được người khác dựa vào.
:::

:::interview[revert và reset khác nhau thế nào?]{level=mid}
`reset` di chuyển con trỏ branch về commit cũ — viết lại lịch sử, chỉ an toàn trên nhánh cá nhân. `revert` tạo một commit mới đảo ngược thay đổi của commit cũ — không viết lại lịch sử, an toàn trên nhánh chung như `main`.
:::

:::interview[--force-with-lease khác --force thế nào?]{level=mid}
`--force` ghi đè remote bất kể trên đó có gì. `--force-with-lease` chỉ ghi đè nếu remote vẫn đang ở đúng commit mà bạn biết lần cuối (theo remote-tracking branch); nếu ai đó vừa push thêm, lệnh bị từ chối, tránh xoá mất công của đồng đội.
:::

:::interview[Squash merge có ưu nhược điểm gì?]{level=mid}
Ưu: mỗi PR thành một commit trên main, lịch sử gọn, revert cả tính năng chỉ cần revert một commit. Nhược: mất chi tiết các commit nhỏ trong PR (khó bisect bên trong), và nếu nhánh feature vẫn tiếp tục được dùng sau khi squash thì Git không nhận ra các commit đã được merge, dễ sinh conflict lặp lại.
:::

:::interview[Cherry-pick dùng khi nào, có rủi ro gì?]{level=mid}
Khi cần đưa một commit cụ thể sang nhánh khác mà không merge cả nhánh — điển hình là đưa hotfix từ main sang nhánh release cũ. Rủi ro: tạo ra commit trùng nội dung với hash khác ở hai nhánh, về sau merge hai nhánh có thể conflict; và commit được pick có thể phụ thuộc vào commit khác chưa có ở nhánh đích. Dùng `-x` để ghi nguồn gốc.
:::

### Senior

:::interview[Lỡ reset --hard mất 3 commit, hoặc xoá nhầm branch chưa merge. Bạn cứu thế nào?]{level=senior}
Dùng `git reflog` để thấy các vị trí trước đó của HEAD, tìm hash trước lần reset (hoặc commit cuối của branch đã xoá), rồi `git branch rescue <hash>` hoặc `git reset --hard HEAD@{n}`. Commit vẫn còn trong object database cho đến khi bị gc (mặc định cỡ 30–90 ngày). Thay đổi chưa từng stage/commit thì không cứu được bằng reflog.
:::

:::interview[Git Flow hay trunk-based? Bạn chọn thế nào cho một team?]{level=senior}
Tuỳ cách release. Git Flow hợp sản phẩm có phiên bản, phải hỗ trợ nhiều version song song (app mobile, thư viện, on-premise) — đổi lại tích hợp muộn, conflict lớn. Trunk-based hợp với dịch vụ web deploy liên tục: branch sống ngắn, main luôn deploy được, tính năng dở dang ẩn sau feature flag — nhưng đòi hỏi CI nhanh, test tự động tin cậy, review nhanh. Mình xem tần suất deploy, số version cần duy trì và độ trưởng thành của test để quyết định, và thường nghiêng về trunk-based + release branch khi cần hotfix bản cũ.
:::

:::interview[Làm sao để tìm commit nào gây ra một bug hồi quy trong 500 commit gần nhất?]{level=senior}
`git bisect`: đánh dấu một commit tốt và một commit xấu, Git chia đôi dần, mỗi bước bạn (hoặc một script qua `git bisect run`) cho biết commit đó tốt hay xấu — khoảng log2(500) ≈ 9 bước. Điều kiện để bisect hiệu quả là mỗi commit đều build được và test được, đó là lý do commit hygiene quan trọng.
:::

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| branch | /bræntʃ/ | nhánh | "A branch is just a pointer to a commit." |
| merge conflict | /mɜːrdʒ ˈkɑːnflɪkt/ | xung đột khi gộp | "We hit a merge conflict because both teams edited the pricing logic." |
| resolve | /rɪˈzɑːlv/ | giải quyết | "After resolving the conflict, I always rerun the test suite." |
| rebase | /ˌriːˈbeɪs/ | đặt lại gốc nhánh | "I rebase my feature branch onto main before opening a pull request." |
| fast-forward | /ˌfæst ˈfɔːrwərd/ | tua thẳng con trỏ | "Since main hadn't moved, the merge was a fast-forward." |
| squash | /skwɑːʃ/ | gộp commit | "We squash each pull request into a single commit on main." |
| cherry-pick | /ˈtʃeri pɪk/ | chép một commit sang nhánh khác | "We cherry-picked the hotfix onto the release branch." |
| revert | /rɪˈvɜːrt/ | hoàn tác bằng commit ngược | "On a shared branch, revert is safer than reset." |
| rewrite history | /ˌriːˈraɪt ˈhɪstəri/ | viết lại lịch sử | "Never rewrite history that other people have already pulled." |
| reflog | /ˈriːflɑːɡ/ | nhật ký di chuyển của ref | "The reflog saved me after an accidental hard reset." |
| trunk-based development | /trʌŋk beɪst dɪˈveləpmənt/ | phát triển trên nhánh chính | "With trunk-based development, unfinished features hide behind flags." |
| feature flag | /ˈfiːtʃər flæɡ/ | cờ bật/tắt tính năng | "We merged the code behind a feature flag and enabled it gradually." |
| pull request | /pʊl rɪˈkwest/ | yêu cầu gộp code | "Small pull requests get faster and better reviews." |
| regression | /rɪˈɡreʃn/ | lỗi hồi quy | "I used git bisect to find the commit that introduced the regression." |

---

*Ghi chép dựa trên khoá Fundamentals of Backend (Ronin Engineer), viết lại theo cách hiểu của mình.*
