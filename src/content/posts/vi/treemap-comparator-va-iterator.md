---
title: "Java Collections: TreeSet, TreeMap, Comparator và Iterator"
description: "Bảng xếp hạng nhận 1.000 người chơi mà chỉ hiện 880, không có lỗi nào trong log. Lần ra vì sao TreeSet nuốt mất 120 người, lúc nào TreeMap đáng dùng hơn HashMap, và cách xoá phần tử trong lúc đang duyệt."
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
`TreeSet` và `TreeMap` coi hai phần tử là một khi comparator trả về 0, chúng không hỏi `equals`. Vì vậy comparator dùng cho cây luôn phải kết thúc bằng một khoá không trùng, thường là id. Chọn `TreeMap` khi cần hỏi mốc gần nhất hoặc một khoảng, còn tra đúng khoá thì `HashMap`.
:::

::::sheet
### TreeMap dùng cây đỏ-đen để giữ key có thứ tự
`TreeMap` lưu key trong **cây đỏ-đen** tự cân bằng, nên tìm, thêm và xoá đều là O(log n). `TreeSet` là `TreeMap` chỉ dùng key.

```java
var slots = new TreeMap<Integer, String>();
slots.put(9, "A"); slots.put(14, "B");
slots.floorEntry(12);   // 9=A, gần nhất <= 12
slots.ceilingKey(12);   // 14
slots.subMap(8, 15);    // {9=A, 14=B}
```

### Chọn HashMap, LinkedHashMap hay TreeMap
Mặc định dùng `HashMap`. Chọn `TreeMap` khi cần thứ tự key, key gần nhất hoặc một khoảng key.

| Loại | Thứ tự duyệt | `get`/`put` |
| --- | --- | --- |
| `HashMap` | Không đảm bảo | O(1) trung bình |
| `LinkedHashMap` | Thứ tự chèn | O(1) trung bình |
| `TreeMap` | Key tăng dần | O(log n) |

### TreeSet xét trùng bằng compareTo
`TreeSet` không gọi `equals` khi thêm phần tử. Phép so sánh trả về 0 thì nó coi là trùng và `add` trả về `false`.

```java
// compareTo theo tuổi, rồi tên; quên id
ranking.add(new Member(1, "An", 20));
ranking.add(new Member(2, "An", 20));
ranking.size();   // 1: mất một thành viên
```

### Khác nhau giữa Comparable và Comparator
**`Comparable`** là thứ tự tự nhiên viết trong class, mỗi class có một. **`Comparator`** viết bên ngoài, có bao nhiêu cũng được.

- Số, ngày, phiên bản dùng `Comparable`
- Giá, tên, điểm tuỳ màn hình dùng `Comparator`
- `.thenComparingInt(Member::id)` thêm khoá phân biệt cuối
- `Comparator.nullsLast(...)` xếp null xuống cuối

### Xoá phần tử khi đang duyệt collection
Iterator **fail-fast** ném `ConcurrentModificationException` khi `next()` thấy `modCount` đã đổi. Muốn xoá thì gọi `iterator.remove()` hoặc `removeIf`.

```mermaid
flowchart TD
  A{"Sửa khi đang duyệt"} -->|"Một luồng"| B["iterator.remove, removeIf"]
  A -->|"Nhiều luồng"| C["ConcurrentHashMap: weakly consistent"]
  A -->|"Đọc nhiều, ghi hiếm"| D["CopyOnWriteArrayList: snapshot"]
  A -->|"Đường khác"| E["CME, best effort"]
```

### Ghi nhớ
- `TreeMap` tìm được key gần nhất và một khoảng key.
- Thứ tự tự nhiên nên nhất quán với `equals`.
- `ListIterator` duyệt được hai chiều, `add` và `set` ngay khi duyệt.
- Javadoc không dùng từ "fail-safe".
### Điểm phỏng vấn
- `TreeSet` thêm hai object mà `size()` là 1, vì sao? → `compareTo` trả về 0 nên cây coi là trùng.
- Fail-fast khác fail-safe thế nào? → Fail-fast ném CME, loại kia weakly consistent hoặc duyệt snapshot.
- Sửa field của phần tử trong `TreeSet` thì sao? → Phần tử nằm sai chỗ, có thể tìm không thấy.
### Lỗi thường gặp
- Comparator thiếu khoá phân biệt làm `TreeSet` mất phần tử.
- Tin CME luôn được ném, trong khi xoá phần tử áp chót thì không.
- Dùng `CopyOnWriteArrayList` khi ghi thường xuyên, mỗi lần ghi chép cả mảng.
::::

Bảng xếp hạng của một trò chơi lưu người chơi trong `TreeSet`, sắp theo điểm giảm dần. Test với 5 người có điểm khác nhau, đúng. Lên thật, 1.000 người đã nộp điểm mà trang chỉ hiện 880. Log sạch, và 120 người kia đang nhắn hỏi điểm của họ đâu.

Bạn chạy lại sẽ ra đúng con số đó: 1.000 người với điểm lấy từ `new Random(42).nextInt(5000)`, cho vào `TreeSet`, `size()` là 880.

## TreeSet coi hai phần tử là trùng khi comparator trả về 0

`TreeSet` là một cây tìm kiếm. Thêm một phần tử thì nó đi từ gốc xuống, tới mỗi nút thì gọi comparator để biết đi sang trái, sang phải hay dừng. Comparator trả về 0 thì cây dừng lại và coi như phần tử này đã có. Trên bảng xếp hạng, so hai người cùng 3.200 điểm sẽ ra 0. Người tới sau không được thêm, `add` trả về `false`, và không ai nhìn giá trị trả về đó.

`equals` không được gọi lần nào. Bạn có viết `equals` theo id cẩn thận tới đâu thì cây cũng không biết.

Cách sửa là cho comparator thêm một khoá không bao giờ trùng ở cuối, gọi là tie-breaker:

```java
// Khoá phân biệt cuối: không ai cùng điểm bị nuốt
Comparator<Player> ranking = Comparator.comparingInt(Player::score).reversed()
        .thenComparingLong(Player::id);
NavigableSet<Player> board = new TreeSet<>(ranking);   // 1.000 vào, 1.000 ra
```

`TreeMap` cũng vậy, chỉ khác là khi trùng khoá nó ghi đè giá trị cũ. Test cho loại code này phải có hai phần tử hoà nhau ở mọi thứ trừ id, rồi kiểm `size()` bằng số đã thêm.

Cây còn một chỗ dễ hỏng nữa. Phần tử đã nằm trong cây mà bạn đổi điểm của nó thì cây không tự xếp lại, và lần sau tìm sẽ đi nhầm hướng. Cho vào cây những record không đổi được là yên tâm nhất.

## Tìm mốc gần nhất với TreeMap và floorEntry

`HashMap` nhanh hơn và là lựa chọn mặc định. Cái nó không làm được là trả lời câu "mốc gần nhất". Hạng thành viên là ví dụ quen: từ 0 đồng là STANDARD, từ 5 triệu là SILVER, từ 20 triệu là GOLD. Khách đã mua 7,5 triệu, không có khoá nào đúng bằng 7,5 triệu cả.

```java
// Hạng thành viên: key là mốc bắt đầu mỗi hạng
NavigableMap<BigDecimal, String> tiers = new TreeMap<>(Map.of(
        BigDecimal.ZERO, "STANDARD",
        new BigDecimal("5000000"), "SILVER",
        new BigDecimal("20000000"), "GOLD"));
tiers.floorEntry(new BigDecimal("7500000")).getValue();   // "SILVER"
```

`floorEntry` tìm mốc lớn nhất không vượt quá giá trị đưa vào. `TreeMap` còn có `ceilingEntry` cho chiều ngược lại và `subMap` cho một khoảng, ví dụ mọi lịch hẹn từ 8 giờ tới 15 giờ. Thêm hạng mới là thêm một dòng dữ liệu, không phải sửa một chuỗi `if`.

Nếu chỉ cần in ra theo thứ tự một lần thì để `HashMap` rồi sắp lúc in. `TreeMap` phải giữ thứ tự sau mỗi lần thêm và xoá, nên mỗi thao tác tốn O(log n).

## ConcurrentModificationException khi vừa duyệt vừa xoá

Lỗi này gặp ở hầu hết collection thường dùng như `ArrayList`, `HashMap`, `TreeMap`. Bạn duyệt danh sách session bằng `for`, thấy cái hết hạn thì gọi `list.remove(s)`, và nhận `ConcurrentModificationException`. Tên lỗi có chữ "concurrent" nhưng chỉ cần một thread là đủ. Iterator nhớ số lần danh sách bị sửa, mỗi lần `next()` lại so, thấy lệch thì ném.

Đáng ngại hơn là khi nó không ném. Danh sách có a, b, c, d, bạn xoá c trong vòng `for`: vòng lặp dừng luôn sau c, d không được xét tới, không có lỗi gì. Vì vậy đừng lấy việc không thấy exception làm bằng chứng là code đúng. Giao việc xoá cho collection:

```java
// Xoá khi duyệt
sessions.removeIf(s -> s.expiresAt().isBefore(now));
```

Khi một thread duyệt mà thread khác thêm vào thì `removeIf` không đủ, phải đổi sang loại chịu được nhiều thread. Thường là `ConcurrentHashMap`. `CopyOnWriteArrayList` chỉ hợp với danh sách rất hiếm khi ghi, vì mỗi lần ghi nó chép lại toàn bộ.

## Bài tập

### Bài 1: TreeSet chứa ba dòng của cùng một người chơi

Comparator đã có id ở cuối như trên. AI viết thêm hàm nộp điểm:

```java
void submit(Player p) { board.add(p); }

submit(new Player(7, 100));
submit(new Player(7, 250));
submit(new Player(7, 180));
```

Bảng hiện người chơi số 7 mấy lần? Sửa sao cho mỗi người chỉ có một dòng, là điểm cao nhất của họ.

::::deep[Lời giải Bài 1]
Ba lần, với 250, 180 và 100 điểm. Comparator so điểm trước, nên ba record này khác nhau đối với cây.

Cây không tìm được người chơi theo id, nên cần thêm một `Map<Long, Player> best` giữ điểm cao nhất của từng người. Khi nộp điểm: lấy bản cũ ra từ map, nếu điểm mới không cao hơn thì thôi, ngược lại `board.remove(old)`, `board.add(p)`, `best.put(p.id(), p)`. Phải xoá đúng bản cũ, vì cây tìm theo cả điểm lẫn id.

Nhiều request cùng nộp thì hai cấu trúc này phải được sửa dưới cùng một khoá. Chạy nhiều instance thì chuyển sang sorted set của Redis, `ZADD` với `GT` làm sẵn việc giữ điểm cao nhất.
::::

### Bài 2: ConcurrentModificationException trong job dọn session

Job dọn dẹp thỉnh thoảng hỏng với `ConcurrentModificationException at ArrayList$Itr.checkForComodification`, chạy lại tay thì qua. Nó duyệt `activeSessions`, một `ArrayList` nằm trong bean singleton, trong khi các request đăng nhập vẫn `add` vào đó. Chuyện gì đang xảy ra, và sửa thế nào?

::::deep[Lời giải Bài 2]
Job đang duyệt thì thread khác thêm phần tử. Iterator chỉ phát hiện được một số lần, những lần khác job chạy xong mà không báo gì. Những lần không báo đó đáng lo hơn, vì `ArrayList` không chịu được nhiều thread cùng sửa và có thể đã mất session.

Chuyển sang `ConcurrentHashMap` với khoá là id của session, dọn bằng `sessions.values().removeIf(...)`. Duyệt loại map này không ném lỗi, đổi lại một session vừa thêm có thể chưa được thấy ở lượt này, với việc dọn dẹp thì chẳng sao.

Khi app chạy nhiều instance, mỗi máy chỉ biết session của mình. Lúc đó để session trong Redis và đặt TTL, khỏi cần job.
::::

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
