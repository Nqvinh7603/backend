---
title: Kế thừa
goal: Dùng lại code của một class bằng extends, và biết lúc nào không nên dùng.
minutes: 16
---

Công ty có nhân viên văn phòng và nhân viên giao hàng. Cả hai có tên, lương cơ bản và phiếu lương giống nhau, chỉ khác là người giao hàng được cộng tiền theo chuyến. Viết hai class rời thì phần giống nhau bị chép hai lần, sửa một nơi dễ quên nơi kia.

## Nói dễ hiểu

**Kế thừa** (inheritance) là viết một class dựa trên class có sẵn: nhận lại trường và hàm của nó, rồi thêm hoặc đổi vài thứ. Class có sẵn gọi là **class cha**, class mới gọi là **class con**.

Chỉ dùng khi câu "con **là một** cha" đúng. Người giao hàng là một nhân viên, nên hợp. Giỏ hàng không phải là một món hàng, nên không hợp.

## Viết thử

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

- `extends Employee`: `Shipper` có sẵn `name`, `baseSalary` và `payslip()`.
- `super(name, baseSalary)`: gọi constructor của class cha để nó điền phần của nó.
- `@Override`: hàm `salary()` này thay cho hàm cùng tên, cùng tham số của cha.
- `super.salary()`: gọi bản của cha, rồi cộng thêm tiền chuyến.

Trường `private` của cha vẫn nằm trong object con, nhưng code của con không đụng trực tiếp được. Muốn mở cho class con thì có mức `protected`: class con và code cùng package dùng được.

## Bên trong máy

`new Shipper(…)` tạo **một** object, chứa cả trường của cha lẫn trường của con. Hàm `payslip()` chỉ có trong `Employee`. Khi nó gọi `salary()`, bản nào chạy?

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

Trong `payslip()`, `this` vẫn là object `Shipper`. Vì vậy máy chọn `salary()` của `Shipper`, dù dòng gọi nằm trong class cha và biến `minh` có kiểu `Employee`. Đây chính là dynamic dispatch ở bài Interface.

Class không ghi `extends` thì có cha là `Object`, class gốc của Java. `toString()` và `equals()` mà object nào cũng có là đến từ đó.

Nếu không ai chỉ là "nhân viên chung chung", bạn viết `abstract class Employee` với `abstract int salary();` không có thân hàm. **Class trừu tượng** (abstract class) như vậy không `new` được. Class con phải tự viết `salary()`, còn phần chung như `payslip()` vẫn dùng lại.

## Chỗ hay sai

**Tưởng đã thay hàm của cha, thật ra viết ra hàm khác.** Ở đây tên hàm bị gõ sai:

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

Nhờ `@Override`, máy báo ngay. Bỏ dòng đó thì code biên dịch được và lương ra 5000000.

**Dùng kế thừa cho thứ có thể đổi.** Tháng sau Minh chuyển vào văn phòng. Object đã tạo là `Shipper` thì mãi là `Shipper`. Cách tính lương là thứ thay đổi được, nên để nó thành một trường có kiểu interface:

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

Cách ghép này gọi là **composition**: object *có* một cách tính lương, thay vì *là* một loại nhân viên. `FixedPay()` để ngoặc trống vì nó không cần mang dữ liệu nào. Khi phân vân, hãy chọn interface cộng với một trường. Code Spring Boot bạn viết ở chặng Web cũng chủ yếu theo cách đó, ít khi cần `extends`.

## Tự làm

Hoàn thành cách tính lương cho nhân viên giao hàng, có thưởng từ chuyến thứ 101. Class cha trừu tượng và phiếu lương đã có sẵn.

## Tự kiểm tra

::::deep[Biến kiểu `Employee` đang dẫn tới object `Shipper`. Gọi `salary()` thì bản nào chạy?]
Bản của `Shipper`. Kiểu của biến quyết định được gọi hàm nào, còn object thật quyết định bản nào chạy.
::::

::::deep[Vì sao constructor của `Shipper` phải gọi `super(…)`?]
Object `Shipper` chứa cả phần của `Employee`, và phần đó do constructor của `Employee` điền. Class cha đòi tên và lương thì con phải đưa.
::::

::::deep[Vì sao không nên cho `Cart` (giỏ hàng) kế thừa một class khác chỉ để mượn vài hàm?]
Giỏ hàng sẽ nhận cả những hàm không hợp với nó. Cần mượn việc thì giữ object kia trong một trường rồi gọi.
::::

## Khi phỏng vấn hỏi

:::interview[Khi nào dùng kế thừa, khi nào dùng composition?]{level=junior}
**Dùng kế thừa khi con thật sự là một loại của cha và không đổi loại, còn lại nên dùng composition.**

Kế thừa buộc chặt con vào cha, sửa cha là con chịu ảnh hưởng. Composition giữ phần thay đổi trong một trường kiểu interface, nên thay được cả lúc đang chạy. Ví dụ cách tính lương: nhân viên chuyển bộ phận thì chỉ cần gán cách tính khác.
:::
