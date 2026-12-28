---
title: Ôn Java theo ý chính
goal: Trả lời tám câu hỏi Java hay gặp từ bốn ý bạn đã tự tay làm.
minutes: 30
---

Mở một danh sách "100 câu hỏi Java" ra là thấy nản. Nhưng đọc kỹ thì nhiều câu trong đó là một ý được hỏi theo mấy cách. Bạn đã tự tay làm những ý đó rồi, bài này chỉ nối chúng lại.

Gặp câu nào trong ngoặc kép thì dừng, nói câu trả lời của bạn thành tiếng rồi mới đọc tiếp. Kẹt thì mở bài học ở cuối đoạn.

## Đoán bốn dòng

Viết ra giấy bốn dòng bạn nghĩ chương trình này sẽ in:

```java run
import java.util.HashMap;
import java.util.Map;

public class Main {
    record Category(String name) {}

    static void change(Category category) {
        category = new Category("đi lại");
    }

    public static void main(String[] args) {
        Category first = new Category("ăn uống");
        Category second = new Category("ăn uống");
        change(first);
        System.out.println(first.name());
        System.out.println(first == second);
        System.out.println(first.equals(second));

        Map<Category, Integer> totals = new HashMap<>();
        totals.put(first, 45000);
        System.out.println(totals.get(second));
    }
}
```

```output
ăn uống
false
true
45000
```

Hàm `change` chỉ gán lại bản chép của nó, nên dòng đầu vẫn là "ăn uống". Có hai chữ `new` nên có hai object, `==` ra `false`. `record` so theo nội dung nên `equals` ra `true`. Và vì hai khoá bằng nhau, map tìm thấy 45.000 bằng một khoá mà bạn chưa từng bỏ vào.

Năm câu hỏi đầu tiên đều quay về mấy dòng này.

## Địa chỉ và nội dung

"Java truyền tham trị hay tham chiếu?" Luôn là tham trị. Hàm nhận bản chép của thứ nằm trong biến, mà với object thì thứ đó là địa chỉ. Vì vậy hàm sửa được bên trong object nhưng không đổi được biến ở nơi gọi. ([Tham chiếu và null](https://steelreed.com/learn/tham-chieu-va-null/))

"`==` khác `equals` thế nào?" Với object, `==` hỏi hai biến có cùng địa chỉ không, còn `equals` hỏi nội dung có bằng nhau không, theo cách class đó định nghĩa. ([Chuỗi](https://steelreed.com/learn/chuoi/))

"`HashMap` tìm một khoá thế nào?" Nó dùng `hashCode` để chọn ngăn, rồi dùng `equals` để nhận đúng khoá trong ngăn. Trung bình thì rất nhanh, nhưng đừng nói "luôn là O(1)", nhiều khoá dồn vào một ngăn thì nó chậm đi. ([Map và Set](https://steelreed.com/learn/map-va-set/))

"Vì sao viết `equals` thì phải viết `hashCode`?" Hai khoá bằng nhau mà khác `hashCode` thì map thường tìm nhầm ngăn, không thấy thứ vừa bỏ vào. `record` viết sẵn cả hai. ([Record và enum](https://steelreed.com/learn/record-va-enum/))

"`String` không đổi được thì có lợi gì?" Nhiều biến cùng giữ địa chỉ một chuỗi mà không ai làm hỏng của ai. Nó cũng hợp làm khoá: nội dung không đổi thì khoá không bị lạc ngăn. ([Chuỗi](https://steelreed.com/learn/chuoi/))

## Hứa và giữ lời

Ba câu còn lại xoay quanh chuyện nơi gọi được hứa điều gì.

"Interface khác abstract class ở đâu?" Interface nói object làm được việc gì, và một class nhận được nhiều interface. Abstract class cho các class con dùng chung cả trường lẫn code, nhưng mỗi class chỉ có một cha. ([Interface](https://steelreed.com/learn/interface-va-da-hinh/), [Kế thừa](https://steelreed.com/learn/ke-thua/))

"Khi nào dùng `List`, `Set`, `Map`?" Xem nơi dùng cần lời hứa nào. Có thứ tự và cho phép trùng thì `List`, không trùng thì `Set`, tra theo khoá thì `Map`. ([List](https://steelreed.com/learn/list/))

"Checked và unchecked exception khác nhau thế nào?" Checked là chuyện bên ngoài có thể hỏng, như `IOException` khi đọc file, trình biên dịch bắt bạn xử lý hoặc khai báo `throws`. Unchecked thường báo code gọi sai, như dùng biến `null`, nên cách chữa là sửa code. ([Exception](https://steelreed.com/learn/exception/))

Trả lời xong định nghĩa rồi im thì hơi phí. Thêm một câu "trong dự án của em…" là người nghe biết bạn đã gặp nó thật.

## Tự làm

1. Đọc riêng tám câu trong ngoặc kép, trả lời thành tiếng, mỗi câu nhiều nhất một phút.
2. Câu nào nói chưa trôi thì mở bài học của nó, đọc lại, rồi nói lại.
3. Thêm cho mỗi câu một dòng "trong dự án của em".
4. Làm thêm ở ba chủ đề [Java Core](https://steelreed.com/interview/java-core/), [Collections](https://steelreed.com/interview/collections-dsa/) và [OOP](https://steelreed.com/interview/oop-design/). Với mỗi câu mới, thử nối nó về một câu trong bài này.

Hôm sau nói lại cả tám câu mà không cần nhìn thì sang bài tiếp.

## Tự kiểm tra

::::deep[Đổi `record Category` ở đầu bài thành class thường, có cùng trường, constructor và hàm `name()`. Dòng nào đổi kết quả?]
Dòng 3 thành `false` và dòng 4 thành `null`. Class đó không có `equals` và `hashCode` riêng, nên máy so theo từng object.
::::

::::deep[Trường `final List<String> tags` có sửa được nội dung không?]
Có. `final` chỉ cấm gán lại biến, tức là giữ nguyên địa chỉ. Object ở địa chỉ đó vẫn `add` được.
::::

::::deep[Vì sao khai `List<Expense> expenses` thay vì `ArrayList<Expense> expenses`?]
Nơi dùng chỉ cần những gì `List` hứa. Sau này đổi class bên trong thì chỉ sửa chỗ có chữ `new`.
::::

## Khi phỏng vấn hỏi

:::interview[Bạn chọn gì làm khoá cho một HashMap, vì sao?]{level=junior}
**Một kiểu không đổi được và so theo nội dung, như `String`, enum hoặc `record` chỉ chứa những kiểu như vậy.**

Map xếp khoá vào ngăn theo `hashCode` lúc bỏ vào. Khoá đổi nội dung sau đó thì map tìm ở ngăn khác và không thấy nữa. `record` tiện ở chỗ viết sẵn cả `equals` lẫn `hashCode`.
:::
