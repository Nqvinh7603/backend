---
title: Ôn Java theo ý chính
goal: Trả lời được tám câu hỏi Java hay gặp, dựa vào những bài bạn đã làm.
minutes: 30
---

Danh sách "100 câu hỏi Java" trông rất dài, nhưng nhiều câu trong đó hỏi cùng một kiến thức theo các cách khác nhau. Bạn đã học chúng ở các bài trước, bài này gom lại thành tám câu hay gặp.

Gặp câu nào trong ngoặc kép thì dừng, nói câu trả lời của bạn thành tiếng rồi mới đọc tiếp. Không trả lời được thì mở bài học có link ở cuối đoạn.

## Chương trình ôn ==, equals và HashMap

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

Hàm `change` nhận bản sao của biến `first` và chỉ gán lại bản sao đó, nên dòng đầu vẫn là "ăn uống". Có hai lần `new` nên có hai object, `==` ra `false`. `record` so sánh theo nội dung nên `equals` ra `true`. Vì hai khoá bằng nhau, map tìm thấy 45.000 khi tra bằng `second`, dù lúc bỏ vào bạn dùng `first`.

Năm câu hỏi đầu tiên đều liên quan tới chương trình này.

## Câu hỏi về tham trị, equals, hashCode và String

"Java truyền tham trị hay tham chiếu?" Luôn là tham trị (pass-by-value): hàm nhận bản sao của giá trị nằm trong biến. Với object, giá trị đó là địa chỉ của object. Vì vậy hàm sửa được nội dung object, nhưng không làm biến ở nơi gọi trỏ sang object khác được. ([Tham chiếu và null](https://steelreed.com/learn/tham-chieu-va-null/))

"`==` khác `equals` thế nào?" Với object, `==` hỏi hai biến có cùng địa chỉ không, còn `equals` hỏi nội dung có bằng nhau không, theo cách class đó định nghĩa. ([Chuỗi](https://steelreed.com/learn/chuoi/))

"`HashMap` tìm một khoá thế nào?" Nó dùng `hashCode` để chọn ngăn (bucket), rồi dùng `equals` để tìm đúng khoá trong ngăn. Trung bình là O(1), tức là không chậm đi khi có thêm phần tử. Nhưng đừng nói "luôn là O(1)", vì nhiều khoá rơi vào cùng một ngăn thì tìm chậm hơn. ([Map và Set](https://steelreed.com/learn/map-va-set/))

"Vì sao viết `equals` thì phải viết `hashCode`?" Hai khoá bằng nhau mà khác `hashCode` thì map thường tìm nhầm ngăn, không thấy giá trị vừa bỏ vào. `record` viết sẵn cả hai. ([Record và enum](https://steelreed.com/learn/record-va-enum/))

"`String` không đổi được thì có lợi gì?" Nhiều biến cùng trỏ tới một chuỗi mà không sợ chỗ này sửa làm chỗ kia sai. Nó cũng hợp làm khoá của `HashMap`: nội dung không đổi thì `hashCode` không đổi, map luôn tìm đúng ngăn. ([Chuỗi](https://steelreed.com/learn/chuoi/))

## Câu hỏi về interface, collection và exception

Ba câu còn lại hỏi khi nào dùng loại nào.

"Interface khác abstract class ở đâu?" Interface nói object làm được việc gì, và một class nhận được nhiều interface. Abstract class cho các class con dùng chung cả trường lẫn code, nhưng mỗi class chỉ kế thừa được một class cha. ([Interface](https://steelreed.com/learn/interface-va-da-hinh/), [Kế thừa](https://steelreed.com/learn/ke-thua/))

"Khi nào dùng `List`, `Set`, `Map`?" Chọn theo cách bạn dùng dữ liệu. Cần thứ tự và cho phép trùng thì `List`, cần không trùng thì `Set`, cần tra theo khoá thì `Map`. ([List](https://steelreed.com/learn/list/))

"Checked và unchecked exception khác nhau thế nào?" Checked thường dành cho lỗi đến từ bên ngoài, như `IOException` khi đọc file, và trình biên dịch bắt bạn xử lý hoặc khai báo `throws`. Unchecked là `RuntimeException` và các class con, trình biên dịch không bắt xử lý. Nó thường báo code viết sai, như `NullPointerException`, nên cần sửa code. ([Exception](https://steelreed.com/learn/exception/))

Trả lời xong định nghĩa, hãy thêm một câu "trong dự án của em…" để người phỏng vấn biết bạn đã dùng nó thật.

## Tự làm

1. Đọc riêng tám câu trong ngoặc kép, trả lời thành tiếng, mỗi câu nhiều nhất một phút.
2. Câu nào nói còn ngập ngừng thì mở bài học của nó, đọc lại, rồi nói lại.
3. Thêm cho mỗi câu một dòng "trong dự án của em".
4. Làm thêm ở ba chủ đề [Java Core](https://steelreed.com/interview/java-core/), [Collections](https://steelreed.com/interview/collections-dsa/) và [OOP](https://steelreed.com/interview/oop-design/). Với mỗi câu mới, thử xem nó liên quan tới câu nào trong bài này.

Hôm sau nói lại cả tám câu mà không cần nhìn thì sang bài tiếp.

## Tự kiểm tra

::::deep[Đổi `record Category` ở đầu bài thành class thường, có cùng trường, constructor và hàm `name()`. Dòng nào đổi kết quả?]
Dòng 3 thành `false` và dòng 4 thành `null`. Class đó không có `equals` và `hashCode` riêng, nên Java chỉ coi hai biến là bằng nhau khi chúng trỏ tới cùng một object.
::::

::::deep[Trường `final List<String> tags` có sửa được nội dung không?]
Có. `final` chỉ cấm gán lại biến. List mà biến trỏ tới vẫn `add` được, trừ list không sửa được như `List.of(...)`.
::::

::::deep[Vì sao khai `List<Expense> expenses` thay vì `ArrayList<Expense> expenses`?]
Nơi dùng chỉ cần các hàm có trong interface `List`. Sau này đổi class bên trong thì chỉ sửa chỗ có chữ `new`.
::::

## Khi phỏng vấn hỏi

:::interview[Bạn chọn gì làm khoá cho một HashMap, vì sao?]{level=junior}
**Một kiểu không đổi được và so theo nội dung, như `String`, enum hoặc `record` chỉ chứa những kiểu như vậy.**

Map xếp khoá vào ngăn theo `hashCode` lúc bỏ vào. Khoá đổi nội dung sau đó thì map tìm ở ngăn khác và không thấy nữa. `record` tiện ở chỗ viết sẵn cả `equals` lẫn `hashCode`.
:::
