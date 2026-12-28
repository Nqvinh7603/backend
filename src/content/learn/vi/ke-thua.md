---
title: Kế thừa
goal: Dùng lại code của một class bằng extends, và biết lúc nào không nên dùng.
minutes: 16
---

Công ty trả lương cho Lan ở văn phòng và Minh đi giao hàng. Cả hai có tên, có lương cơ bản, phiếu lương in cùng một mẫu. Khác duy nhất một chỗ là Minh được thêm 15.000 đồng mỗi chuyến.

Nếu viết hai class riêng thì phần giống nhau bị chép hai lần. Khi kế toán đổi mẫu phiếu lương, bạn dễ sửa class này mà quên class kia.

## Kế thừa class bằng extends và super

Bạn có thể viết `Shipper` (người giao hàng) dựa trên `Employee` (nhân viên), dùng lại những gì đã có và chỉ thêm phần khác:

```java run
class Employee {
    final String name;
    final int baseSalary;

    Employee(String name, int baseSalary) {
        this.name = name;
        this.baseSalary = baseSalary;
    }

    int salary() {
        return baseSalary;
    }

    String payslip() {
        return name + ": " + salary() + " đồng";
    }
}

class Shipper extends Employee {
    final int trips;

    Shipper(String name, int baseSalary, int trips) {
        super(name, baseSalary);
        this.trips = trips;
    }

    @Override
    int salary() {
        return super.salary() + trips * 15000;
    }
}

void main() {
    Employee lan = new Employee("Lan", 8000000);
    Employee minh = new Shipper("Minh", 5000000, 120);
    IO.println(lan.payslip());
    IO.println(minh.payslip());
}
```

```output
Lan: 8000000 đồng
Minh: 6800000 đồng
```

`extends Employee` cho `Shipper` sẵn `name`, `baseSalary` và `payslip()`. Cách này gọi là kế thừa (inheritance), `Employee` là class cha, `Shipper` là class con.

Constructor của con mở đầu bằng `super(name, baseSalary)`, tức là gọi constructor của cha để gán giá trị cho các trường của cha. Hàm `salary()` trong `Shipper` thay cho hàm cùng tên của cha, việc này gọi là ghi đè (override). Bên trong nó, `super.salary()` gọi hàm của cha để lấy lương cơ bản, rồi cộng thêm tiền các chuyến.

Nếu cha có trường `private` thì trường đó vẫn nằm trong object con, nhưng code của con không đọc hay gán trực tiếp được. Muốn cho class con dùng thì khai là `protected`, khi đó code cùng package cũng dùng được.

## Ghi đè hàm với @Override và abstract class

Hàm `payslip()` chỉ được viết ở `Employee`, và nó gọi `salary()`. Bấm từng dòng và nhìn `this` để biết với Minh, `salary()` của class nào chạy:

```java trace
class Employee {
    int baseSalary = 5000000;

    int salary() {
        return baseSalary;
    }

    String payslip() {
        return "Lương: " + salary();
    }
}

class Shipper extends Employee {
    int trips = 120;

    @Override
    int salary() {
        return super.salary() + trips * 15000;
    }
}

void main() {
    Employee minh = new Shipper();
    IO.println(minh.payslip());
}
```

```output
Lương: 6800000
```

`new Shipper()` tạo ra một object duy nhất, chứa cả trường của cha lẫn của con. Khi đi vào `payslip()`, `this` vẫn là object `Shipper` đó, nên Java chọn `salary()` của `Shipper`. Kết quả vẫn vậy dù dòng gọi nằm trong class cha và biến có kiểu `Employee`. Đây là dynamic dispatch (chọn hàm theo object thật lúc chạy) bạn đã gặp ở bài Interface.

Nếu gõ sai tên hàm ở class con thì hàm của cha vẫn chạy mà không báo lỗi, rất khó tìm. `@Override` giúp trình biên dịch phát hiện lỗi này:

```java fails
class Employee {
    int salary() {
        return 5000000;
    }
}

class Shipper extends Employee {
    @Override
    int salery() {
        return 6800000;
    }
}

void main() {
    IO.println(new Shipper().salary());
}
```

```output
error: method does not override or implement a method from a supertype
```

Bỏ dòng `@Override` đi thì đoạn này biên dịch được, `salery()` thành một hàm mới không được gọi ở đâu, và lương in ra là 5000000.

Khi đọc code, bạn sẽ gặp thêm hai điều. Thứ nhất, class không ghi `extends` thì có cha là `Object`, class gốc của Java, nên object nào cũng có `toString()` và `equals()`. Thứ hai, nếu ai cũng thuộc một loại nhân viên cụ thể, người ta viết `abstract class Employee` với dòng `abstract int salary();` không có thân hàm. Đây là class trừu tượng (abstract class), không tạo object bằng `new` được. Class con phải tự viết `salary()`, còn `payslip()` thì vẫn dùng chung.

## Dùng composition khi cách tính lương thay đổi

Tháng sau Minh thôi giao hàng và chuyển sang làm văn phòng. Kế thừa không hợp với việc này, vì object đã tạo là `Shipper` thì không đổi sang class khác được. Phần thay đổi ở đây là cách tính lương, nên hãy để nó thành một trường của `Employee`, có kiểu là interface:

```java run
interface PayRule {
    int salary(int base);
}

record FixedPay() implements PayRule {
    @Override
    public int salary(int base) {
        return base;
    }
}

record TripPay(int trips) implements PayRule {
    @Override
    public int salary(int base) {
        return base + trips * 15000;
    }
}

class Employee {
    int baseSalary = 5000000;
    PayRule rule = new TripPay(120);
}

void main() {
    Employee minh = new Employee();
    IO.println(minh.rule.salary(minh.baseSalary));
    minh.rule = new FixedPay();
    IO.println(minh.rule.salary(minh.baseSalary));
}
```

```output
6800000
5000000
```

Khi Minh đổi việc, chỉ cần gán `rule` khác, Minh vẫn là object cũ. (`FixedPay()` để ngoặc trống vì nó không cần mang dữ liệu nào.) Giữ object khác trong một trường rồi gọi hàm của nó là composition.

Để chọn giữa hai cách, hãy thay tên hai class vào câu "class con là một loại class cha". "Người giao hàng là một loại nhân viên" thì đúng. "Giỏ hàng là một loại món hàng" thì sai. Nếu câu đó đúng và sau này vẫn đúng thì dùng `extends`. Nếu còn phân vân thì dùng composition: một trường có kiểu interface. Code Spring Boot ở chặng Web cũng chủ yếu viết theo cách này.

## Tự làm

Hoàn thành cách tính lương cho nhân viên giao hàng, có thưởng từ chuyến thứ 101. Class cha trừu tượng và phiếu lương đã có sẵn.

## Tự kiểm tra

::::deep[Biến kiểu `Employee` đang dẫn tới object `Shipper`. Gọi `salary()` thì bản nào chạy?]
Hàm của `Shipper`. Kiểu của biến quyết định bạn được gọi những hàm nào, còn object thật quyết định hàm của class nào chạy.
::::

::::deep[Vì sao constructor của `Shipper` phải gọi `super(…)`?]
Object `Shipper` chứa cả phần của `Employee`, và constructor của `Employee` gán giá trị cho phần đó. Nó cần tên và lương nên con phải truyền vào.
::::

::::deep[Vì sao không nên cho `Cart` (giỏ hàng) kế thừa một class khác chỉ để mượn vài hàm?]
Giỏ hàng sẽ có cả những hàm không hợp với nó. Muốn dùng lại hàm của class kia thì giữ object của nó trong một trường rồi gọi.
::::

## Khi phỏng vấn hỏi

:::interview[Khi nào dùng kế thừa, khi nào dùng composition?]{level=junior}
**Dùng kế thừa khi con thật sự là một loại của cha và không đổi loại, còn lại nên dùng composition.**

Kế thừa làm class con phụ thuộc chặt vào class cha, nên sửa cha thì con bị ảnh hưởng. Composition giữ phần thay đổi trong một trường kiểu interface, nên thay được cả lúc đang chạy. Ví dụ cách tính lương: nhân viên chuyển bộ phận thì chỉ cần gán cách tính khác.
:::
