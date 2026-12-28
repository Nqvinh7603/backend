---
title: Map và Set
goal: Tra dữ liệu theo khoá, và hiểu vì sao có khi bỏ vào rồi mà tìm không ra.
minutes: 18
---

Bạn muốn biết tháng này mỗi nhóm chi hết bao nhiêu. Tạo một biến cho từng nhóm thì có nhóm mới lại phải sửa code. Bạn cần một chỗ mà đưa tên nhóm vào là lấy ra được số tiền.

## Nói dễ hiểu

**Map** giữ các cặp **khoá → giá trị** (key, value). Đưa khoá, nhận giá trị, giống danh bạ điện thoại: đưa tên, nhận số. Mỗi khoá chỉ xuất hiện một lần. Đặt lại khoá cũ thì giá trị mới thay giá trị cũ.

**Set** giữ các phần tử không trùng nhau. Thêm một thứ đã có thì không có gì thay đổi.

## Viết thử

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

| Viết | Nghĩa |
| --- | --- |
| `put(k, v)` | Đặt giá trị cho khoá |
| `get(k)` | Lấy giá trị, không có khoá thì ra `null` |
| `getOrDefault(k, 0)` | Như `get`, nhưng không có khoá thì ra 0 |
| `containsKey(k)` | Có khoá này không |
| `keySet()` | Mọi khoá, dùng để duyệt: `for (String key : totals.keySet())` |

Với `Set`, `add` trả về `true` nếu phần tử là mới, `false` nếu đã có sẵn.

Hai dòng trong vòng lặp viết gọn được thành `totals.merge(categories[i], amounts[i], Integer::sum)`. Nghĩa là: chưa có khoá thì đặt, có rồi thì cộng số mới vào số cũ. `Integer::sum` là cách đưa hàm cộng cho `merge` dùng. Bài Lambda sẽ nói kỹ cách viết này.

Duyệt `HashMap` thì **thứ tự không được hứa trước**. Cần giữ thứ tự thêm vào, dùng `LinkedHashMap`. Cần xếp theo khoá, dùng `TreeMap`.

## Bên trong máy

Tìm trong list thì phải dò từng phần tử. `HashMap` không dò như vậy. Bên trong nó là một mảng các **giỏ** (bucket). Nó hỏi khoá hai câu:

1. `hashCode()`: trả về một số `int` đại diện cho khoá. Với `String`, số đó tính từ các ký tự. Từ số này, map tính ra giỏ cần tới.
2. `equals()`: trong giỏ có thể có vài khoá khác nhau, nên map so xem khoá nào đúng là khoá đang tìm.

Class dưới đây in ra mỗi khi được hỏi. `@Override` ở đây thay hai hàm mà mọi object đều có sẵn. `other instanceof Category that` kiểm tra `other` có phải `Category` không, đúng thì đặt tên nó là `that`.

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

Khoá lúc `get` là một object khác, mà vẫn tìm ra. Vì hai khoá bằng nhau cho cùng `hashCode`, map đi đúng giỏ, rồi `equals` xác nhận. Đây là luật bắt buộc: **hai object `equals` nhau thì `hashCode` phải bằng nhau**. Chiều ngược lại không cần đúng, hai khoá khác nhau vẫn có thể trùng số.

`HashSet` dùng cùng cơ chế, chỉ giữ khoá mà không có giá trị.

## Chỗ hay sai

**Dùng class chưa viết `equals` và `hashCode` làm khoá.**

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

Mặc định, hai hàm này của class không nhìn tới nội dung. `equals` chỉ đúng khi hai biến chỉ cùng một object, còn `hashCode` của hai object thường khác nhau. `record` thì tự có sẵn cả hai hàm, tính từ nội dung. Vì vậy hãy dùng `record`, `String` hoặc `enum` làm khoá.

**Sửa khoá sau khi đã bỏ vào.** Map đã xếp khoá theo `hashCode` cũ và không tự xếp lại:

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

Dữ liệu vẫn nằm trong map mà không tìm ra được. Khoá nên là thứ không thay đổi.

## Tự làm

Cộng tiền theo từng nhóm chi, nhóm nào xuất hiện trước thì in trước.

## Tự kiểm tra

::::deep[`int total = totals.get("giải trí");` khi chưa có khoá đó thì sao?]
`get` trả về `null`. Java phải lấy số `int` ra từ `null` nên ném `NullPointerException`. Dùng `getOrDefault("giải trí", 0)`.
::::

::::deep[Nếu mọi khoá đều trả về `hashCode` là 1, map có sai không?]
Vẫn đúng, vì `equals` phân biệt được các khoá. Nhưng tất cả dồn vào một giỏ, nên map mất lợi thế đi thẳng tới chỗ cần tìm và chậm đi.
::::

::::deep[Muốn đếm có bao nhiêu nhóm chi khác nhau thì dùng gì?]
Bỏ mọi tên nhóm vào một `Set` rồi gọi `size()`. Tên trùng tự bị bỏ qua.
::::

## Khi phỏng vấn hỏi

:::interview[HashMap tìm một khoá như thế nào?]{level=junior}
**Nó dùng `hashCode` để chọn giỏ, rồi dùng `equals` để tìm đúng khoá trong giỏ đó.**

Nhờ đi thẳng tới một giỏ, thời gian tìm trung bình gần như không đổi khi map lớn lên. Vì vậy viết lại `equals` thì phải viết lại `hashCode`. Quên một trong hai thì tra bằng một khoá có cùng nội dung có thể không ra.
:::
