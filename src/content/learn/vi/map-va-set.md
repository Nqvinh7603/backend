---
title: Map và Set
goal: Tra dữ liệu theo khoá, và hiểu vì sao thiếu equals và hashCode thì tra không ra.
minutes: 18
---

Cuối tháng bạn muốn biết ăn uống hết bao nhiêu, đi lại hết bao nhiêu. Cách đầu tiên nghĩ ra là mỗi nhóm một biến: `foodTotal`, `transportTotal`. Hai hôm sau có thêm nhóm "thú cưng", và bạn phải mở code ra thêm biến thứ ba.

Danh bạ điện thoại không gặp vấn đề này. Tìm theo tên thì ra số điện thoại, thêm người mới chỉ là thêm một dòng.

## Map lưu cặp khoá và giá trị, Set loại phần tử trùng

Trong Java, kiểu dữ liệu tra cứu theo cách đó là `Map`. Nó giữ từng cặp gồm khoá (key) để tra và giá trị (value) nhận được. Ở đây khoá là tên nhóm, giá trị là tổng tiền. `HashMap` là loại `Map` hay dùng nhất. Bấm từng dòng để xem hai khoản ăn uống được cộng vào cùng một khoá:

```java trace
void main() {
    String[] categories = {"ăn uống", "đi lại", "ăn uống"};
    int[] amounts = {45000, 15000, 30000};
    Map<String, Integer> totals = new HashMap<>();
    for (int i = 0; i < categories.length; i++) {
        int old = totals.getOrDefault(categories[i], 0);
        totals.put(categories[i], old + amounts[i]);
    }
    IO.println("Ăn uống: " + totals.get("ăn uống"));
    IO.println("Giải trí: " + totals.get("giải trí"));

    Set<String> seen = new HashSet<>();
    IO.println(seen.add("ăn uống"));
    IO.println(seen.add("ăn uống"));
}
```

```output
Ăn uống: 75000
Giải trí: null
true
false
```

Mỗi khoá chỉ có mặt một lần. Nếu `put` một khoá đã có, giá trị mới thay giá trị cũ. Vì vậy trong vòng lặp phải lấy số cũ ra trước rồi mới cộng. Mấy hàm bạn sẽ dùng nhiều:

| Viết | Nghĩa |
| --- | --- |
| `put(k, v)` | Đặt giá trị cho khoá |
| `get(k)` | Lấy giá trị, không có khoá thì ra `null` |
| `getOrDefault(k, 0)` | Như `get`, nhưng không có khoá thì ra 0 |
| `containsKey(k)` | Có khoá này không |
| `keySet()` | Mọi khoá, để duyệt: `for (String key : totals.keySet())` |

Hai dòng trong vòng lặp hay được viết gọn thành `totals.merge(categories[i], amounts[i], Integer::sum)`: chưa có khoá thì đặt giá trị, có rồi thì cộng thêm. `Integer::sum` là cách đưa hàm cộng cho `merge`, bài Lambda sẽ nói kỹ.

Khi duyệt `HashMap`, đừng dựa vào thứ tự của các khoá. Muốn giữ thứ tự thêm vào thì dùng `LinkedHashMap`, muốn xếp theo khoá thì dùng `TreeMap`.

Cuối ví dụ còn có `Set`, giống một map chỉ có khoá: nó giữ các phần tử không trùng nhau. `add` trả về `true` khi phần tử là mới, `false` khi đã có.

## HashMap tìm khoá bằng hashCode và equals

Dùng chuỗi làm khoá thì tra được bình thường. Giờ thử dùng class tự viết làm khoá:

```java run
class Category {
    String name;

    Category(String name) {
        this.name = name;
    }
}

record Group(String name) {}

void main() {
    Map<Category, Integer> byClass = new HashMap<>();
    byClass.put(new Category("ăn uống"), 45000);
    IO.println(byClass.get(new Category("ăn uống")));

    Map<Group, Integer> byRecord = new HashMap<>();
    byRecord.put(new Group("ăn uống"), 45000);
    IO.println(byRecord.get(new Group("ăn uống")));
}
```

```output
null
45000
```

Cả hai lần đều vừa `put` xong, nhưng với class thì `get` ra `null`, còn với record thì ra đúng. Để hiểu vì sao, hãy xem `HashMap` tìm một khoá thế nào.

Nó không dò từng cặp từ đầu tới cuối. Bên trong `HashMap` là một mảng, mỗi ô của mảng gọi là một giỏ (bucket) và chứa các cặp. Trước hết map gọi `hashCode()` của khoá để lấy một số `int`, rồi từ số đó tính ra khoá nằm ở giỏ nào. Trong một giỏ có thể có vài khoá khác nhau, nên map gọi tiếp `equals()` để tìm đúng khoá. Class dưới đây viết lại hai hàm đó và in ra một dòng mỗi lần chúng được gọi. Phần `other instanceof Category that` nghĩa là: nếu `other` là một `Category` thì gọi nó là `that`.

```java run
class Category {
    String name;

    Category(String name) {
        this.name = name;
    }

    @Override
    public int hashCode() {
        IO.println("  tính hashCode của " + name);
        return name.hashCode();
    }

    @Override
    public boolean equals(Object other) {
        IO.println("  so equals");
        return other instanceof Category that && name.equals(that.name);
    }
}

void main() {
    Map<Category, Integer> totals = new HashMap<>();
    IO.println("put");
    totals.put(new Category("ăn uống"), 45000);
    IO.println("get");
    IO.println(totals.get(new Category("ăn uống")));
}
```

```output
put
  tính hashCode của ăn uống
get
  tính hashCode của ăn uống
  so equals
45000
```

Khoá lúc `get` là một object khác mà vẫn tìm ra, vì cùng `hashCode` nên map tới đúng giỏ, rồi `equals` xác nhận.

Class ở ví dụ trước không viết hai hàm này. Khi đó `equals` chỉ đúng nếu hai biến chỉ cùng một object, còn `hashCode` của hai object thường khác nhau, nên map tìm ở sai giỏ và không thấy khoá. Record thì có sẵn cả hai hàm, tính từ nội dung các trường.

Từ đây có một luật bắt buộc khi tự viết: hai object `equals` nhau thì `hashCode` phải bằng nhau. Chiều ngược lại thì không bắt buộc: hai khoá khác nhau có `hashCode` trùng nhau vẫn được. Đơn giản nhất là dùng `record`, `String` hoặc `enum` làm khoá.

## HashMap không tìm thấy khoá đã bị sửa sau khi put

Bạn cũng không tra ra dữ liệu khi dùng một object sửa được làm khoá, rồi sửa nó sau khi `put`:

```java run
void main() {
    List<String> key = new ArrayList<>();
    key.add("ăn uống");
    Map<List<String>, Integer> totals = new HashMap<>();
    totals.put(key, 45000);
    key.add("đi lại");
    IO.println(totals.get(key));
    IO.println("Số khoá: " + totals.size());
}
```

```output
null
Số khoá: 1
```

Lúc `put`, map xếp khoá vào giỏ theo `hashCode` cũ. Bạn thêm phần tử vào `key`, `hashCode` đổi theo, nhưng map không biết để xếp lại. Số 45.000 vẫn nằm trong map mà `get` không tìm ra. Vì vậy hãy chọn khoá là object không thay đổi được sau khi tạo.

## Tự làm

Cộng tiền theo từng nhóm chi, nhóm nào xuất hiện trước thì in trước.

## Tự kiểm tra

::::deep[`int total = totals.get("giải trí");` khi chưa có khoá đó thì sao?]
`get` trả về `null`. Java phải lấy số `int` ra từ `null` nên ném `NullPointerException`. Dùng `getOrDefault("giải trí", 0)`.
::::

::::deep[Nếu mọi khoá đều trả về `hashCode` là 1, map có sai không?]
Vẫn đúng, vì `equals` phân biệt được các khoá. Nhưng tất cả nằm chung một giỏ, nên map phải tìm giữa mọi khoá trong giỏ đó và chạy chậm đi.
::::

::::deep[Muốn đếm có bao nhiêu nhóm chi khác nhau thì dùng gì?]
Bỏ mọi tên nhóm vào một `Set` rồi gọi `size()`. Tên trùng tự bị bỏ qua.
::::

## Khi phỏng vấn hỏi

:::interview[HashMap tìm một khoá như thế nào?]{level=junior}
**Nó dùng `hashCode` để chọn giỏ, rồi dùng `equals` để tìm đúng khoá trong giỏ đó.**

Vì chỉ phải tìm trong một giỏ, thời gian tìm trung bình gần như không đổi khi map lớn lên. Vì vậy viết lại `equals` thì phải viết lại `hashCode`. Quên một trong hai thì tra bằng một khoá có cùng nội dung có thể không ra.
:::
