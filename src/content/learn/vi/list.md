---
title: List
goal: Giữ một dãy dữ liệu tự dài ra, và biết việc nào nhanh, việc nào chậm.
minutes: 16
---

Tạo mảng thì phải chốt số ô ngay từ đầu, mà đầu tháng bạn chưa biết sẽ có bao nhiêu khoản chi. Để 100 ô, tới khoản thứ 101 là hết chỗ. Để 10.000 ô thì phần lớn bỏ trống.

## ArrayList tự dài ra khi thêm phần tử

**`List` là danh sách tự dài thêm mỗi lần gọi `add`. Class nên chọn khi chưa có lý do khác là `ArrayList`.**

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

| Lệnh | Việc |
| --- | --- |
| `get(0)` | Lấy phần tử đầu, đếm từ 0 như mảng |
| `remove(1)` | Bỏ khoản ở vị trí 1, khoản phía sau chuyển lên |
| `size()` | Cho biết đang có mấy phần tử |

- `List<Expense>` chỉ chứa `Expense`, bỏ thứ khác vào là không biên dịch được.
- `List` là interface, chỉ khai báo có những hàm nào. `ArrayList` là class chứa code thật.
- List chỉ chứa object, nên danh sách số là `List<Integer>`. `Integer` là object bọc một số `int`, Java tự chuyển qua lại.

File viết thẳng `void main()` được Java import sẵn. Trong dự án có `public class` bao ngoài, bạn phải ghi ở đầu file:

```java
import java.util.ArrayList;
import java.util.List;
```

## List.of tạo danh sách không sửa được

**`List.of(…)` tạo nhanh một danh sách khi đã biết đủ phần tử, nhưng danh sách đó không thêm bớt được.**

```java fails
void main() {
    List<String> categories = List.of("ăn uống", "đi lại");
    categories.add("giải trí");
}
```

```output
java.lang.UnsupportedOperationException
```

Code vẫn biên dịch, vì interface `List` có khai báo hàm `add`. Tới lúc chạy mới có exception. Cần thêm bớt thì chép sang danh sách mới: `new ArrayList<>(List.of("ăn uống", "đi lại"))`.

## Xoá phần tử khi đang duyệt List gây lỗi

**Đừng xoá phần tử của một list trong lúc `for` đang duyệt nó. Hãy tạo list mới chứa phần tử muốn giữ.**

Đoạn này xoá khoản để trống tên khi gặp:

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

1. Khi bạn xoá, các phần tử sau chuyển lên một vị trí, nên vị trí đang đọc không còn đúng.
2. Lần lấy phần tử tiếp theo, vòng `for` thấy số lần thêm bớt đã thay đổi nên ném exception.

Java không phát hiện được mọi trường hợp, vì vậy đừng dựa vào exception này để tìm lỗi.

## ArrayList lưu phần tử trong một mảng

**Khi mảng bên trong đã đầy, `ArrayList` tạo mảng lớn hơn rồi chép hết phần tử sang.**

`NumberBag` làm lại việc đó ở dạng đơn giản. Để ý lần thêm thứ ba, `slots` chuyển sang một mảng có số `#` khác:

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

`ArrayList` của JDK 25 cũng làm như vậy, chỉ khác là mảng mới lớn hơn mảng cũ khoảng một nửa thay vì gấp đôi.

| Lệnh | Tốc độ | Vì sao |
| --- | --- | --- |
| `get(i)` | Luôn nhanh | Các ô liền nhau và rộng bằng nhau, nên tính ra ngay ô cần đọc |
| `add(x)` ở cuối | Thường nhanh | Chỉ khi mảng đầy mới phải chép cả mảng |
| `add(0, x)` ở đầu | Chậm | Mọi phần tử dịch sang phải một ô, có 100.000 khoản là dịch 100.000 lần |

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
