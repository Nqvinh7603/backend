---
title: Mảng
goal: Giữ nhiều giá trị cùng kiểu dưới một cái tên và duyệt qua chúng bằng vòng lặp.
minutes: 14
---

Bảy biến `day1`, `day2`… `day7` giữ tiền chi của một tuần. Cộng lại thì phải gõ đủ bảy cái tên. Ghi cả tháng là ba mươi biến, mà vòng lặp cũng bó tay, vì nó không ghép chữ `day` với con số thành tên biến được.

## Nhiều ngày, một cái tên

```java run
void main() {
    int[] spending = {45_000, 30_000, 120_000};
    IO.println("Ngày đầu: " + spending[0]);

    spending[1] = 35_000;
    IO.println("Số ngày: " + spending.length);

    int total = 0;
    for (int i = 0; i < spending.length; i++) {
        total = total + spending[i];
    }
    IO.println("Tổng: " + total);
}
```

```output
Ngày đầu: 45000
Số ngày: 3
Tổng: 200000
```

`spending` là một mảng (array): một dãy ô cùng kiểu, mang chung một tên. Kiểu của nó viết là `int[]`, đọc là "mảng số nguyên". Cặp ngoặc nhọn tạo mảng với sẵn ba giá trị bên trong.

Muốn chỉ vào một ô thì viết tên mảng kèm số của ô trong ngoặc vuông, giống như nói tên dãy tủ gửi đồ và số tủ. Con số ấy gọi là chỉ số (index), và ô đầu tiên mang số 0. `spending[1] = 35_000` vì vậy sửa ngày thứ hai. `spending.length` cho biết mảng có mấy ô.

Vòng lặp giờ có việc để làm. `i` chạy 0, 1, 2 và `spending[i]` lần lượt là từng ngày. Tuần hay tháng thì ba dòng đó vẫn y nguyên.

Vì đếm từ 0 nên mảng 3 ô có ô cuối mang số 2, không có ô số 3. Viết `<=` là đi quá:

```java fails
void main() {
    int[] cups = {6, 7, 8};
    for (int i = 0; i <= cups.length; i++) {
        IO.println(cups[i]);
    }
}
```

```output
java.lang.ArrayIndexOutOfBoundsException: Index 3 out of bounds for length 3
```

`Index 3 out of bounds for length 3`: bạn hỏi ô số 3, mảng chỉ dài 3. Ba ô đầu vẫn in ra bình thường rồi chương trình mới gãy. Trình biên dịch không chặn được, vì phải chạy thì mới biết `i` bằng mấy.

## Vì sao ô đầu mang số 0

Các ô của mảng nằm sát nhau trong bộ nhớ và rộng bằng nhau. Một ô `int` rộng 4 byte, mỗi byte là 8 bit. Máy chỉ nhớ chỗ mảng bắt đầu, còn chỗ của từng ô thì tính ra:

```text
chỗ của ô i = chỗ bắt đầu + i × 4
```

Chỉ số như vậy là khoảng cách tới ô đầu tiên, và ô đầu tiên cách chính nó 0 ô. Lấy ô thứ một triệu cũng tốn một phép tính như lấy ô đầu.

Nằm sát nhau cũng có giá của nó. Chỗ ngay sau mảng có thể đang chứa thứ khác, nên mảng không nới ra được. Số ô chốt lúc tạo, sau đó không thêm, không bớt.

Khi chưa biết giá trị, bạn chỉ cần nói số ô. Đoạn này tạo 3 ô để ghi số cốc nước đã uống mỗi ngày:

```java trace
void main() {
    int[] cups = new int[3];
    cups[0] = 6;
    cups[2] = 8;
    int total = 0;
    for (int i = 0; i < cups.length; i++) {
        total = total + cups[i];
    }
    IO.println(total + " cốc nước");
}
```

```output
14 cốc nước
```

Vừa tạo xong thì cả ba ô đều là 0. Ngày thứ hai không ai ghi nên vẫn là 0, tổng ra 14.

Trong khung chạy từng dòng, `cups` hiện `#1` chứ không hiện các con số. Mảng nằm ở một vùng nhớ khác tên là heap, biến chỉ giữ đường dẫn tới đó. Bài [Tham chiếu và null](https://steelreed.com/learn/tham-chieu-va-null/) sẽ nói kỹ.

## Khi chỉ cần giá trị

Đếm xem mấy ngày tiêu trên 100 nghìn thì đâu cần biết đó là ô số mấy. Java có cách viết ngắn hơn cho việc này, tên là for-each:

```java run
void main() {
    int[] spending = {45_000, 35_000, 120_000};
    int bigDays = 0;
    for (int amount : spending) {
        if (amount > 100_000) {
            bigDays++;
        }
    }
    IO.println("Số ngày chi trên 100 nghìn: " + bigDays);
}
```

```output
Số ngày chi trên 100 nghìn: 1
```

Đọc là "với mỗi `amount` trong `spending`". Không có `i` nên cũng không có chuyện đi quá ô cuối. Cứ chọn cách này trước, cần chỉ số mới quay lại `for` thường.

Có một việc nó không làm được là sửa mảng:

```java run
void main() {
    int[] cups = {6, 7, 8};
    for (int cup : cups) {
        cup = 0;
    }
    IO.println(cups[0]);
}
```

```output
6
```

Mỗi vòng, giá trị trong ô được chép sang biến `cup`. Gán `cup = 0` là sửa bản chép, ô thì vẫn giữ số 6. Muốn sửa thật, dùng `for` có chỉ số và viết `cups[i] = 0`.

## Tự làm

Cho điểm của cả nhóm chơi. Tìm điểm cao nhất và người đạt điểm đó đứng thứ mấy.

## Tự kiểm tra

::::deep[Mảng `int[] a = new int[5]` có những chỉ số nào, `a[4]` đang bằng mấy?]
Từ 0 đến 4. `a[4]` là ô cuối và bằng 0, vì mảng số vừa tạo xong thì ô nào cũng là 0.
::::

::::deep[Vì sao nên viết `i < cups.length` mà không viết `i < 3`?]
Mai mảng có 5 ô thì `cups.length` tự thành 5, còn số 3 thì bạn phải nhớ đi sửa. Quên sửa là hai ô cuối bị bỏ qua mà không có thông báo lỗi nào.
::::

::::deep[Bạn cần thêm ngày thứ 8 vào mảng 7 ô. Làm được không?]
Không thêm thẳng được, vì số ô đã chốt lúc tạo. Phải tạo mảng mới 8 ô rồi chép từng giá trị sang. Chặng sau bạn sẽ gặp `List`, thứ tự làm việc đó giúp bạn.
::::

## Khi phỏng vấn hỏi

:::interview[Lấy phần tử ở vị trí bất kỳ trong mảng nhanh hay chậm, vì sao?]{level=junior}
**Nhanh, và số bước không phụ thuộc mảng dài hay ngắn.**

Các ô nằm sát nhau và rộng bằng nhau, nên máy tính ra ngay chỗ của ô `i` bằng một phép nhân và một phép cộng. Tìm một **giá trị** khi chưa biết nó ở ô nào thì khác: phải xem lần lượt từng ô, mảng càng dài càng lâu.
:::
