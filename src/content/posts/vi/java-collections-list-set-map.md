---
title: "Java Collections: List, Set và Map"
description: "Một dòng removeAll trên hai danh sách 100.000 phần tử chạy 14 giây, bọc thêm HashSet thì còn 5 mili giây. Cách chọn List, Set, Map theo việc hay làm nhất, vì sao Set vẫn giữ hai phần tử giống nhau, và mấy lệnh add, remove dễ sai."
date: 2026-11-17
area: dsa
level: junior
access: free
kind: concept
series: backend-fundamentals
tags: [java-collections, arraylist, hashset, hashmap, equals-hashcode]
---

> Cụm bài **Cấu trúc dữ liệu**: [1. Array, Linked List, Stack, Queue](/posts/cau-truc-du-lieu) · **2. List, Set, Map** · [3. TreeMap, Comparator, Iterator](/posts/treemap-comparator-va-iterator) · [4. Bên trong ArrayList, HashMap](/posts/java-collections-ben-trong-jdk)

:::summary
`ArrayList` giữ thứ tự nhưng tìm một phần tử thì phải dò từng cái, `HashSet` trả lời "có hay chưa" gần như tức thì, `HashMap` tra giá trị theo khoá. Class của bạn muốn nằm trong `HashSet` hay làm khoá của `HashMap` thì cần cả `equals` lẫn `hashCode`, viết bằng `record` là có sẵn. Danh sách tạo bằng `List.of` hay `toList()` không sửa được.
:::

::::sheet
### Chọn giữa List, Set, Map và Queue
`Collection` chứa từng phần tử, còn `Map` chứa các cặp key/value. Bạn chọn theo việc cần làm là giữ thứ tự, bỏ trùng hay tra theo key.

| Interface | Đặc điểm | Class hay dùng |
| --- | --- | --- |
| `List` | Có thứ tự, cho trùng | `ArrayList` |
| `Set` | Không trùng | `HashSet`, `TreeSet` |
| `Map` | Key/value, key duy nhất | `HashMap` |
| `Queue`/`Deque` | FIFO, LIFO, ưu tiên | `ArrayDeque`, `PriorityQueue` |

### Xoá phần tử của ArrayList khi đang duyệt
Xoá trong vòng for-each dễ gặp `ConcurrentModificationException` (CME). Hãy dùng **`removeIf`** hoặc `iterator.remove()`.

```java
List<Integer> list = new ArrayList<>();
for (Integer x : list) list.remove(x); // CME
list.removeIf(x -> x < 0);             // đúng
list.remove(1);                // xoá index 1
list.remove(Integer.valueOf(1)); // xoá giá trị 1
```

### HashSet tìm phần tử trùng bằng hashCode và equals
`HashSet` dùng **`hashCode`** để chọn bucket (ngăn trong bảng băm), rồi dùng **`equals`** để so trong bucket đó. Class của bạn phải override cả hai.

```mermaid
flowchart TD
  A["add(e)"] --> B["hashCode chọn bucket"]
  B --> C{"Bucket có phần tử equals e?"}
  C -->|có| D["Không thêm, trả false"]
  C -->|không| E["Thêm vào bucket, trả true"]
```

### Chọn HashSet, LinkedHashSet hay TreeSet
Thường dùng `HashSet`. Cần giữ thứ tự thêm vào thì dùng `LinkedHashSet`, cần sắp xếp hoặc tìm theo khoảng thì dùng `TreeSet`.

| Set | Thứ tự duyệt | Chi phí |
| --- | --- | --- |
| `HashSet` | Không đảm bảo | O(1) trung bình |
| `LinkedHashSet` | Thứ tự thêm | O(1) trung bình |
| `TreeSet` | Tăng dần | O(log n) |

### Đếm và gom nhóm bằng merge, computeIfAbsent
Các method này thay cho ba bước `get`, kiểm `null`, `put`. Hàm truyền vào `merge` hay `compute` trả về `null` thì entry bị xoá.

- `getOrDefault(k, 0)` chỉ đọc, không ghi
- `merge(word, 1, Integer::sum)` đếm số lần
- `computeIfAbsent(k, x -> new ArrayList<>())` tạo khi thiếu
- Nhiều thread cùng sửa thì dùng `ConcurrentHashMap`

### Ghi nhớ
- `Map` không kế thừa `Collection`.
- Override `equals` thì phải override cả `hashCode`.
- Xoá khi đang duyệt thì dùng `removeIf` hoặc `iterator.remove()`.
- Bọc tham số `removeAll` bằng `HashSet` để tránh O(n·m).
### Điểm phỏng vấn
- Vì sao phải override cả `hashCode`? → `HashSet` chọn bucket trước, nên hai object bằng nhau phải cùng hash.
- Khi nào không dùng `HashSet`? → Giữ thứ tự thêm thì dùng `LinkedHashSet`, sắp xếp thì dùng `TreeSet`.
- `ConcurrentHashMap` khác `synchronizedMap`? → Đọc không cần khoá, ghi chỉ khoá một bucket.
### Lỗi thường gặp
- Quên `hashCode` nên `HashSet` chứa hai object bằng nhau.
- `list.remove(1)` trên `List<Integer>` xoá ở index 1, không xoá giá trị 1.
- `Collections.copy` vào list rỗng báo lỗi vì list đích phải đủ size.
::::

Job đồng bộ có hai danh sách mã khách, 100.000 người đang nhận tin và 100.000 mã đã huỷ. Nó cần bỏ những mã đã huỷ ra khỏi danh sách đầu. Java có sẵn lệnh cho việc này, viết được theo hai kiểu:

```java
active.removeAll(cancelled);                  // cả hai là ArrayList: 14 giây
active.removeAll(new HashSet<>(cancelled));   // 5 mili giây
```

Số đo trên JDK 25, trong trường hợp xấu nhất là hai danh sách không có mã nào chung. Kết quả của hai dòng giống hệt nhau.

## ArrayList dò từng phần tử, HashSet tìm theo hashCode

Với mỗi khách trong `active`, `removeAll` hỏi: người này có trong `cancelled` không. `ArrayList` xếp phần tử thành một hàng dài, muốn trả lời thì so từ đầu hàng tới cuối hàng. 100.000 lần hỏi, mỗi lần so 100.000 cái, là 10 tỉ lần so.

`HashSet` thì chia phần tử vào nhiều ngăn, gọi là bucket. Object nào trong Java cũng có method `hashCode` trả về một con số, và con số đó quyết định ngăn. Lúc tìm, nó tính số, mở đúng ngăn, so một hai cái là xong. Đổi lại, nó không nhớ thứ tự và không có khái niệm phần tử thứ 5.

`List` và `Set` là tên chung (interface): danh sách có thứ tự, và tập không trùng. `ArrayList` và `HashSet` là cách làm cụ thể. Khai báo biến bằng tên chung, `List<String> names = new ArrayList<>()`, thì sau này đổi cách làm chỉ sửa một chỗ.

## HashSet giữ phần tử trùng khi thiếu equals và hashCode

```java
class Email {
    final String value;
    Email(String value) { this.value = value; }
}

Set<Email> emails = new HashSet<>();
emails.add(new Email("a@x.com"));
emails.add(new Email("a@x.com"));
emails.size();   // 2
```

Hai email giống hệt nhau mà `HashSet` giữ cả hai. Class `Email` chưa định nghĩa thế nào là bằng nhau, nên Java coi mỗi lần `new` là một object khác. `HashSet` dùng `hashCode` để chọn ngăn, rồi dùng `equals` để so với những cái đang nằm trong ngăn. Bạn phải viết cả hai, dựa trên cùng các field. Chỉ viết `equals` thì hai email bằng nhau nhưng rơi vào hai ngăn, và `size()` vẫn là 2.

Đổi class trên thành `record Email(String value) {}` thì Java tự sinh cả hai method, `size()` ra 1. Record cũng không sửa được sau khi tạo. Phần tử của `HashSet` nên như vậy, vì sửa một object đang nằm trong `HashSet` thì nó ở lại ngăn cũ, còn lần tìm sau lại mở ngăn mới.

## Đếm và gom nhóm theo khoá với HashMap

`Map` giữ từng cặp khoá và giá trị, như danh bạ: đưa tên, nhận số điện thoại. `HashMap` tìm khoá theo đúng cách `HashSet` tìm phần tử, nên khoá cũng cần `equals` và `hashCode`. Hai việc hay làm nhất với nó là đếm và gom nhóm:

```java
Map<String, Integer> counts = new HashMap<>();
counts.merge("java", 1, Integer::sum);        // chưa có thì ghi 1, có rồi thì cộng 1

Map<String, List<Order>> byCustomer = new HashMap<>();
byCustomer.computeIfAbsent(order.customerId(), k -> new ArrayList<>()).add(order);
```

Dòng cuối đọc là: lấy danh sách đơn của khách này, chưa có thì tạo một danh sách rỗng, rồi thêm đơn vào.

## Lỗi thường gặp khi gọi add và remove trên List

```java
List<String> names = new ArrayList<>(List.of("An", "Binh", "Chi"));
names.removeIf(n -> n.startsWith("B"));       // [An, Chi]

List<Integer> ids = new ArrayList<>(List.of(5, 1, 7));
ids.remove(1);                                // xoá ở VỊ TRÍ 1 -> [5, 7]
ids.remove(Integer.valueOf(7));               // xoá giá trị 7 -> [5]

List<String> fixed = List.of("a", "b");
fixed.add("c");                               // UnsupportedOperationException
```

`removeIf` thay cho vòng for-each có `remove` bên trong. Xoá trong for-each thường gặp `ConcurrentModificationException`, vì vòng lặp phát hiện danh sách bị sửa trong lúc nó đang duyệt. Khó phát hiện hơn là khi phần tử bị xoá đứng kế cuối: không có lỗi nào, vòng lặp chỉ dừng sớm và bỏ sót phần tử cuối.

Với danh sách số nguyên, `remove(1)` hiểu 1 là vị trí. Còn `List.of` và `stream().toList()` trả về danh sách không sửa được. Nhận một danh sách từ hàm khác mà cần thêm bớt thì chép ra trước, `new ArrayList<>(list)`.

## Khi nào dùng LinkedHashSet, TreeMap, ConcurrentHashMap

```mermaid
flowchart LR
  Q{"Thao tác gọi nhiều nhất"} -->|"theo vị trí, cho trùng"| L["ArrayList"]
  Q -->|"đã có chưa"| S["HashSet"]
  Q -->|"tra theo key"| M["HashMap"]
  Q -->|"lấy ra lần lượt"| D["ArrayDeque, PriorityQueue"]
  Q -->|"gần nhất, theo khoảng"| T["TreeMap, TreeSet"]
```

Bỏ trùng mà vẫn giữ thứ tự thêm vào thì dùng `LinkedHashSet`. `TreeSet` và `TreeMap` luôn giữ phần tử theo thứ tự tăng dần, hợp với bảng xếp hạng hay câu hỏi "giá trị gần nhất", có ở [phần 3](https://steelreed.com/posts/treemap-comparator-va-iterator/). Nếu chỉ cần sắp xếp một lần lúc in ra thì gọi `sort` trên `ArrayList` là đủ. Nhiều thread (luồng chạy) cùng sửa một map thì dùng `ConcurrentHashMap`.

## Bài tập

### Bài 1: Tìm lỗi trong hàm bỏ email trùng

AI viết hàm này, mô tả là "bỏ email trùng, giữ thứ tự". Danh sách thật có 50.000 email. Có hai lỗi, một về tốc độ, một về kết quả. Tìm cả hai, nêu cách chứng minh, rồi sửa.

```java
List<String> dedupe(List<String> emails) {
    List<String> out = new ArrayList<>();
    for (String e : emails) if (!out.contains(e.toLowerCase())) out.add(e);
    return out;
}
```

::::deep[Lời giải Bài 1]
Về tốc độ, `out.contains` dò cả danh sách, và nó nằm trong vòng lặp. 50.000 email là khoảng 1,25 tỉ lần so.

Về kết quả, nó tìm bản chữ thường nhưng lại cất bản gốc. `"A@x.com"` được thêm vào nguyên dạng, tới `"a@x.com"` thì không thấy trùng. Test: `dedupe(List.of("A@x.com", "a@x.com"))` phải ra 1 phần tử, hàm này ra 2. Đảo thứ tự hai email thì nó lại đúng, nên test chọn không khéo sẽ bỏ sót.

Sửa: thêm `Set<String> seen = new HashSet<>();`, trong vòng lặp viết `if (seen.add(e.toLowerCase(Locale.ROOT))) out.add(e);`. `add` của Set trả `false` khi đã có, nên một dòng làm được cả kiểm lẫn cất.
::::

### Bài 2: Tìm nguyên nhân lỗi `UnsupportedOperationException`

AI viết lại `findActiveUsers()` từ vòng `for` sang `users.stream().filter(...).toList()` và ghi "không đổi hành vi". Sau đó `POST /users/import` trả 500, log báo `UnsupportedOperationException` tại `ImportService.java:58`, dòng `active.add(newUser)`. Vì sao, và sửa ở đâu?

::::deep[Lời giải Bài 2]
Code cũ trả một `ArrayList` nên thêm vào được. `toList()` trả danh sách không sửa được. Nội dung như nhau, nhưng thứ người gọi được phép làm với nó đã đổi.

Sửa ở `ImportService`: `var active = new ArrayList<>(findActiveUsers());`. Chỗ nào cần sửa danh sách thì tự chép ra một bản, nhờ vậy danh sách gốc không bị ai thêm bớt. Viết thêm một test đi qua dòng `add` đó, vì test cũ rõ ràng chưa chạm tới.
::::

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu trong phỏng vấn |
| --- | --- | --- | --- |
| fail-fast | /feɪl fæst/ | phát hiện lỗi sớm | "ArrayList iterators are fail-fast, not thread-safe." |
| immutable | /ɪˈmjuːtəbəl/ | bất biến | "Map keys should be immutable." |
| key-value pair | /kiː ˈvæljuː pɛər/ | cặp khoá/giá trị | "A map stores key-value pairs, and keys are unique." |
| duplicate | /ˈduːplɪkət/ | phần tử trùng | "The set rejects duplicates, so `add` returns false." |
| hash code | /hæʃ koʊd/ | mã băm | "The hash code picks the bucket; equals settles the tie." |
| bucket | /ˈbʌkɪt/ | ô chứa trong bảng băm | "Two equal objects must land in the same bucket." |
| program to an interface | /ˈproʊɡræm/ | khai báo theo interface | "I program to the List interface so the implementation can change." |
| intersection / difference | /ˌɪntərˈsɛkʃən/ /ˈdɪfrəns/ | phần giao / phần hiệu | "retainAll gives me the intersection, removeAll gives me the difference." |
| business identity | /ˈbɪznəs aɪˈdɛntəti/ | định danh nghiệp vụ | "Equals should be based on the business identity, usually the id." |
