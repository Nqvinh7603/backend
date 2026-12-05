---
title: "Git trong team: branch, merge hay rebase, conflict, reflog và Pull Request"
description: "Vì sao nhánh sống lâu sinh conflict và vì sao viết lại lịch sử chung làm hỏng việc của người khác: fast-forward, resolve conflict, merge hay rebase, revert hay reset, Git Flow hay trunk-based, reflog, bisect, Pull Request, và cách kiểm conflict do AI resolve."
date: 2026-11-17
area: devops-tooling
level: mid
access: free
kind: concept
series: backend-fundamentals
tags: [branching-strategy, merge-vs-rebase, merge-conflict, reflog, git-bisect, pull-request]
---

> Cụm bài **Git**: [1. Commit và object model](/posts/git) · **2. Branching, merge, rebase và PR**

:::summary
```mermaid
flowchart TD
  Q{"Commit đã có người<br/>khác dựa vào?"} -->|"chưa"| P["Rebase, reset, amend:<br/>thoải mái"]
  Q -->|"rồi"| S["Merge, revert:<br/>thêm commit, không viết lại"]
  P --> F["Đẩy lại bằng<br/>--force-with-lease"]
```

- Branch là con trỏ; conflict lớn dần theo thời gian nhánh sống và số người sửa cùng vùng.
- **Merge** giữ lịch sử thật; **rebase** cho lịch sử thẳng bằng commit mới, chỉ làm với commit chưa ai dùng.
- Resolve conflict xong phải build và chạy test: "sạch marker" không có nghĩa là đúng logic.
- Nhánh chung hoàn tác bằng `revert`; **reflog** cứu gần như mọi commit "đã mất".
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

## 1. Vấn đề

Hai dev sửa `totalPrice` trên hai nhánh sống **3 tuần**. Merge ra conflict ở 12 file; bản resolve hết marker, build xanh, nhưng giá không còn trừ discount. Hôm sau ai đó `reset --hard` rồi `push --force` lên nhánh release, xoá mất 2 commit của đồng nghiệp.

## 2. Ý chính

Hai nguồn rắc rối: **độ lệch** giữa các nhánh (càng sống lâu càng nhiều vùng sửa chồng nhau) và **viết lại lịch sử đã chia sẻ** (người khác đang dựa trên hash cũ). Git chỉ so dòng, nên test là trọng tài sau mỗi lần gộp.

Trước mỗi lệnh, hỏi hai câu: commit này đã có ai dựa vào chưa, và nhánh này sẽ sống bao lâu.

| Thao tác | Dùng khi | Không dùng khi |
| --- | --- | --- |
| `git rebase main` | nhánh feature riêng, chưa ai dựa vào | nhánh người khác đã kéo về |
| `git merge` | gộp vào nhánh chung, giữ dấu "feature vào lúc nào" | chỉ để cập nhật nhánh cá nhân |
| Squash and merge | PR nhiều commit "wip" | cần từng commit để `bisect` |
| `git revert` | hoàn tác trên `main`, `release/*` | commit chưa push |
| `git push --force-with-lease` | đẩy lại nhánh riêng sau rebase | nhánh chung |

### 2.1 Git Flow hay trunk-based?

- **Git Flow**: nhiều phiên bản song song (app mobile, thư viện, on-premise), có nhánh `release/*` để vá bản cũ.
- **Trunk-based**: deploy nhiều lần mỗi ngày, test đủ tin, có feature flag, nhánh sống dưới một hai ngày.
- **GitHub Flow** nằm giữa: nhánh feature ngắn, PR, CI, merge vào `main`.

Chọn theo cách release, không theo "thống nhất cho cả công ty".

## 3. Trong thực tế

Nhánh ngắn, cập nhật từ `main` mỗi ngày, dọn lịch sử trước PR, force push có kiểm.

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

`--force-with-lease` từ chối nếu remote đã khác lần cuối bạn fetch; IDE tự fetch nền làm nó mất tác dụng, nên thêm `--force-if-includes`. GitLab và Bitbucket có merge request và branch protection giống GitHub.

::::deep[Conflict, reset và reflog: chi tiết đáng nhớ]
- Bật `git config merge.conflictStyle zdiff3`: conflict hiện thêm đoạn **merge base**, thấy mỗi bên đã đổi gì so với gốc. `git rerere` nhớ cách resolve để không sửa lại cùng conflict khi rebase nhiều lần.
- Khi rebase, `ours` là nhánh đích (`main`), `theirs` là commit của bạn: ngược với khi merge.
- `reset --soft HEAD~1` bỏ commit, thay đổi còn trong staging; `--mixed` (mặc định) về working directory; `--hard` xoá luôn thay đổi.
- Reflog chỉ nằm trên máy bạn, mặc định giữ mục còn truy cập được 90 ngày, mục không còn truy cập được 30 ngày. Nó không cứu thay đổi chưa commit hay stage.
- `git bisect run ./test.sh` tìm commit gây bug bằng chia đôi; cần mỗi commit build được.
::::

## 4. Làm việc với AI

AI resolve conflict nhanh và tự tin, nhưng chỉ thấy dòng, không thấy ý định của hai nhánh. Lệnh viết lại lịch sử không bao giờ để agent tự chạy trên nhánh chung.

**Giao cho AI:** giải thích mỗi bên đổi gì so với merge base, kế hoạch `rebase -i`, script `git bisect run`.

**Tự kiểm khi AI resolve conflict hoặc dọn lịch sử:**

- [ ] `git diff --check` không còn marker; ý của **cả hai** nhánh còn đó.
- [ ] Build và toàn bộ test chạy lại, không chỉ test của file conflict.
- [ ] Agent không chạy `reset --hard`, `push --force`, `rebase` trên nhánh chung.
- [ ] `main` và `release/*` có branch protection: cấm force push, bắt buộc PR và CI xanh.

## 5. Bài tập

### Bài 1: Duyệt conflict do AI resolve

`main` thêm thuế, `feature/coupon` thêm discount. Agent báo: "Đã resolve, giữ cả hai thay đổi, build xanh." Tìm lỗi, nêu test chứng minh, sửa.

```java
<<<<<<< HEAD
    return b.nightlyPrice().multiply(BigDecimal.valueOf(b.nights())).multiply(VAT_RATE);
=======
    return b.nightlyPrice().multiply(BigDecimal.valueOf(b.nights())).subtract(b.discount());
>>>>>>> feature/coupon
// Bản agent chọn:
    return b.nightlyPrice().multiply(BigDecimal.valueOf(b.nights())).subtract(b.discount());
```

::::deep[Lời giải Bài 1]
Bản resolve **bỏ mất thuế**: agent lấy nguyên phía `feature/coupon` nhưng báo "giữ cả hai". Build xanh vì code biên dịch được; test thuế mới có thể chưa chạy.

Test: 2 đêm × 1.000.000, discount 100.000, `VAT_RATE = 1.08`: kỳ vọng có thuế, bản agent trả 1.900.000.

Sửa: kết hợp cả hai, nhưng **thứ tự thuế và discount là quyết định nghiệp vụ**, nên hỏi người sở hữu quy tắc giá trước, ví dụ `(nightly × nights − discount) × VAT_RATE`. Ghi lý do vào commit.
::::

### Bài 2: Đọc sự cố commit biến mất

Đồng nghiệp báo 2 commit của họ trên `release/2.4` biến mất. Log CI: agent chạy `git push --force origin release/2.4` lúc 14:05. Trên máy agent:

```text
$ git reflog show release/2.4
a11f0c2 release/2.4@{0}: reset: moving to HEAD~3
7be92d4 release/2.4@{1}: commit: fix(payment): retry IPN on 502
5c01e9a release/2.4@{2}: pull: Fast-forward
```

Chẩn đoán, việc làm trong 15 phút, sửa gốc.

::::deep[Lời giải Bài 2]
- **Chẩn đoán:** agent `reset --hard HEAD~3` rồi `push --force` (không `--force-with-lease`), ghi đè remote và xoá các commit sau `a11f0c2`.
- **15 phút:** báo team ngừng push lên `release/2.4`; `git branch rescue 7be92d4`, kiểm `git log a11f0c2..rescue` đủ commit, rồi người giữ quyền đẩy lại. Commit không có trong reflog máy này thì lấy từ máy đồng nghiệp hoặc từ PR.
- **Sửa gốc:** branch protection cấm force push lên `main` và `release/*`; agent không có quyền push nhánh chung; nhánh chung chỉ hoàn tác bằng `revert`.
::::

## Tóm tắt

- Nhánh ngắn, cập nhật từ `main` mỗi ngày.
- Rebase chỉ trên nhánh riêng; đẩy lại bằng `--force-with-lease`.
- Resolve conflict xong thì build và chạy toàn bộ test.
- Nhánh chung dùng `revert`; reflog cứu commit đã mất.
- Chọn Git Flow hay trunk-based theo cách release.

Đọc thêm: [Phần 1: Commit và object model](/posts/git).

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
