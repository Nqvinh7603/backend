---
title: "Bên trong Java Collections: ArrayList, LinkedList, ArrayDeque và HashMap"
description: "100.000 tài khoản vào HashMap mất 38 ms, đổi đúng một dòng trong hashCode thì mất gần 5 phút. Mở HashMap, ArrayList, LinkedList và ArrayDeque ra xem bên trong có gì, để đoán được lúc nào chúng chậm và lúc nào chúng giữ rác."
date: 2026-11-17
area: dsa
level: senior
access: pro_only
kind: concept
series: backend-fundamentals
tags: [arraylist, hashmap, arraydeque, amortized-analysis, load-factor, sequenced-collections]
---

> Cụm bài **Cấu trúc dữ liệu**: [1. Array, Linked List, Stack, Queue](/posts/cau-truc-du-lieu) · [2. List, Set, Map](/posts/java-collections-list-set-map) · [3. TreeMap, Comparator, Iterator](/posts/treemap-comparator-va-iterator) · **4. Bên trong ArrayList, HashMap**

:::summary
Biết bên trong một collection là mảng hay là các mẩu nối nhau thì tự đoán được nó nhanh chậm ở đâu. `HashMap` sống nhờ `hashCode` tốt và key không đổi. Danh sách thì `ArrayList`, ngăn xếp và hàng đợi thì `ArrayDeque`, còn hàng đợi giữa các thread phải có giới hạn.
:::

::::sheet
### ArrayList tăng 1,5 lần khi mảng đầy
`ArrayList` là một mảng, đầy thì chép sang mảng mới lớn hơn khoảng 1,5 lần. Lần chép đó tốn O(n), còn trung bình mỗi lần `add` là **O(1) amortized**.

```java
var list = new ArrayList<String>(); // chưa cấp phát
list.add("a");          // tạo mảng 10 ô
// đầy: newCap = old + (old >> 1), Arrays.copyOf
// 10 → 15 → 22 → 33 ...
var big = new ArrayList<String>(10_000); // biết trước
```

### LinkedList thường chậm hơn ArrayList
Chèn vào giữa `LinkedList` vẫn phải đi tìm vị trí mất O(n). Các node nằm rải rác trong bộ nhớ nên CPU đọc chậm.

| | ArrayList | LinkedList |
| --- | --- | --- |
| `get(i)` | O(1) | O(n) |
| Bộ nhớ mỗi phần tử | 4 byte tham chiếu | ~24 byte node |
| Chèn giữa | O(n) dịch phần tử | O(n) tìm, O(1) nối |

### Dùng ArrayDeque thay cho Stack
`Stack` kế thừa `Vector` nên hầu hết method đều `synchronized`. `ArrayDeque` là mảng vòng, thêm và xoá ở hai đầu đều nhanh.

- Stack dùng `push`, `pop`; queue dùng `offer`, `poll`
- `ArrayDeque` không nhận `null` và không thread-safe
- Nhiều thread thì dùng `ArrayBlockingQueue`, `LinkedBlockingQueue`
- Queue giữa các thread cần giới hạn để có **backpressure**

### HashMap chọn bucket bằng hashCode
Hash của key chọn một **bucket** trong mảng có độ dài là luỹ thừa của 2. Số phần tử vượt 75% số bucket (**load factor** 0.75) thì mảng dài gấp đôi.

```mermaid
flowchart TD
  K["key.hashCode()"] --> M["Trộn: h ^ (h >>> 16)"]
  M --> I["index = hash & (n - 1)"]
  I --> B["Bucket: linked list"]
  B -->|"≥ 8 node, table ≥ 64"| T["Cây đỏ-đen O(log n)"]
```

### Chọn collection theo thao tác hay dùng
Biết cấu trúc bên dưới thì suy ra được chi phí. `LinkedList` chỉ chèn nhanh khi đã đứng sẵn ở vị trí đó.

| Cần | Dùng | Chi phí |
| --- | --- | --- |
| Truy cập theo index | `ArrayList` | O(1) |
| Stack, queue | `ArrayDeque` | O(1) amortized |
| Tìm theo key | `HashMap` | O(1) trung bình |
| Key có thứ tự | `TreeMap` | O(log n) |

### Ghi nhớ
- Mảng tăng theo tỉ lệ nên `add` là O(1) amortized; mỗi lần thêm 10 ô thì tổng là O(n²).
- `HashMap` không thread-safe, hãy dùng `ConcurrentHashMap`.
- `LinkedHashMap` bật `accessOrder` và ghi đè `removeEldestEntry` là LRU cache đơn giản.
- Từ Java 21, `List` có `getFirst()`, `getLast()`, `reversed()`.
### Điểm phỏng vấn
- Vì sao `add` là O(1) amortized? → Mảng tăng 1,5 lần nên n lần thêm chỉ chép O(n).
- `hashCode()` luôn trả một số thì sao? → Mọi key vào chung một bucket, tra cứu chậm hẳn.
- Vì sao queue cần giới hạn? → Để bên gửi chậm lại, tránh `OutOfMemoryError` khi consumer chậm.
### Lỗi thường gặp
- Dùng object sửa được làm key: đổi field có trong `hashCode` thì `get` không tìm ra nữa.
- Gọi `add` trên `List.of(...)` hoặc `Arrays.asList(...)` sẽ gặp `UnsupportedOperationException`.
- Dựa vào `ConcurrentModificationException` để bảo đảm an toàn đa luồng.
::::

::::lab
**Nhiệm vụ:** Dựng index 100.000 tài khoản trong bộ nhớ cho MiniWallet (Phase 0, `wallet-core`, package `miniwallet.core.index`), đo tra cứu với key tốt và key `hashCode` hằng, rồi gặp `ConcurrentModificationException`.

**Tự viết:** các key, `AccountIndex`, `IndexBench` · **Được nhờ agent:** đo thời gian, sinh dữ liệu.

1. Tạo `record AccountId(String value)` và `AccountIndex<K>` bọc `HashMap<K, Account>`, có `add`, `find(String id)`, `removeEmpty()`.
2. Tạo hai key xấu có `hashCode()` luôn trả 42: `BadComparableId` implements `Comparable`, `BadId` thì không.
3. Viết `IndexBench <n> <mode>`: `put` n tài khoản, rồi 10.000 lần `find`; in thời gian từng phần.
4. Chạy `good` và `badComparable` với n = 100.000; giải thích vì sao bucket thành cây đỏ-đen vẫn nhanh.
5. Viết `removeEmpty` bằng `values().removeIf(...)` và một bản `for`-each gọi `map.remove`; test bản sau bằng `assertThrows`.

### Kết quả phải thấy
```text
good          n=100,000  put all 38 ms  10,000 gets 13 ms
badComparable n=100,000  put all 173 ms  10,000 gets 42 ms
removeEmpty: 10000 removed, size 90000
removeEmptyBroken:
Exception in thread "main" java.util.ConcurrentModificationException
	at java.base/java.util.HashMap$HashIterator.nextNode(HashMap.java:1605)
[INFO] Tests run: 3, Failures: 0, Errors: 0, Skipped: 0
```

### Thử phá
Chạy mode `bad`: key không `Comparable` nên cây không biết rẽ nhánh nào, mỗi `get` duyệt gần hết bucket. Máy tham chiếu đo `put all 282,434 ms  10,000 gets 8,901 ms` (gần 5 phút); `n=20000` thì `put all 2,954 ms`.

### Agent hỏi lại bạn
- Vì sao chỉ treeify khi bucket từ 8 node và bảng từ 64 ô?
- `removeIf` tránh CME thế nào? Với `ConcurrentHashMap`, vòng `for` đó chạy ra sao?
- Key sai cả `hashCode` lẫn `equals` thì index hỏng khác hôm nay thế nào?
::::

Đưa 100.000 tài khoản vào `HashMap` với key bình thường, đo được 38 mili giây. Giữ nguyên mọi thứ, chỉ sửa `hashCode()` của key thành `return 42`, thì mất 282 giây, gần 5 phút. Chương trình vẫn đúng, `equals` vẫn đúng, không có cảnh báo nào.

Muốn hiểu vì sao thì phải nhìn vào cái mảng nằm bên trong.

## HashMap chọn bucket bằng hashCode của key

`HashMap` giữ một mảng các ngăn (bucket), số ngăn luôn là luỹ thừa của 2. Khi bạn `put` hay `get`, nó gọi `hashCode()` của key, trộn các bit cao xuống thấp, rồi lấy vài bit cuối làm số ngăn. Nhờ vậy nó tính ra ngay ngăn cần mở mà không phải dò. Trong ngăn có thể có vài key khác nhau, lúc đó nó mới dùng `equals` để nhận ra đúng cái cần.

```mermaid
flowchart LR
  K["key.hashCode()"] --> M["h ^ (h >>> 16)"]
  M --> I["index = hash & (n - 1)"]
  I --> T["table[index]"]
  T --> B1["Node"] --> B2["Node"]
  T -. "bucket >= 8 và table >= 64" .-> RB["Cây đỏ-đen"]
```

Cứ quá 75% số ngăn thì nó gấp đôi mảng, nên bình thường mỗi ngăn chỉ có một hai phần tử, và tra một lần gần như không tốn gì. Với `return 42`, cả 100.000 key đều rơi vào một ngăn.

Java có cách giảm bớt thiệt hại. Ngăn đã có 8 phần tử mà còn thêm, và mảng có từ 64 ngăn, thì ngăn đó đổi từ danh sách sang cây đỏ-đen. Nhưng cây cần biết đi trái hay đi phải, và khi mọi hash bằng nhau thì nó phải dựa vào `compareTo`. Cũng đo với 100.000 tài khoản, key xấu có `Comparable` chỉ mất 173 mili giây. Key xấu mà không có `Comparable` thì cây không giúp được, nên mới mất gần 5 phút như ở đầu bài.

Ít ai viết `return 42`. Lỗi hay gặp trong dự án thật là key có thể thay đổi: `hashCode` tính trên một field, `put` xong field đó đổi, và `get` đi tới một ngăn khác. Bài tập 2 cho thấy hậu quả của lỗi này.

## ArrayList tăng 1,5 lần khi mảng đầy

`ArrayList` là một mảng cộng với một số đếm. Lần `add` đầu tiên nó xin 10 ô, đầy thì xin mảng mới lớn hơn khoảng 1,5 lần rồi chép hết sang. Lần chép đó tốn O(n), nhưng mảng càng lớn thì càng lâu mới phải chép lại, nên chia đều ra mỗi `add` vẫn là O(1). Người ta gọi như vậy là amortized.

`add` giữ được O(1) là nhờ mảng tăng theo tỉ lệ. Nếu mỗi lần chỉ thêm 10 ô thì tổng công chép thành O(n²). Khi biết trước số phần tử, viết `new ArrayList<>(10_000)` thì không phải chép lần nào.

## LinkedList thường chậm hơn ArrayList và ArrayDeque

Sách hay viết `LinkedList` chèn vào giữa là O(1). Điều đó chỉ đúng khi bạn đã đứng sẵn ở vị trí cần chèn. Thường thì bạn phải đi từ đầu tới vị trí cần chèn, mỗi bước là nhảy sang một node nằm đâu đó trong bộ nhớ, và CPU phải chờ. `ArrayList` phải dịch các phần tử phía sau, nhưng đó là một lần chép khối nhớ liền nhau, việc mà CPU làm rất nhanh. Mỗi node của `LinkedList` còn tốn khoảng 24 byte, so với 4 byte cho một ô của `ArrayList`.

Mình chưa gặp mấy chỗ `LinkedList` là lựa chọn đúng. Ngay cả khi thêm bớt ở hai đầu, `ArrayDeque` cũng hơn: nó là một mảng chạy vòng, không tạo node nào. Dùng nó cho cả ngăn xếp lẫn hàng đợi, thay cho class `Stack` cũ mà hầu hết method đều `synchronized`.

## BlockingQueue có giới hạn để tránh OutOfMemoryError

Khi một thread bỏ việc vào và thread khác lấy ra, bạn cần tính trước trường hợp bên lấy chậm hơn bên bỏ. Hàng đợi không giới hạn thì cứ dài ra tới khi `OutOfMemoryError`, thường vào đúng giờ cao điểm. Vì vậy hãy đặt số phần tử tối đa cho hàng đợi:

```java
Deque<Integer> stack = new ArrayDeque<>();
stack.push(1); stack.push(2);
stack.pop();                                          // 2

BlockingQueue<Job> jobs = new ArrayBlockingQueue<>(1_000);
jobs.offer(job, 100, TimeUnit.MILLISECONDS);          // false khi đầy: báo quá tải thay vì OOM
```

`offer` trả về `false` là lúc bạn còn quyết được: trả 503, bỏ bớt, hay chờ. Cách làm cho bên gửi phải chậm lại theo bên nhận như vậy gọi là backpressure. Nhớ là `Executors.newFixedThreadPool` dùng hàng đợi không giới hạn, muốn có giới hạn phải tự tạo `ThreadPoolExecutor`.

## Bài tập

### Bài 1: Tìm lỗi trong `ArrayList` tự viết

AI viết và ghi "đã test add một phần tử". Tìm lỗi, nêu test chứng minh, rồi sửa.

```java
class MyList {
    private Object[] array = new Object[0];
    private int size, capacity;
    void add(Object e) {
        if (size == capacity) array = Arrays.copyOf(array, array.length + 1);
        array[size++] = e;
    }
}
```

::::deep[Lời giải Bài 1]
`capacity` không được gán ở đâu cả nên luôn là 0. Lần thêm đầu, `size == capacity` đúng, mảng lên 1 ô. Lần hai `size` là 1, điều kiện sai, mảng không lớn thêm và bạn nhận `Index 1 out of bounds for length 1`. Một test thêm 3 phần tử sẽ thất bại ngay.

Bỏ `capacity` đi, so `size == array.length`. Sửa xong vẫn còn một lỗi nữa: mỗi lần chỉ lớn thêm một ô, nên n lần thêm tốn O(n²). Tăng lên `Math.max(10, old + (old >> 1))`, và thêm một test với 100.000 phần tử để thấy khác biệt.
::::

### Bài 2: Tìm nguyên nhân rò rỉ bộ nhớ trong cache dùng `HashMap`

Sau một bản release, heap tăng đều 200 MB mỗi giờ. Histogram cho thấy `HashMap$Node` cứ nhiều lên, nằm trong `SessionCache.map`. Code gọi `map.put(session, user)` khi đăng nhập, `session.touch()` ở mỗi request để cập nhật `lastSeen`, và `map.get(session)` để kiểm tra. `hashCode` của `Session` tính trên cả `lastSeen`. Chuyện gì xảy ra, và sửa thế nào?

::::deep[Lời giải Bài 2]
Sau `touch()`, `hashCode` ra số khác nên `get` mở nhầm ngăn và trả `null`. Người dùng bị coi là chưa đăng nhập, đăng nhập lại, `put` thêm một entry mới. Entry cũ vẫn nằm trong map mà không ai tìm tới được nữa, và GC không dọn vì map còn giữ nó.

Key chỉ nên chứa thứ không đổi, còn `lastSeen` chuyển sang phần value:

```java
record SessionKey(String id) {}                       // record: equals, hashCode theo id, bất biến
Map<SessionKey, User> sessions = new HashMap<>();
sessions.put(new SessionKey("s1"), user);
sessions.get(new SessionKey("s1"));                   // user
```

Sửa key rồi thì map này vẫn chỉ được thêm mà không bao giờ được xoá bớt. Dùng Caffeine với kích thước tối đa và thời hạn, nó cũng chịu được nhiều thread, điều mà `HashMap` không làm được. Test: `put`, gọi `touch()`, `get` vẫn phải ra.
::::

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu trong phỏng vấn |
| --- | --- | --- | --- |
| amortized | /ˈæmərtaɪzd/ | chi phí trung bình (khấu hao) | "Appending to an ArrayList is amortized O(1)." |
| capacity | /kəˈpæsəti/ | sức chứa | "Capacity is the length of the backing array, size is how many elements it holds." |
| resize / grow | /riːˈsaɪz/ | tăng kích thước | "When the array is full, it grows by about fifty percent." |
| collision | /kəˈlɪʒən/ | va chạm (trùng bucket) | "Collisions are chained in a bucket and treeified when they get long." |
| load factor | /loʊd ˈfæktər/ | hệ số tải | "The default load factor of 0.75 trades memory for fewer collisions." |
| bucket | /ˈbʌkɪt/ | ô chứa trong bảng băm | "The key's hash decides which bucket it lands in." |
| thread-safe | /θrɛd seɪf/ | an toàn đa luồng | "HashMap isn't thread-safe; use ConcurrentHashMap instead." |
| backpressure | /ˈbækˌprɛʃər/ | áp lực ngược | "A bounded queue gives us backpressure when consumers fall behind." |
| boxing | /ˈbɑːksɪŋ/ | đóng gói primitive thành object | "A List of Integer has boxing overhead compared with an int array." |
