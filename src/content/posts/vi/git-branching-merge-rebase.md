---
title: "Git trong team: branch, merge hay rebase, conflict, reflog và Pull Request"
description: "Vì sao nhánh sống lâu sinh conflict và vì sao viết lại lịch sử chung làm hỏng việc của người khác: fast-forward, resolve conflict, merge hay rebase, revert hay reset, Git Flow hay trunk-based, reflog, bisect, Pull Request, và cách kiểm conflict do AI resolve."
date: 2026-11-17
area: devops-tooling
level: mid
kind: concept
series: backend-fundamentals
tags: [branching-strategy, merge-vs-rebase, merge-conflict, reflog, git-bisect, pull-request]
---

> Cụm bài **Git**: [1. Commit và object model](/posts/git) · **2. Branching, merge, rebase và PR**

:::summary
```mermaid
flowchart TD
  Q{"Commit đã có người<br/>khác dựa vào?"} -->|chưa| P["Rebase, reset, amend:<br/>thoải mái"]
  Q -->|rồi| S["Merge, revert:<br/>thêm commit, không viết lại"]
  P --> F["Đẩy lại bằng<br/>--force-with-lease"]
```

- Branch là con trỏ; conflict lớn dần theo thời gian nhánh sống và số người sửa cùng vùng.
- Merge giữ lịch sử thật; rebase cho lịch sử thẳng bằng commit **mới**, chỉ làm với commit chưa ai dùng.
- Resolve conflict xong phải build và chạy test: "sạch marker" không có nghĩa là đúng logic.
- Nhánh chung hoàn tác bằng `revert`; reflog cứu gần như mọi commit "đã mất", trừ thay đổi chưa commit hay stage.
- Chọn Git Flow hay trunk-based theo cách release; mọi thay đổi vào `main` đi qua PR nhỏ, CI xanh.

**Đọc tiếp nếu:** team bạn hay "merge hell" cuối sprint, hoặc bạn để AI agent tự resolve conflict và force push.
:::

::::sheet
### Branch là con trỏ
**Branch** cho mỗi người một ngữ cảnh riêng để làm song song, xong thì gộp lại. Branch chỉ là con trỏ tới commit, nên tạo và xoá gần như miễn phí.

- Tạo và chuyển nhánh: `git switch -c feature/BK-123-search`
- Đặt tên theo loại việc: `feature/`, `fix/`, `chore/`
- Kèm mã ticket để truy vết

### Fast-forward hay merge commit
Nhánh đích đứng yên thì Git chỉ **dời con trỏ** (fast-forward). Cả hai cùng có commit mới thì Git tạo **merge commit** có hai cha; `--no-ff` ép tạo luôn.

```mermaid
flowchart TD
  A["git merge feature"] --> B{"main có commit mới?"}
  B -->|không| C["Fast-forward: dời con trỏ"]
  B -->|có| D["Merge commit hai cha"]
  D --> E{"Sửa cùng vùng dòng?"}
  E -->|có| F["Conflict: sửa tay, build, test"]
```

### Merge hay rebase
Cả hai đưa thay đổi sang nhánh kia. Merge giữ lịch sử thật; **rebase** chép commit của bạn lên đầu nhánh đích, tạo **hash mới**, lịch sử thẳng.

| | Merge | Rebase |
| --- | --- | --- |
| Viết lại commit | Không | Có, hash mới |
| Nhánh đã chia sẻ | An toàn | Nguy hiểm |
| Resolve conflict | Một lần | Có thể từng commit |

### Hoàn tác: revert, reset, reflog
Trên nhánh chung, hoàn tác bằng **`revert`** (thêm commit ngược). **`reset`** viết lại lịch sử, chỉ dùng trên nhánh riêng. **Reflog** ghi mọi lần HEAD di chuyển.

- `reset --soft`: giữ staging và file
- `reset --mixed` (mặc định): bỏ staging, giữ file
- `reset --hard`: ghi đè cả file
- Lỡ tay: `git reflog` tìm hash, tạo branch tại đó

### Chọn chiến lược branching
Chọn theo cách bạn **release**. Nhiều phiên bản song song thì Git Flow; deploy liên tục với CI mạnh thì **trunk-based**, đổi lại cần feature flag.

| Chiến lược | Hợp với | Rủi ro |
| --- | --- | --- |
| Git Flow | Mobile, thư viện, on-premise | Nhánh dài, merge hell |
| GitHub Flow | Web app deploy thường xuyên | Cần CI tốt |
| Trunk-based | CI/CD mạnh, deploy nhiều lần | Cần kỷ luật, feature flag |

### Ghi nhớ
- Branch chỉ là con trỏ, tạo xoá gần như miễn phí.
- Resolve conflict xong phải build và chạy test.
- Không rebase commit đã push lên nhánh người khác dùng.
- Nhánh chung: revert, không reset.
### Điểm phỏng vấn
- Merge khác rebase? → Merge giữ lịch sử; rebase tạo hash mới, lịch sử thẳng.
- `--force-with-lease` khác `--force`? → Từ chối nếu remote có commit bạn chưa thấy.
- Tìm commit gây bug trong 500 commit? → `git bisect`, khoảng 9 bước nhị phân.
### Lỗi thường gặp
- Tưởng conflict resolve sạch là đúng logic, không chạy test.
- Quên rằng khi rebase, "ours" và "theirs" bị đảo ngược.
- Mong reflog cứu thay đổi chưa từng commit hay stage.
::::

## 1. Vấn đề thật

Hai dev sửa `totalPrice` trên hai nhánh sống 3 tuần. Merge ra conflict ở 12 file; bản resolve hết marker, build xanh, nhưng giá không còn trừ discount. Hôm sau ai đó `reset --hard` rồi `push --force` lên nhánh release và xoá mất 2 commit của đồng nghiệp.

## 2. Vì sao làm chung lại khó

**Ý chính:** hai nguồn rắc rối: **độ lệch** giữa các nhánh (càng sống lâu càng nhiều vùng sửa chồng nhau) và **viết lại lịch sử đã chia sẻ** (người khác đang dựa trên hash cũ).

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

| Rắc rối | Gốc | Cũng gặp ở |
| --- | --- | --- |
| Conflict lớn khi merge | nhánh lệch lâu, cùng sửa một vùng | hai migration DB cùng sửa một bảng; hai người sửa offline một tài liệu |
| Resolve "sạch" mà sai | Git chỉ so dòng, không hiểu ý nghĩa | merge file cấu hình YAML, OpenAPI spec |
| Mất commit của người khác | rebase, reset rồi force push lên nhánh chung | ghi đè object storage không kiểm version (lost update) |
| Không tìm được commit gây bug | commit trộn nhiều ý, có commit không build | mọi hệ thống mà đơn vị rollback quá to |

Cách chữa chung: tích hợp sớm và thường xuyên (nhánh ngắn), chỉ viết lại thứ chưa ai thấy, và để test làm trọng tài sau mỗi lần gộp.

## 3. Mô hình tư duy

**Ý chính:** trước mỗi lệnh, hỏi hai câu: **commit này đã có ai dựa vào chưa?** và **nhánh này sẽ sống bao lâu?**

| Thao tác | Dùng khi | Không dùng khi |
| --- | --- | --- |
| `git rebase main` | nhánh feature của riêng bạn, chưa ai dựa vào | nhánh người khác đã kéo về và commit lên |
| `git merge` (merge commit) | gộp vào nhánh chung, cần giữ dấu "feature vào lúc nào" | chỉ để cập nhật nhánh cá nhân (lịch sử rối) |
| Squash and merge | PR nhiều commit "wip", team trunk-based | cần giữ từng commit để `bisect` chi tiết |
| `git revert` | hoàn tác trên `main`, `release/*` | commit chưa push (amend hoặc reset nhanh hơn) |
| `git reset --hard` | nhánh riêng, đã chắc chắn | nhánh chung; còn thay đổi chưa commit muốn giữ |
| `git push --force-with-lease` | đẩy lại nhánh riêng sau rebase | nhánh chung (dùng revert) |
| `git cherry-pick -x` | đưa một hotfix sang nhánh release | cách tích hợp chính giữa hai nhánh |
| Git Flow | nhiều phiên bản song song: mobile, thư viện, on-premise | web app deploy nhiều lần mỗi ngày |
| Trunk-based | CI/CD mạnh, test đủ tin, có feature flag | test yếu, không ai giữ `main` xanh |

## 4. Trong thực tế

**Ý chính:** nhánh ngắn, cập nhật từ `main` mỗi ngày, dọn lịch sử trước PR, và chỉ force push kiểu có kiểm.

```bash
git switch -c feature/BK-123-coupon        # nhánh mới từ main mới nhất
git pull --rebase                          # cập nhật nhánh cá nhân, lịch sử thẳng
git rebase main                            # trước khi mở PR
# conflict: sửa file, xoá marker, rồi
git add src/Pricing.java && git rebase --continue
./mvnw -q test                             # resolve xong luôn build và test
git rebase -i main                         # gộp "wip", "fix typo"
git push --force-with-lease --force-if-includes
git revert 9f8e7d                          # hoàn tác trên main: thêm commit ngược
git reflog                                 # lỡ tay: tìm hash, tạo branch tại đó
```

`--force-with-lease` từ chối nếu remote đã khác lần cuối bạn fetch; IDE hay tự fetch nền làm nó mất tác dụng, nên thêm `--force-if-includes` (Git 2.30+). Công cụ khác: Mercurial có `hg rebase`, `hg backout` (tương đương revert); GitLab, Bitbucket có merge request và branch protection giống GitHub.

::::deep[Branching: lệnh, đặt tên, fast-forward và detached HEAD]
Mỗi người một ngữ cảnh riêng để làm song song; branch chỉ là con trỏ nên tạo, xoá gần như miễn phí.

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
`checkout` vừa đổi branch, vừa khôi phục file, vừa vào detached HEAD; giờ có `git switch` (đổi branch) và `git restore` (khôi phục file). Hai lệnh mới hết nhãn "experimental" từ Git 2.51; `checkout` vẫn được giữ.
:::

**Đặt tên** theo loại việc, khớp commit type: `feature/`, `fix/`, `refactor/`, `chore/`, `docs/`, kèm mã ticket như `feature/BK-123-search-by-city`. Tách từ đâu tuỳ chiến lược branching.

:::tradeoff[Fast-forward vs merge commit (`--no-ff`)]{level=mid}
| Khi `git merge feature/x` vào `main`, mà `main`... | Git làm gì |
| --- | --- |
| Chưa có commit mới | **Fast-forward**: dời con trỏ, không có commit mới |
| Có commit mới | Tìm **merge base**, *three-way merge*, tạo **merge commit** hai cha |

`git merge --no-ff` ép luôn tạo merge commit để giữ dấu vết "đây là một feature".
:::

- Không có branch, Dev A (Hotel) và Dev B (Room) commit chung một dòng, nên code lỗi của A làm hỏng phần của B.
- Detached HEAD: HEAD trỏ thẳng vào commit thay vì vào branch. `checkout` vẫn chạy được, nhưng nên quen cả hai lệnh mới.
- Merge base là tổ tiên chung gần nhất; three-way merge so mỗi bên với merge base để biết ai đổi gì.
- Tách branch từ release gần nhất, `develop` hay `main` tuỳ chiến lược branching.

**Hình dung:** branch là bookmark; merge thêm trang "gộp hai mạch", rebase chép trang của bạn ra sau trang mới nhất.
::::

::::deep[Merge conflict: các bước, ours/theirs, zdiff3 và rerere]
Git không tự quyết được thì bạn sửa tay; sửa xong vẫn phải build và chạy test. Conflict hay gặp nhất: hai nhánh sửa **cùng một vùng dòng**.

```java
public BigDecimal totalPrice(Booking b) {
<<<<<<< HEAD
    return b.nightlyPrice().multiply(BigDecimal.valueOf(b.nights()));
=======
    return b.nightlyPrice().multiply(BigDecimal.valueOf(b.nights())).subtract(b.discount());
>>>>>>> feature/coupon
}
```

| # | Bước |
| --- | --- |
| 1 | Mở file "both modified" trong `git status` |
| 2 | Giữ một bên hoặc **kết hợp** (ví dụ trên cần cả discount) |
| 3 | **Xoá hết các dấu** `<<<<<<<`, `=======`, `>>>>>>>` |
| 4 | `git add <file>` rồi `git commit` (hoặc `git rebase --continue`) |

:::pitfall[Conflict đã resolve sạch vẫn có thể sai logic]{level=junior}
Ví dụ gọi một hàm mà nhánh kia đã đổi chữ ký. **Build và chạy test sau khi resolve merge conflict.**
:::

:::pitfall[Khi rebase, "ours" và "theirs" bị đảo ngược]{level=mid}
Với `git checkout --ours file` / `--theirs file` khi rebase: ours là nhánh bạn rebase lên, theirs là commit của bạn đang được chép lại.
:::

`git merge --abort` / `git rebase --abort` quay về như trước. Phòng hơn chữa: branch sống ngắn, đưa `main` vào thường xuyên, tách refactor lớn ra PR riêng, thống nhất formatter.

- Ngoài cùng vùng dòng: một nhánh sửa file X, nhánh kia xoá X (*modify/delete conflict*); hai nhánh đổi tên một file thành hai tên khác nhau (*rename/rename*).
- `--ours` / `--theirs` lấy nguyên một bên. Formatter thống nhất để không conflict vì khoảng trắng.

:::til[`merge.conflictstyle zdiff3` hiện cả nội dung gốc khi conflict]{level=mid}
Bật `git config --global merge.conflictstyle zdiff3` (có từ Git 2.35) để conflict marker hiện cả **nội dung gốc** ở merge base (tổ tiên chung) bên cạnh hai phía. Nhờ đó biết mỗi bên đã đổi gì so với ban đầu.
:::

`git rerere` (reuse recorded resolution) ghi nhớ cách bạn đã resolve một conflict để tự áp dụng lại lần sau gặp đúng conflict đó.
::::

::::deep[Merge vs rebase: bảng so sánh, squash, cherry-pick, revert]
Merge giữ lịch sử như đã xảy ra; rebase viết lại commit để lịch sử thẳng, chỉ làm với commit chưa ai dùng.

```bash
# Đang ở feature/coupon, main đã có commit mới
git merge main      # tạo merge commit trên feature/coupon
git rebase main     # "nhấc" các commit của feature/coupon, đặt lại lên đầu main
```

:::tradeoff[Merge vs rebase]{level=mid}
Rebase `X`, `Y` lên `A - B - C` cho `A - B - C - X' - Y'`: `X'`, `Y'` là **commit mới** vì cha đã đổi.

| | Merge | Rebase |
| --- | --- | --- |
| Lịch sử | Giữ đúng như đã xảy ra; có merge commit | Thẳng, như viết tuần tự |
| Viết lại commit | Không | Có (hash mới) |
| Nhánh đã chia sẻ | An toàn | **Nguy hiểm** |
| Resolve conflict | Một lần cho cả nhánh | Có thể ở từng commit |
| `git bisect`, `git log` | Rối hơn khi nhiều merge | Gọn |
| "Feature vào lúc nào" | Rõ nhờ merge commit | Mất, trừ khi dùng `--no-ff` khi merge cuối |
:::

:::pitfall[Rebase commit đã chia sẻ làm hỏng nhánh của người khác]{level=mid}
**Không rebase commit đã push lên nhánh người khác đang dùng.** Đẩy lại nhánh riêng bằng `git push --force-with-lease` (không phải `--force`): nó từ chối ghi đè nếu remote có commit bạn chưa thấy.
:::

Nhịp làm hay dùng: đang làm thì `git pull --rebase`, trước PR thì `git rebase -i main`, merge PR bằng *merge commit*, *squash and merge* hoặc *rebase and merge*.

| Lệnh | Làm gì |
| --- | --- |
| **Squash** | Gộp commit (`git rebase -i HEAD~4`, `pick` thành `squash` hoặc `fixup`) |
| **Cherry-pick** | Chép một commit sang nhánh khác; hợp cho hotfix |
| **Revert** | Commit ngược, an toàn trên `main` |

- Lý do: người khác đang dựa trên commit cũ. Rebase nhánh feature của riêng bạn thì thoải mái.
- Squash and merge gộp cả PR thành một commit, phổ biến nhất với trunk-based. `git pull --rebase` dùng để cập nhật nhánh feature cá nhân; `rebase -i` để gộp, sửa commit cho sạch.
- Cherry-pick không nên là cách tích hợp chính vì sinh commit trùng nội dung ở hai nhánh.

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
::::

::::deep[reset: ba chế độ, so với revert]
:::tradeoff[reset vs revert để hoàn tác commit]{level=mid}
```bash
git reset --soft HEAD~1    # bỏ commit cuối, thay đổi vẫn nằm trong staging
git reset --mixed HEAD~1   # (mặc định) bỏ commit, thay đổi về working directory
git reset --hard HEAD~1    # bỏ commit VÀ xoá thay đổi — cẩn thận
```

`reset` dời con trỏ branch, tức viết lại lịch sử; `git revert <hash>` tạo commit mới đảo ngược. Trên nhánh chung, dùng `revert`.
:::
::::

::::deep[Chiến lược branching: Git Flow, GitHub Flow, trunk-based và DORA]
Chọn theo cách release: nhiều phiên bản song song thì Git Flow, deploy liên tục với CI tốt thì trunk-based.

:::tradeoff[Git Flow vs GitHub Flow vs trunk-based development]{level=senior}
| | Git Flow | GitHub Flow | Trunk-based development |
| --- | --- | --- | --- |
| Nhánh sống lâu | `main`, `develop` | `main` | `main` (trunk) |
| Nhánh tạm | `feature/*`, `release/*`, `hotfix/*` | `feature/*` | Rất ngắn (< 1–2 ngày) hoặc commit thẳng |
| Release | Cắt `release/x.y` từ `develop`, merge vào `main` + tag | Merge vào `main` là deploy | `main` luôn deploy được |
| Tính năng dở | Feature branch dài ngày | Feature branch | Ẩn sau **feature flag** |
| Hợp với | Mobile app, thư viện, on-premise, nhiều version | Web app nhỏ/vừa | CI/CD mạnh, deploy nhiều lần/ngày |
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

Hỏi: *deploy bao lâu một lần? hỗ trợ nhiều version cùng lúc không? test có đủ tin để `main` luôn xanh?* Pipeline trunk-based ở [CI/CD cho backend](/posts/ci-cd-pipeline-cho-backend).

- Rủi ro: Git Flow có branch dài nên merge hell, tích hợp muộn; GitHub Flow cần CI tốt; trunk-based cần kỷ luật test, feature flag, review nhanh.
- Feature flag là công tắc bật/tắt tính năng lúc chạy. Trunk-based release từ trunk hoặc nhánh release cắt ra. Git Flow ổn định nhánh release rồi mới merge.
- "Tách branch từ release gần nhất" đúng với Git Flow hay mô hình release branch; trunk-based luôn tách từ `main` mới nhất.
- Nghiên cứu DORA (sách *Accelerate*): team hiệu suất cao thường dùng branch ngắn và tích hợp liên tục. Git Flow không "sai", nhưng chi phí (merge muộn, conflict lớn, release chậm) chỉ đáng khi phải duy trì nhiều phiên bản.
- Pipeline trunk-based: CI trên PR, merge vào `main` là lên staging, release bằng tag.
::::

::::deep[Reflog và bisect: cứu commit "mất", tìm commit gây bug]
Git ghi mọi lần HEAD và branch di chuyển, nên commit "mất" vì `reset --hard`, xoá nhầm branch hay rebase hỏng gần như luôn tìm lại được.

Reflog chỉ nằm trên máy bạn, giữ mục còn truy cập được khoảng 90 ngày, mục không còn truy cập được 30 ngày (mặc định của `gc.reflogExpire` và `gc.reflogExpireUnreachable`).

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
File chỉ nằm trong working directory mà bị `reset --hard` là mất. Đã `git add` thì còn blob, tìm bằng `git fsck --lost-found`. Commit sớm, dọn sau bằng rebase.
:::

`git bisect` tìm commit gây bug bằng tìm kiếm nhị phân, mỗi bước loại một nửa số commit: 500 commit cần khoảng 9 bước.

```bash
git bisect start
git bisect bad                 # commit hiện tại lỗi
git bisect good v1.2.0         # tag này còn chạy đúng
git bisect run ./mvnw -q test -Dtest=BookingPriceTest   # tự động chạy test ở từng bước
git bisect reset
```

Reflog giống lịch sử trình duyệt: tab đã đóng vẫn mở lại được. Mặc định giữ như trên. Blob của thay đổi đã stage là blob "lơ lửng". Commit thường trên nhánh của mình.
::::

::::deep[Quy trình code review với Pull Request]
Mọi thay đổi vào `main` đi qua một PR nhỏ, CI xanh, ít nhất một người duyệt; reviewer lo thiết kế và tính đúng, style để máy lo. Cách review chi tiết ở [code review hiệu quả](/posts/code-review-hieu-qua); PR do agent mở ở [duyệt code AI viết](/posts/duyet-code-ai-viet).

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

Hai thói quen quan trọng nhất: PR nhỏ (lý tưởng < 400 dòng thay đổi) và tự review diff của mình trước khi nhờ người khác.

**Tác giả PR:**

- PR nhỏ (lý tưởng < 400 dòng thay đổi). PR khổng lồ sẽ được review hời hợt.
- Mô tả: *vấn đề gì, giải pháp gì, vì sao chọn cách này, test thế nào, rủi ro gì*.
- Tự review diff của mình trước khi nhờ người khác.
- Tách refactor thuần và thay đổi hành vi ra hai PR.

**Reviewer**, theo thứ tự ưu tiên:

1. Thiết kế và tính đúng: giải quyết đúng vấn đề chưa, edge case, concurrency, transaction.
2. Bảo mật và dữ liệu: input validation, phân quyền, secret, migration có an toàn không (khoá bảng? rollback được không?).
3. Test: có test cho hành vi mới và bug vừa sửa không.
4. Khả năng đọc, đặt tên.
5. Style — để formatter/linter lo, đừng tốn công người.

Bảo vệ trên GitHub: *branch protection* cho `main` (cấm push thẳng, bắt buộc PR, CI xanh, ít nhất 1 approval) và file `CODEOWNERS` để tự gán người review theo thư mục.
::::

::::deep[Luyện tay: repo bài tập theo chủ đề, conflict và reflog]
**Đề:** Tạo một repo GitHub chứa bài tập lập trình của bạn. Mỗi chủ đề có một nhánh riêng (ví dụ "toán tử và điều kiện", "mảng, chuỗi, I/O"). Từ nhánh chủ đề, tạo nhánh con cho từng bài, đưa code vào, rồi merge các nhánh bài về nhánh chủ đề. Gợi ý: đừng đặt nhánh bài là `<nhánh chủ đề>/01` — Git không cho branch `a/b` và `a/b/c` cùng tồn tại.

:::pitfall[Branch `a/b` không thể tồn tại cùng branch `a/b/c`]{level=junior}
Đặt nhánh chủ đề là `feature/03-operators-conditions` và nhánh bài là `feature/03-operators-conditions/01` thì Git báo lỗi:

```text
fatal: cannot lock ref 'refs/heads/feature/03-operators-conditions/01':
'refs/heads/feature/03-operators-conditions' exists; cannot create 'refs/heads/feature/03-operators-conditions/01'
```

Lý do: với backend mặc định, branch được lưu dưới dạng file trong `.git/refs/heads/`. `feature/03-operators-conditions` đã là **file**, nên không thể đồng thời là **thư mục** chứa `01`. Cách sửa: đặt nhánh chủ đề ở "lá" khác, ví dụ `lesson/03-operators-conditions` và nhánh bài `exercise/03-operators-conditions/01`, hoặc dùng gạch: `feature/03-operators-conditions-ex01`.
:::

```bash
mkdir f01-exercises && cd f01-exercises
git init -b main
cat > .gitignore <<'EOF'
target/
out/
*.class
.idea/
*.iml
.DS_Store
EOF
echo "# Exercises - Git basics" > README.md
git add .gitignore README.md
git commit -m "chore: init repository"

gh repo create f01-exercises --private --source=. --remote=origin --push
# hoặc tạo trên web rồi: git remote add origin <url> && git push -u origin main

# --- Chủ đề 03 ---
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

# --- Chủ đề 05: lặp lại với exercise/05-arrays-text-io/02 ---
git switch -c lesson/05-arrays-text-io main
git switch -c exercise/05-arrays-text-io/02
# ... copy code, add, commit, push, switch về lesson, merge --no-ff

git log --oneline --graph --all     # kiểm tra cấu trúc
```

- `--no-ff` giữ lại merge commit, nên `git log --graph` cho thấy rõ bài nào gộp vào chủ đề nào — đúng mục đích bài tập.
- Thực tế, bước merge nên đi qua **Pull Request** trên GitHub (exercise → lesson) để luyện quy trình review, thay vì merge ở máy.
- `.gitignore` có ngay commit đầu nên không lỡ đẩy file `.class` hay cấu hình IDE lên.

**Bài thêm:** luyện conflict và reflog — tạo hai nhánh cùng sửa một dòng, merge cả hai vào `main`, resolve, rồi "lỡ tay" `reset --hard` và cứu lại.

```bash
git switch -c a main && echo "price = 100" > p.txt && git add p.txt && git commit -m "a"
git switch -c b main && echo "price = 120" > p.txt && git add p.txt && git commit -m "b"
git switch main && git merge a && git merge b        # conflict ở p.txt
# sửa p.txt, xoá marker, git add p.txt, git commit
git reset --hard HEAD~2                              # "lỡ tay"
git reflog                                           # tìm lại hash merge commit
git reset --hard HEAD@{1}                            # cứu lại
```
::::

::::deep[Tham khảo]
Kiểm tháng 11/2026:

- [Git 2.23 release notes](https://github.com/git/git/blob/master/Documentation/RelNotes/2.23.0.adoc) (`git switch`, `git restore`) và [Git 2.51 release notes](https://github.com/git/git/blob/master/Documentation/RelNotes/2.51.0.adoc) ("no longer experimental").
- [Git 2.30 release notes](https://github.com/git/git/blob/master/Documentation/RelNotes/2.30.0.adoc): `--force-if-includes`.
- [Git 2.35 release notes](https://github.com/git/git/blob/master/Documentation/RelNotes/2.35.0.adoc): "Zealous diff3" (`zdiff3`).
- [git-gc](https://git-scm.com/docs/git-gc): `gc.reflogExpire` mặc định 90 ngày, `gc.reflogExpireUnreachable` 30 ngày.
- [git-push](https://git-scm.com/docs/git-push): `--force-with-lease` và lưu ý về fetch nền.
::::

## 5. Làm việc với AI

**Ý chính:** AI resolve conflict nhanh và tự tin, nhưng nó chỉ thấy dòng, không thấy ý định của hai nhánh. Lệnh viết lại lịch sử thì không bao giờ để agent tự chạy trên nhánh chung.

**Giao cho AI:** đề xuất cách resolve kèm giải thích mỗi bên đã đổi gì so với merge base, soạn kế hoạch `rebase -i`, giải thích một `git reflog` hay `git log --graph` rối, viết script cho `git bisect run`.

**Tự kiểm khi AI resolve conflict hoặc dọn lịch sử:**

- [ ] `git diff --check` không còn marker; `git diff HEAD` cho thấy ý của **cả hai** nhánh còn đó.
- [ ] Build và toàn bộ test chạy lại sau resolve, không chỉ test của file conflict.
- [ ] Có test cho hành vi mà nhánh kia thêm vào (ví dụ discount), không chỉ test cũ.
- [ ] Agent không chạy `reset --hard`, `push --force` hay `rebase` trên nhánh chung; force push chỉ bằng `--force-with-lease --force-if-includes` trên nhánh riêng.
- [ ] `main` có branch protection: cấm force push, bắt buộc PR và CI xanh.
- [ ] Commit sau rebase vẫn mỗi commit một ý, mỗi commit build được.

**Prompt mẫu:**

```text
Đang rebase feature/coupon lên main và có conflict ở Pricing.java (dán bên dưới, kèm zdiff3).
1. Với mỗi hunk: nêu main đã đổi gì và feature/coupon đã đổi gì so với merge base.
2. Đề xuất bản kết hợp giữ ý của CẢ HAI bên; nếu hai ý mâu thuẫn, dừng lại và hỏi tôi.
3. Liệt kê test cần có để chứng minh cả hai hành vi còn đúng.
Không chạy git push, git reset hay bất kỳ lệnh nào viết lại lịch sử.
```

## 6. Bài tập thời AI

**Ý chính:** luyện phán đoán khi gộp và khi cứu, không luyện gõ lệnh.

### Bài 1: Duyệt một conflict do AI resolve

`main` vừa thêm thuế, `feature/coupon` thêm discount. Agent báo: "Đã resolve, giữ cả hai thay đổi, build xanh."

```java
<<<<<<< HEAD
    return b.nightlyPrice().multiply(BigDecimal.valueOf(b.nights())).multiply(VAT_RATE);
=======
    return b.nightlyPrice().multiply(BigDecimal.valueOf(b.nights())).subtract(b.discount());
>>>>>>> feature/coupon
// Bản agent chọn:
    return b.nightlyPrice().multiply(BigDecimal.valueOf(b.nights())).subtract(b.discount());
```

Tìm lỗi, nêu test chứng minh, sửa.

::::deep[Lời giải Bài 1]
Bản resolve **bỏ mất thuế**: agent lấy nguyên phía `feature/coupon` nhưng báo "giữ cả hai". Build xanh vì code biên dịch được; test cũ không bắt vì test thuế mới nằm ở `main` và có thể chưa chạy, hoặc chạy nhưng agent chỉ chạy test của file conflict.

Test chứng minh: booking 2 đêm × 1.000.000, discount 100.000, `VAT_RATE = 1.08`: kỳ vọng có thuế, bản agent trả 1.900.000.

Sửa: kết hợp cả hai, nhưng **thứ tự thuế và discount là quyết định nghiệp vụ** (thuế tính trên giá đã giảm hay chưa giảm cho kết quả khác nhau), nên hỏi người sở hữu quy tắc giá trước khi chọn, ví dụ `(nightly × nights − discount) × VAT_RATE`. Ghi lý do vào message của merge commit hoặc commit sửa.
::::

### Bài 2: Chọn giữa hai chiến lược branching

Công ty có web app booking deploy 10 lần mỗi ngày và app mobile phải hỗ trợ 3 phiên bản đang chạy trên máy khách. AI đề xuất: (A) cả hai repo dùng Git Flow cho thống nhất; (B) web dùng trunk-based với feature flag, mobile dùng nhánh `release/x.y` để vá phiên bản cũ. Chọn, giải thích, và nêu điều kiện làm lựa chọn đổi.

::::deep[Lời giải Bài 2]
Chọn (B). Chiến lược theo cách release, không theo "thống nhất": web deploy liên tục nên nhánh dài của Git Flow chỉ thêm merge muộn và conflict lớn; mobile phải vá 3 phiên bản song song nên cần nhánh release để cherry-pick hotfix (`git cherry-pick -x`).

Điều kiện đổi: nếu test của web chưa đủ tin để `main` luôn xanh, hoặc chưa có feature flag, thì trunk-based sẽ đẩy lỗi lên production; khi đó dùng GitHub Flow (nhánh feature ngắn, PR, CI) trong lúc đầu tư test. Nếu mobile chuyển sang buộc cập nhật bản mới nhất, nhánh release dài không còn cần.
::::

### Bài 3: Đọc sự cố: commit biến mất sau khi agent "dọn lịch sử"

Đồng nghiệp báo 2 commit của họ trên `release/2.4` biến mất. Trên máy chạy agent:

```text
$ git reflog show release/2.4
a11f0c2 release/2.4@{0}: reset: moving to HEAD~3
7be92d4 release/2.4@{1}: commit: fix(payment): retry IPN on 502
5c01e9a release/2.4@{2}: pull: Fast-forward
```

Log CI cho thấy agent chạy `git push --force origin release/2.4` lúc 14:05. Chẩn đoán, việc làm trong 15 phút, sửa gốc.

::::deep[Lời giải Bài 3]
**Chẩn đoán:** agent `reset --hard HEAD~3` rồi `push --force` (không phải `--force-with-lease`), ghi đè remote và xoá các commit sau `a11f0c2`, gồm 2 commit của đồng nghiệp.

**15 phút:** báo team ngừng push lên `release/2.4`; khôi phục từ reflog: `git branch rescue 7be92d4`, kiểm `git log a11f0c2..rescue` có đủ commit, rồi đẩy lại (người giữ quyền, có thông báo). Nếu commit của đồng nghiệp không nằm trong reflog máy này (họ push sau lần pull cuối), lấy từ máy họ hoặc từ PR/CI đã build commit đó.

**Sửa gốc:** branch protection cấm force push lên `main` và `release/*`; agent không có quyền push nhánh chung; quy ước nhánh chung chỉ hoàn tác bằng `revert`.
::::

## Ghi nhớ

- [ ] Fast-forward khi nhánh đích đứng yên; `--no-ff` ép merge commit.
- [ ] Resolve conflict xong thì build và chạy test.
- [ ] Rebase chỉ trên nhánh riêng; đẩy lại bằng `--force-with-lease`.
- [ ] Nhánh chung dùng `revert`; `reset` có ba chế độ soft, mixed, hard.
- [ ] Chọn Git Flow hay trunk-based theo tần suất deploy, số version, độ tin của test.
- [ ] Reflog cứu commit đã mất, không cứu thay đổi chưa commit; `git bisect` tìm commit gây bug.
- [ ] Conflict do AI resolve: kiểm ý của cả hai nhánh còn đó; không để agent viết lại lịch sử nhánh chung.

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| merge conflict | /mɜːrdʒ ˈkɑːnflɪkt/ | xung đột khi gộp | "We hit a merge conflict because both teams edited the pricing logic." |
| rebase | /ˌriːˈbeɪs/ | đặt lại gốc nhánh | "I rebase my feature branch onto main before opening a pull request." |
| fast-forward | /ˌfæst ˈfɔːrwərd/ | tua thẳng con trỏ | "Since main hadn't moved, the merge was a fast-forward." |
| squash | /skwɑːʃ/ | gộp commit | "We squash each pull request into a single commit on main." |
| cherry-pick | /ˈtʃeri pɪk/ | chép một commit sang nhánh khác | "We cherry-picked the hotfix onto the release branch." |
| revert | /rɪˈvɜːrt/ | hoàn tác bằng commit ngược | "On a shared branch, revert is safer than reset." |
| reflog | /ˈriːflɑːɡ/ | nhật ký di chuyển của ref | "The reflog saved me after an accidental hard reset." |
| trunk-based development | /trʌŋk beɪst dɪˈveləpmənt/ | phát triển trên nhánh chính | "With trunk-based development, unfinished features hide behind flags." |
| feature flag | /ˈfiːtʃər flæɡ/ | cờ bật/tắt tính năng | "We merged the code behind a feature flag and enabled it gradually." |
| regression | /rɪˈɡreʃn/ | lỗi hồi quy | "I used git bisect to find the commit that introduced the regression." |
