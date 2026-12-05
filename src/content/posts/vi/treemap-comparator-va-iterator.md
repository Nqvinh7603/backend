---
title: "Java Collections: TreeSet, TreeMap, Comparator và Iterator"
description: "Vì sao bảng xếp hạng dùng TreeSet mất người chơi và vòng lặp xoá phần tử ném ConcurrentModificationException; cách nghĩ về dữ liệu có thứ tự, Comparator nhất quán với equals, NavigableMap cho truy vấn gần nhất, theo khoảng; cách duyệt code collection do AI viết."
date: 2026-11-17
area: dsa
level: mid
access: pro
kind: concept
series: backend-fundamentals
tags: [treemap, navigablemap, comparator, comparable, fail-fast-iterator, listiterator]
---

> Cụm bài **Cấu trúc dữ liệu**: [1. Array, Linked List, Stack, Queue](/posts/cau-truc-du-lieu) · [2. List, Set, Map](/posts/java-collections-list-set-map) · **3. TreeMap, Comparator, Iterator** · [4. Bên trong ArrayList, HashMap](/posts/java-collections-ben-trong-jdk)

:::summary
```mermaid
flowchart LR
  C["compare(a, b) == 0"] --> D["cây coi là một phần tử"]
  D --> L["mất dữ liệu, không báo lỗi"]
  T["thêm khoá phân biệt: id"] --> OK["đủ phần tử"]
```

- Cấu trúc có thứ tự (`TreeSet`, `TreeMap`) coi hai phần tử là trùng khi **`compare` trả 0**, không hỏi `equals`.
- Comparator thiếu **khoá phân biệt** cuối (id) là mất phần tử âm thầm: 1.000 người chơi, bảng chỉ còn 880.
- Chọn `TreeMap` khi cần hỏi "gần nhất" hoặc "theo khoảng" (`floorEntry`, `subMap`); còn lại dùng `HashMap`.
- Sửa collection khi đang duyệt thì qua iterator hoặc `removeIf`; fail-fast ném CME chỉ là **best effort**.
- Nhiều thread cùng duyệt và ghi: `ConcurrentHashMap` (weakly consistent) hoặc `CopyOnWriteArrayList` (snapshot).

**Đọc tiếp nếu:** code của bạn có `TreeSet` hay vòng lặp vừa duyệt vừa xoá.
:::

::::sheet
### TreeMap là cây đỏ-đen
`TreeMap` giữ key luôn sắp xếp nhờ **cây đỏ-đen** (cây tìm kiếm tự cân bằng): mọi thao tác O(log n). `TreeSet` là `TreeMap` chỉ dùng key.

```java
var slots = new TreeMap<Integer, String>();
slots.put(9, "A"); slots.put(14, "B");
slots.floorEntry(12);   // 9=A, gần nhất <= 12
slots.ceilingKey(12);   // 14
slots.subMap(8, 15);    // {9=A, 14=B}
```

### Chọn HashMap, LinkedHashMap hay TreeMap
Mặc định là `HashMap`. Chọn `TreeMap` khi cần thứ tự theo key hoặc truy vấn **gần nhất, theo khoảng**.

| Loại | Thứ tự duyệt | `get`/`put` |
| --- | --- | --- |
| `HashMap` | Không đảm bảo | O(1) trung bình |
| `LinkedHashMap` | Thứ tự chèn | O(1) trung bình |
| `TreeMap` | Key tăng dần | O(log n) |

### Trùng theo compareTo
`TreeSet`/`TreeMap` không bao giờ gọi `equals`. Hai phần tử có **`compare == 0`** bị coi là một: `add` trả `false`, không báo gì.

```java
// compareTo theo tuổi, rồi tên; quên id
ranking.add(new Member(1, "An", 20));
ranking.add(new Member(2, "An", 20));
ranking.size();   // 1: mất một thành viên
```

### Comparable hay Comparator
**`Comparable`** là thứ tự tự nhiên trong class, mỗi class một cái. **`Comparator`** là thứ tự bên ngoài, bao nhiêu cũng được.

- Số, ngày, phiên bản: `Comparable`
- Giá, tên, điểm theo màn hình: `Comparator`
- Thêm khoá phân biệt cuối: `.thenComparingInt(Member::id)`
- Null: `Comparator.nullsLast(...)`

### Sửa trong lúc duyệt
Iterator **fail-fast** so `modCount` mỗi lần `next()`, lệch thì ném `ConcurrentModificationException`. Muốn sửa thì sửa qua iterator hoặc `removeIf`.

```mermaid
flowchart TD
  A{"Sửa khi đang duyệt"} -->|"Một luồng"| B["iterator.remove, removeIf"]
  A -->|"Nhiều luồng"| C["ConcurrentHashMap: weakly consistent"]
  A -->|"Đọc nhiều, ghi hiếm"| D["CopyOnWriteArrayList: snapshot"]
  A -->|"Đường khác"| E["CME, best effort"]
```

### Ghi nhớ
- `TreeMap` để hỏi "gần nhất" và "theo khoảng".
- Thứ tự tự nhiên nên nhất quán với `equals`.
- `ListIterator` duyệt hai chiều, `add`/`set` tại chỗ.
- "Fail-safe" không có trong Javadoc.
### Điểm phỏng vấn
- `TreeSet` thêm hai object mà `size()` là 1? → `compareTo` trả 0, coi là trùng.
- Fail-fast khác fail-safe? → Ném CME so với weakly consistent hoặc snapshot.
- Sửa field phần tử đang trong `TreeSet`? → Cây sai vị trí, tìm không thấy.
### Lỗi thường gặp
- Comparator thiếu khoá phân biệt, mất phần tử âm thầm.
- Tin CME luôn ném: xoá phần tử áp chót trong for-each thì không.
- Dùng `CopyOnWriteArrayList` khi ghi thường xuyên: mỗi lần ghi copy O(n).
::::

## 1. Vấn đề

Bảng xếp hạng 1.000 người chơi lưu trong `TreeSet` sắp theo điểm giảm dần. Trang top chỉ hiện **880 người**: 120 người trùng điểm đã biến mất. Không exception, test 5 người khác điểm vẫn xanh.

## 2. Ý chính

Cây tìm kiếm chỉ biết đi trái, đi phải hoặc dừng. `compare` trả 0 nghĩa là "đã có rồi": `add` trả `false`, `put` ghi đè value. `HashMap` là tủ đồ đánh số, mở đúng ô rất nhanh; `TreeMap` là kệ sách xếp theo vần, chậm hơn chút nhưng hỏi được "cuốn gần nhất trước chữ M".

| Lỗi | Triệu chứng | Gốc rễ |
| --- | --- | --- |
| Comparator thiếu khoá phân biệt | `size()` nhỏ hơn số đã thêm | `compare == 0` cho hai phần tử khác nhau |
| Sửa field đang làm key | `contains` trả `false` với phần tử vừa thêm | phần tử nằm sai vị trí trong cây |
| Sửa collection khi đang duyệt | CME, có lúc không ném mà bỏ sót phần tử | đổi cấu trúc ngoài iterator |

### 2.1 Chọn cấu trúc nào?

| Cấu trúc | Dùng khi | Không dùng khi |
| --- | --- | --- |
| `HashMap`, `HashSet` | tra theo key (mặc định), O(1) | cần thứ tự hoặc hỏi khoảng |
| `LinkedHashMap` | giữ thứ tự chèn, LRU cache | cần sắp theo key |
| `TreeMap`, `TreeSet` | gần nhất, theo khoảng, luôn duyệt tăng dần, O(log n) | chỉ sắp một lần lúc in |
| `ConcurrentSkipListMap` | nhiều thread và cần thứ tự | một thread |
| `CopyOnWriteArrayList` | đọc rất nhiều, ghi rất hiếm (listener) | ghi thường xuyên: mỗi lần ghi copy O(n) |

### 2.2 Ba quy tắc

- Comparator luôn kết thúc bằng một khoá duy nhất (id), để `compare == 0` chỉ khi `equals`.
- Phần tử nằm trong cây hay làm key thì không sửa field so sánh; dùng record immutable.
- Xoá khi duyệt: `removeIf` hoặc `iterator.remove()`, không `list.remove` trong for-each. Xoá phần tử **áp chót** trong for-each không ném CME mà bỏ sót phần tử cuối: đừng dựa vào việc không thấy exception.

## 3. Trong Java

```java
// Khoá phân biệt cuối: không ai cùng điểm bị nuốt
Comparator<Player> ranking = Comparator.comparingInt(Player::score).reversed()
        .thenComparingLong(Player::id);
NavigableSet<Player> board = new TreeSet<>(ranking);   // 1.000 vào, 1.000 ra

// Hạng thành viên: key là mốc bắt đầu mỗi hạng
NavigableMap<BigDecimal, String> tiers = new TreeMap<>(Map.of(
        BigDecimal.ZERO, "STANDARD",
        new BigDecimal("5000000"), "SILVER",
        new BigDecimal("20000000"), "GOLD"));
tiers.floorEntry(new BigDecimal("7500000")).getValue();   // "SILVER"

// Xoá khi duyệt
sessions.removeIf(s -> s.expiresAt().isBefore(now));
```

Từ Java 21, `TreeMap` là `SequencedMap`: `firstEntry()`, `lastEntry()`, `reversed()` dùng chung tên với `LinkedHashMap`. Ngôn ngữ khác: C# có `SortedSet<T>` với `IComparer` và cùng bẫy; Go, Node.js không có cây sắp xếp trong thư viện chuẩn.

::::deep[Comparable, Comparator và key `null`]
`Comparable` là thứ tự tự nhiên nằm trong class (một cái: `String` theo chữ cái, `LocalDate` theo thời gian). `Comparator` là thứ tự bên ngoài, bao nhiêu cái cũng được, kể cả cho class của thư viện.

Key `null`: `HashMap` cho một key `null`; `TreeMap` với natural ordering ném `NullPointerException` (phải gọi `compareTo`), trừ khi dùng `Comparator.nullsFirst(...)`; `ConcurrentHashMap` cấm `null` cả key lẫn value.

Fail-fast dựa trên `modCount`: iterator nhớ giá trị lúc tạo, so lại mỗi `next()`. Javadoc nói rõ chỉ dùng nó để phát hiện bug, không để đảm bảo đúng.
::::

## 4. Làm việc với AI

**Giao cho AI:** chuỗi `Comparator` theo đặc tả, dữ liệu test có phần tử trùng điểm, trùng tên, có `null`; đổi for-each có `remove` thành `removeIf`.

**Tự kiểm trong code AI viết:**

- [ ] Comparator cho `TreeSet`/`TreeMap` kết thúc bằng khoá duy nhất.
- [ ] Không có comparator viết bằng phép trừ (`a.score - b.score`).
- [ ] Test có phần tử hoà ở mọi khoá trừ id, và assert `size()` bằng số đã thêm.
- [ ] Không có `list.remove` trong for-each.
- [ ] Collection dùng chung trong bean singleton là cấu trúc đồng thời.

## 5. Bài tập

### Bài 1: Bảng xếp hạng AI viết

AI mô tả "đã test, sắp đúng theo điểm giảm dần" với 5 người điểm 100, 90, 80, 70, 60.

```java
NavigableSet<Player> board =
        new TreeSet<>(Comparator.comparingInt(Player::score).reversed());
void submit(Player p) { board.add(p); }
```

Tìm lỗi, nêu test chứng minh, sửa.

::::deep[Lời giải Bài 1]
Comparator chỉ so điểm: hai người cùng điểm có `compare == 0`, `TreeSet` giữ người đến trước; `add` trả `false` nhưng `submit` không nhìn.

Test: 1.000 người, điểm `new Random(42).nextInt(5000)`, assert `board.size() == 1000`. Chạy trên JDK 21: `bad=880 good=1000`.

Sửa: `.thenComparingLong(Player::id)`. Lỗi thêm: người chơi đổi điểm thì phải `remove` bản cũ rồi `add` bản mới. Nhiều instance thì dùng Redis sorted set (`ZADD`, `ZREVRANGE`).
::::

### Bài 2: CME lúc 2 giờ sáng

Job dọn dẹp thỉnh thoảng hỏng với `ConcurrentModificationException at ArrayList$Itr.checkForComodification`; chạy lại tay thì qua. Job duyệt `activeSessions`, một `ArrayList` trong bean singleton, trong khi request đăng nhập vẫn `add` vào. Chẩn đoán và sửa.

::::deep[Lời giải Bài 2]
Một thread duyệt, thread khác sửa cấu trúc; fail-fast chỉ bắt **một số** lần. Lần không ném còn tệ hơn: `ArrayList` không thread-safe, có thể mất hoặc bỏ sót phần tử.

Sửa: session theo id dùng `ConcurrentHashMap` và `removeIf` trên `values()` (iterator weakly consistent, không ném CME). Nhiều instance thì session phải ở Redis hoặc database, kèm TTL.
::::

## Tóm tắt

- `TreeSet`/`TreeMap` định nghĩa trùng bằng `compare`, không bằng `equals`.
- Comparator luôn kết thúc bằng khoá duy nhất.
- `TreeMap` khi cần gần nhất hoặc theo khoảng; còn lại `HashMap`.
- Xoá khi duyệt bằng `removeIf` hoặc `iterator.remove()`.
- Fail-fast là best effort; nhiều thread thì dùng cấu trúc đồng thời.

Đọc thêm: [List, Set, Map](/posts/java-collections-list-set-map).

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu trong phỏng vấn |
| --- | --- | --- | --- |
| natural ordering | /ˈnætʃrəl ˈɔːrdərɪŋ/ | thứ tự tự nhiên (Comparable) | "TreeSet uses the natural ordering unless I pass a Comparator." |
| consistent with equals | | nhất quán với equals | "The comparator should be consistent with equals, or a TreeSet silently drops elements." |
| weakly consistent | /ˈwiːkli/ | nhất quán yếu (iterator) | "ConcurrentHashMap iterators are weakly consistent; they never throw CME." |
| range query | /reɪndʒ ˈkwɪri/ | truy vấn theo khoảng | "TreeMap handles range queries with subMap and floorEntry." |
| tie-breaker | /ˈtaɪ ˌbreɪkər/ | khoá phân biệt khi hoà | "I add the id as a final tie-breaker so the comparator never returns zero for different members." |
| red-black tree | /rɛd blæk triː/ | cây đỏ-đen | "TreeMap is a red-black tree, so lookups are O(log n)." |
| comparator | /kəmˈpærətər/ | bộ so sánh | "I pass a comparator when the ordering depends on the screen." |
| snapshot iterator | /ˈsnæpʃɑːt/ | iterator duyệt trên bản chụp | "CopyOnWriteArrayList gives a snapshot iterator, so it never sees later writes." |
