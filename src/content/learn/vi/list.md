---
title: List
goal: Giữ một dãy dữ liệu tự dài ra, và biết việc nào nhanh, việc nào chậm.
minutes: 16
---

Mảng bắt bạn chốt số ô ngay lúc tạo. Sổ chi tiêu thì không ai biết tháng này có bao nhiêu khoản. Tạo mảng 100 ô thì khoản thứ 101 không còn chỗ.

## Nói dễ hiểu

**List** (danh sách) giữ các phần tử theo thứ tự, thêm vào thì tự dài ra. `List` là một interface: nó nói danh sách làm được những gì. **`ArrayList`** là class làm thật những việc đó, và là loại được dùng nhiều nhất.

Hình dung một kệ sách. Còn ô trống thì đặt thêm sách. Hết ô, bạn mua kệ to hơn rồi chuyển hết sách sang. `ArrayList` làm như vậy với mảng bên trong nó.

## Viết thử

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

| Viết | Nghĩa |
| --- | --- |
| `List<Expense>` | Danh sách chỉ chứa `Expense`. Bỏ thứ khác vào thì không biên dịch được. |
| `new ArrayList<>()` | Tạo một list rỗng. Cặp `<>` để trống vì Java lấy kiểu từ vế trái. |
| `add(x)` | Thêm vào cuối |
| `get(i)` | Lấy phần tử ở vị trí `i`, đếm từ 0 như mảng |
| `remove(i)` | Bỏ phần tử ở vị trí `i`, các phần tử sau dồn lên |
| `size()` | Số phần tử đang có |

List chỉ chứa object, nên danh sách số viết là `List<Integer>`. `Integer` là object bọc một số `int`. Java tự bọc và tự lấy số ra giúp bạn.

`List` và `ArrayList` nằm trong package `java.util`. File viết thẳng `void main()` được Java tự import sẵn các package cơ bản, nên bài học không ghi. File có `public class` bao ngoài thì bạn phải tự ghi ở đầu:

```java
import java.util.ArrayList;
import java.util.List;
```

## Bên trong máy

Mảng không dài ra được. Vậy `ArrayList` làm thế nào? Dưới đây là một bản thu nhỏ, bắt đầu với 2 ô. Để ý lần thêm thứ ba: `slots` chuyển sang một mảng có số `#` khác.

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

`ArrayList` trong JDK 25 cũng chép sang mảng lớn hơn khi hết chỗ, mỗi lần to thêm khoảng một nửa. Từ đó suy ra được việc nào nhanh, việc nào chậm:

- **`get(i)` nhanh, dù list dài bao nhiêu.** Các ô nằm liền nhau và rộng bằng nhau. Máy lấy chỗ bắt đầu cộng `i` lần độ rộng một ô là ra ngay vị trí cần đọc.
- **`add(x)` ở cuối thường nhanh.** Chỉ ghi vào ô trống kế tiếp. Lâu lâu mới phải chép cả mảng.
- **`add(0, x)` ở đầu chậm.** Mọi phần tử phải dịch sang phải một ô để nhường chỗ. Có 100.000 phần tử thì dịch 100.000 ô.

## Chỗ hay sai

**Xoá phần tử trong lúc đang duyệt.**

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

`remove(note)` xoá phần tử bằng `note`. Vòng `for` thì giữ một vị trí đang đọc và nhớ list đã bị thêm bớt mấy lần. Bạn xoá, các phần tử dồn lên, vị trí đó không còn đúng. Lúc lấy phần tử tiếp theo, nó thấy số lần đã khác và ném exception. Đừng dựa vào điều này để tìm lỗi, vì có trường hợp nó không phát hiện ra. Cách sửa: tạo list mới và `add` những phần tử muốn giữ.

**Thêm vào một list không cho sửa.** `List.of(…)` tạo nhanh một list cố định:

```java fails
void main() {
    List<String> categories = List.of("ăn uống", "đi lại");
    categories.add("giải trí");
}
```

```output
java.lang.UnsupportedOperationException
```

Cần sửa thì chép nó sang list mới: `new ArrayList<>(List.of("ăn uống", "đi lại"))`.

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
