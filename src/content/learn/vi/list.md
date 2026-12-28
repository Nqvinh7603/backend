---
title: List
goal: Giữ một dãy dữ liệu tự dài ra, và biết việc nào nhanh, việc nào chậm.
minutes: 16
---

Tạo mảng thì phải chốt số ô ngay từ đầu. Nhưng đầu tháng thì ai biết tháng này mình sẽ tiêu bao nhiêu lần? Để 100 ô, tới khoản thứ 101 là hết chỗ. Để 10.000 ô cho chắc thì phần lớn nằm không, mà bạn vẫn phải tự nhớ đã dùng tới ô nào.

## Danh sách tự dài ra

```java run
record Expense(String note, int amount) {}

void main() {
    List<Expense> expenses = new ArrayList<>();
    expenses.add(new Expense("Phở bò", 45000));
    expenses.add(new Expense("Gửi xe", 5000));
    expenses.add(new Expense("Cà phê", 29000));
    expenses.remove(1);

    IO.println("Số khoản: " + expenses.size());
    IO.println("Khoản đầu: " + expenses.get(0).note());
    for (Expense expense : expenses) {
        IO.println(expense.note() + ": " + expense.amount());
    }
}
```

```output
Số khoản: 2
Khoản đầu: Phở bò
Phở bò: 45000
Cà phê: 29000
```

`expenses` là một `List`, tức là danh sách. Bạn `add` bao nhiêu nó dài ra bấy nhiêu. `get(0)` lấy phần tử đầu, đếm từ 0 như mảng. `remove(1)` bỏ khoản gửi xe ở vị trí 1 và ly cà phê phía sau dồn lên thế chỗ. `size()` cho biết đang có mấy phần tử.

Chữ `Expense` trong `List<Expense>` nói danh sách này chỉ chứa `Expense`, bỏ thứ khác vào là không biên dịch được. Bên phải, cặp `<>` để trống vì Java lấy kiểu từ vế trái.

`List` là một interface, nó chỉ kể ra danh sách làm được những gì. Class làm thật là `ArrayList`. Có vài class khác cũng là `List`, nhưng `ArrayList` được dùng nhiều nhất, và bạn cứ chọn nó khi chưa có lý do gì khác.

List chỉ chứa object, nên danh sách số phải viết là `List<Integer>`. `Integer` là object bọc một số `int`, Java tự bọc vào và lấy ra giúp bạn.

Cả hai cái tên nằm trong package `java.util`. File viết thẳng `void main()` được Java import sẵn nên ở đây không thấy. Trong dự án có `public class` bao ngoài, bạn phải ghi ở đầu file:

```java
import java.util.ArrayList;
import java.util.List;
```

## Danh sách đóng cứng

Khi biết trước đủ các phần tử, `List.of(…)` viết nhanh hơn nhiều. Có điều nó tạo ra một danh sách không cho sửa:

```java fails
void main() {
    List<String> categories = List.of("ăn uống", "đi lại");
    categories.add("giải trí");
}
```

```output
java.lang.UnsupportedOperationException
```

Code vẫn biên dịch, vì `List` có hứa hàm `add`. Tới lúc chạy nó mới từ chối. Cần thêm bớt thì chép sang danh sách mới: `new ArrayList<>(List.of("ăn uống", "đi lại"))`.

## Vừa đọc vừa xoá

Trong sổ có một khoản để trống tên. Bạn duyệt qua, gặp thì xoá, nghe hợp lý:

```java fails
void main() {
    List<String> notes = new ArrayList<>();
    notes.add("Phở");
    notes.add("");
    notes.add("Xăng");
    notes.add("Sách");
    for (String note : notes) {
        if (note.equals("")) {
            notes.remove(note);
        }
    }
}
```

```output
java.util.ConcurrentModificationException
```

Vòng `for` nhớ nó đang đọc tới đâu và danh sách đã bị thêm bớt mấy lần. Bạn xoá một phần tử, mấy phần tử sau dồn lên, chỗ đang đọc không còn đúng nữa. Lần lấy tiếp theo, nó thấy số lần thêm bớt đã khác nên ném exception.

Không phải lần nào nó cũng phát hiện được, vì vậy đừng trông vào câu báo lỗi này. Cách chắc ăn là tạo danh sách mới, gặp phần tử nào muốn giữ thì `add` vào.

## Bên trong vẫn là một mảng

Mảng không dài ra được, vậy `ArrayList` làm cách nào? Nó làm như bạn với cái kệ sách đã đầy: mua kệ to hơn rồi chuyển hết sách sang. Đây là một bản thu nhỏ, bắt đầu với 2 ô. Để ý lần thêm thứ ba, `slots` chuyển sang một mảng có số `#` khác.

```java trace
class NumberBag {
    int[] slots = new int[2];
    int size = 0;

    void add(int value) {
        if (size == slots.length) {
            int[] bigger = new int[slots.length * 2];
            for (int i = 0; i < size; i++) {
                bigger[i] = slots[i];
            }
            slots = bigger;
        }
        slots[size] = value;
        size++;
    }
}

void main() {
    NumberBag bag = new NumberBag();
    bag.add(45000);
    bag.add(15000);
    bag.add(30000);
    IO.println(bag.size + " khoản, " + bag.slots.length + " ô");
}
```

```output
3 khoản, 4 ô
```

`ArrayList` của JDK 25 cũng vậy, chỉ khác là mỗi lần hết chỗ nó to thêm khoảng một nửa.

Biết bên trong là mảng thì đoán được việc nào nhanh. `get(i)` luôn nhanh, vì các ô nằm liền nhau và rộng bằng nhau, máy nhân `i` với độ rộng một ô là ra chỗ cần đọc. `add(x)` ở cuối thường cũng nhanh, lâu lâu mới phải chép cả mảng một lần. Còn `add(0, x)` chèn vào đầu thì mọi phần tử phải dịch sang phải một ô. Danh sách có 100.000 khoản là dịch 100.000 lần cho một khoản mới.

## Tự làm

Lọc các khoản chi từ một mức tiền trở lên. Bạn tạo một list mới và không đụng tới list gốc.

## Tự kiểm tra

::::deep[Vì sao thường khai báo `List<Expense> x = new ArrayList<>()` mà không phải `ArrayList<Expense> x`?]
Code phía sau chỉ cần biết những việc `List` làm được. Sau này đổi sang loại list khác, bạn chỉ sửa chỗ có `new`.
::::

::::deep[List có 3 phần tử, gọi `get(3)` thì sao?]
Java ném `IndexOutOfBoundsException`. Vị trí đếm từ 0, nên phần tử cuối nằm ở `size() - 1`, tức là 2.
::::

::::deep[Vì sao `ArrayList` không chỉ mở thêm đúng một ô mỗi khi đầy?]
Như vậy lần thêm nào cũng phải chép lại toàn bộ. Mở rộng theo tỉ lệ thì phần lớn các lần thêm chỉ ghi vào một ô trống.
::::

## Khi phỏng vấn hỏi

:::interview[Vì sao ArrayList đọc theo vị trí thì nhanh mà chèn vào đầu thì chậm?]{level=junior}
**Vì bên trong nó là một mảng: vị trí nào cũng tính ra ngay được, nhưng chèn vào đầu thì phải dịch mọi phần tử phía sau.**

Đọc `get(i)` tốn thời gian như nhau với list 10 hay 1 triệu phần tử, ký hiệu là O(1). Chèn vào đầu tốn thời gian tăng theo số phần tử, ký hiệu là O(n). Thêm vào cuối thường là O(1), thỉnh thoảng tốn một lần chép sang mảng lớn hơn.
:::
