---
title: "Lập trình hướng đối tượng: class, object, constructor, static và access modifier"
description: "Class và object, constructor và this, static, package và import, access modifier, kèm bài tập class Student và Lab 04 về đóng gói và quyền truy cập giữa các package."
date: 2026-11-17
area: oop-design
level: junior
kind: concept
series: backend-fundamentals
tags: [class-object, constructor, static, package, access-modifier]
---

> Cụm bài **Lập trình hướng đối tượng**: **1. Class, object, access modifier** · [2. Bất biến, equals/hashCode, final](/posts/bat-bien-equals-hashcode-va-final) · [3. Kế thừa, đóng gói, đa hình](/posts/ke-thua-dong-goi-va-da-hinh) · [4. Abstract class, interface](/posts/abstract-class-va-interface) · [5. Wrapper, BigDecimal, String](/posts/wrapper-bigdecimal-va-string)

Backend thật có hàng trăm khái niệm nghiệp vụ (đơn hàng, khách hàng, thanh toán...); dữ liệu và logic rải rác thì sửa một chỗ hỏng ba chỗ. **Lập trình hướng đối tượng (OOP)** gom dữ liệu và hành vi liên quan vào một object và đặt ranh giới rõ giữa các phần. Bài này là phần nền: class, object, constructor, `static`, package và access modifier; chỉ cần biết cú pháp ở [Java cơ bản](/posts/java-co-ban).

:::summary
- Class là khuôn, object là một instance đúc từ khuôn, có trạng thái, hành vi và định danh riêng.
- Constructor trùng tên class, không có kiểu trả về; viết bất kỳ constructor nào là mất default constructor.
- Constructor phải làm object hợp lệ ngay khi sinh ra (kiểm tra invariant).
- `static` thuộc về class: một bản dùng chung, không có `this`.
- Bốn mức truy cập: `private` < default (package) < `protected` < `public`. Bắt đầu từ `private`.
- Bẫy số 1: `protected` mở cho cả package, không chỉ lớp con. Bẫy số 2: static mutable state là biến toàn cục trá hình.

**Hình dung:** class là khuôn bánh, object là từng cái bánh; access modifier là cửa phòng: khoá (`private`), mở cho người trong nhà (package), cho con cháu (`protected`) hay cho mọi người (`public`).
:::

::::sheet
### Class và object
**Class** là khuôn (field + method), **object** là một instance đúc từ khuôn bằng `new`. Mỗi object có trạng thái, hành vi và định danh riêng.

| Thành phần | Trong code | Ví dụ |
| --- | --- | --- |
| Trạng thái | field | tên, tuổi |
| Hành vi | method | ăn, kêu |
| Định danh | tham chiếu | hai con chó cùng tên vẫn khác |

### Constructor làm object hợp lệ
**Constructor** trùng tên class, không có kiểu trả về, chỉ chạy qua `new`. Nó kiểm tra **invariant** (ràng buộc luôn đúng, ví dụ tuổi ≥ 0) ngay lúc sinh ra.

```java
Animal(String name) {
    this(name, 0);       // constructor chaining
}
Animal(String name, int age) {
    if (age < 0) throw new IllegalArgumentException();
    this.name = name;    // this.name là field
    this.age = age;
}
```

### static thuộc về class
Thành viên **`static`** chỉ có một bản dùng chung cho mọi instance và không có `this`. Dùng khi giá trị không phụ thuộc trạng thái từng object.

```mermaid
flowchart TD
  C["class Animal: static count = 3"]
  A1["dog1: Mực"] -.->|chung| C
  A2["dog2: Vàng"] -.->|chung| C
  A3["dog3: Đốm"] -.->|chung| C
```

### Package và import
**Package** nhóm class liên quan và tạo namespace, nên `java.util.Date` và `java.sql.Date` không đụng nhau. Class ở package khác phải `import`.

- Tên chữ thường, tên miền đảo ngược: `com.company.module`
- Thư mục phải khớp tên package
- `java.lang` luôn được import sẵn
- Chia theo tính năng thường dễ bảo trì hơn theo tầng

### Bốn mức truy cập
Bắt đầu từ **`private`** và chỉ mở khi thật cần, vì thứ đã `public` thành hợp đồng với bên ngoài.

| Modifier | Ai thấy được |
| --- | --- |
| `private` | chỉ trong class |
| default | cùng package |
| `protected` | cùng package + lớp con |
| `public` | mọi nơi |

### Ghi nhớ
- Viết bất kỳ constructor nào là mất default constructor.
- `static` mutable là biến toàn cục trá hình.
- Class top-level chỉ được `public` hoặc default.
- Constructor gọi setter chỉ an toàn khi class `final`.
### Điểm phỏng vấn
- Class khác object thế nào? → Class là khuôn, object là instance tạo bằng `new`.
- Vì sao `main` là static? → JVM gọi nó khi chưa có object nào.
- Static mutable state trong Spring hại gì? → Race condition, khó test, rò bộ nhớ.
### Lỗi thường gặp
- Viết `void Animal()` tưởng constructor, thực ra là method thường.
- Nghĩ `protected` chỉ mở cho lớp con: nó mở cả package.
- Quên constructor không tham số mà JPA, Jackson cần.
::::

Các phần sau của cụm: object bất biến, `equals`/`hashCode` và `final` ở [phần 2](/posts/bat-bien-equals-hashcode-va-final); kế thừa, đóng gói, đa hình ở [phần 3](/posts/ke-thua-dong-goi-va-da-hinh); trừu tượng và thứ tự khởi tạo ở [phần 4](/posts/abstract-class-va-interface); wrapper, `BigDecimal`, `String` ở [phần 5](/posts/wrapper-bigdecimal-va-string).

## 1. Object và class

**Ý chính:** class là bản thiết kế (field + method), object là một thực thể cụ thể tạo từ class bằng `new`. Mỗi object là một **instance** của class.

Object có ba thứ:

- **Trạng thái (state)**: field. Ví dụ con vật có tên, tuổi, cân nặng.
- **Hành vi (behavior)**: method. Ví dụ con vật biết ăn, kêu, ngủ.
- **Định danh (identity)**: hai con chó cùng tên, cùng tuổi vẫn là hai object khác nhau. Slide không nhắc ý này, nhưng đây chính là lý do `==` khác `equals`.

Một khuôn bánh đúc ra hàng triệu cái bánh; một class tạo ra bao nhiêu object cũng được.

```java
class Animal {
    String name;          // field: trạng thái
    int age;

    void eat() {          // method: hành vi
        System.out.println(name + " đang ăn");
    }
}
```

Slide viết "mọi thứ trong Java đều nằm trong class". Chính xác hơn: mọi code nằm trong một **kiểu** (type): class, interface, enum, record. Từ Java 25, compact source file cho viết `void main()` không cần khai báo class, nhưng compiler vẫn ngầm tạo một class.

### Constructor

**Ý chính:** constructor là "hàm" đặc biệt chỉ để khởi tạo object: trùng tên class, không có kiểu trả về, chỉ chạy qua `new`. Việc của nó là làm object hợp lệ ngay từ khi sinh ra.

- Không có kiểu trả về, kể cả `void`. Viết `void Animal()` là ra một method thường, không phải constructor, bug khá khó thấy.
- Chỉ được gọi qua `new`, hoặc `this(...)`/`super(...)` từ constructor khác.

```java
class Animal {
    private final String name;
    private int age;

    Animal(String name) {             // overload constructor
        this(name, 0);                // gọi constructor khác: constructor chaining
    }

    Animal(String name, int age) {
        if (age < 0) throw new IllegalArgumentException("age must be >= 0");
        this.name = name;             // this.name là field, name là tham số
        this.age = age;
    }

    void showInfo() {
        System.out.printf("Tên: %s - Tuổi: %d%n", name, age);
    }
}

Animal dog = new Animal("Mực", 2);    // khai báo + tạo
Animal cat;                           // chỉ khai báo, cat chưa trỏ vào đâu
cat = new Animal("Mướp");             // tạo sau
dog.showInfo();                       // truy cập qua dấu chấm
```

- `this` phân biệt field với tham số trùng tên.
- Một class có thể có nhiều constructor khác danh sách tham số. Constructor gọi constructor khác qua `this(...)` gọi là **constructor chaining**: kiểm tra dữ liệu chỉ viết một chỗ.
- **Không viết constructor nào** thì compiler tự thêm *default constructor* không tham số. Viết một constructor bất kỳ là nó biến mất, lỗi hay gặp khi JPA, Jackson cần constructor không tham số.
- **Invariant** là ràng buộc luôn phải đúng (ví dụ tuổi ≥ 0). Constructor kiểm tra nó, đừng để object nửa vời rồi trông chờ ai đó gọi setter cho đủ.

`new` làm theo thứ tự: cấp phát vùng nhớ trên heap (vùng nhớ chứa object), gán giá trị mặc định cho field, chạy khối khởi tạo và `super(...)`, chạy thân constructor, rồi trả về tham chiếu.

## 2. `static`: thuộc về class, không thuộc về object

**Ý chính:** thành viên `static` chỉ có một bản, dùng chung cho mọi instance, và không có `this`. Dùng khi giá trị hay hành vi không phụ thuộc trạng thái của từng object.

```mermaid
flowchart TB
  C["class Animal<br/>static int count = 3"]
  A1["dog1<br/>name=Mực"]
  A2["dog2<br/>name=Vàng"]
  A3["dog3<br/>name=Đốm"]
  A1 -. chung .-> C
  A2 -. chung .-> C
  A3 -. chung .-> C
```

- Biến static truy cập qua `ClassName.variable`; method static gọi qua `ClassName.method()`.
- Method static không truy cập được field của instance.
- Thành viên static cũng có access modifier như mọi thành viên khác.

Slide tăng `Animal.count++` ở bên ngoài sau mỗi lần `new`: dễ quên và lộ chi tiết nội bộ. Nên để class tự đếm trong constructor:

```java
class Animal {
    private static int count = 0;
    private final String name;

    Animal(String name) {
        this.name = name;
        count++;                      // chưa thread-safe; xem phần senior bên dưới
    }

    static int count() { return count; }
}
```

:::tradeoff[Thành viên static hay thành viên instance]{level=junior}
**Câu hỏi quyết định:** *giá trị hoặc hành vi này có phụ thuộc trạng thái của từng object không?*

- `name`, `age` khác nhau theo từng con vật, nên là field của instance.
- Hàm tiện ích không trạng thái (`Math.max`, `List.of`, `Integer.parseInt`), hằng số (`static final`), factory method (method tạo object thay cho `new`, ví dụ `Order.create(...)`) nên là static.
:::

Slide lấy ví dụ `static double chuVi(Circle c)` nhận vào một hình tròn. Chạy được, nhưng hướng đối tượng hơn là để hình tròn tự tính: `circle.perimeter()`, đúng ý đóng gói ở [phần 3](/posts/ke-thua-dong-goi-va-da-hinh). Và dùng `Math.PI` thay cho `3.14`.

:::pitfall[Trạng thái static có thể thay đổi thực chất là biến toàn cục]{level=mid}
Trạng thái static có thể thay đổi (`static Map cache`) là biến toàn cục: khó test (không mock được, dữ liệu rò giữa các test), không thread-safe, và rò bộ nhớ nếu cứ lớn dần. Trong Spring, để container quản lý singleton bean thay vì dùng static.
:::

## 3. Package và import

**Ý chính:** package là thư mục nhóm các class liên quan và tạo **namespace** (không gian tên), để hai class cùng tên ở hai package không đụng nhau (`java.util.Date` và `java.sql.Date`). Dùng class ở package khác thì phải `import`.

```java
// File: src/main/java/com/vinhnq/shape/Circle.java
package com.vinhnq.shape;

public class Circle { ... }
```

```java
// File ở package khác
package com.vinhnq.app;

import com.vinhnq.shape.Circle;       // import một class
import java.util.*;                   // import cả package (không gồm package con)

public class App {
    Circle c = new Circle(2);
}
```

- Class cùng package dùng lẫn nhau không cần import. `java.lang` (`String`, `Math`...) luôn được import sẵn.
- Tên package: chữ thường, tên miền đảo ngược (`com.company.project.module`). Slide dùng `Shape` viết hoa, sai quy ước.

::::deep[Quy tắc file và `import static`]
- Lệnh `package` phải là lệnh đầu tiên của file (chỉ comment được đứng trước). Mỗi file thuộc đúng một package.
- Thư mục phải khớp tên package: `com.vinhnq.shape.Circle` nằm ở `.../com/vinhnq/shape/Circle.java`. Compiler và IDE dựa vào quy ước này để tìm class.
- `import static` nhập thành viên static để gọi không cần tên class: `import static java.lang.Math.PI;` rồi viết `PI * r * r`. Hợp với hằng và assertion trong test (`assertThat(...)`); lạm dụng thì người đọc không biết method đến từ đâu.
::::

:::tradeoff[Chia package theo tính năng hay theo tầng]{level=mid}
Cách chia package thể hiện kiến trúc. Chia theo tính năng (`order`, `payment`) thường dễ bảo trì hơn chia theo tầng (`controller`, `service`, `repository`), vì nhiều class được để ở mức package-private.
:::

## 4. Access modifier

**Ý chính:** access modifier quy định ai thấy được một field, method, constructor. Bắt đầu từ mức hẹp nhất (`private`) và chỉ mở khi thật cần, vì thứ gì đã `public` là thành hợp đồng với bên ngoài.

| Modifier | Trong class | Cùng package | Subclass ở package khác | Mọi nơi |
| --- | --- | --- | --- | --- |
| `private` | ✓ | | | |
| *(default, package-private)* | ✓ | ✓ | | |
| `protected` | ✓ | ✓ | ✓ | |
| `public` | ✓ | ✓ | ✓ | ✓ |

- Class top-level chỉ được là `public` hoặc default; nested class (class lồng trong class khác) dùng được cả bốn.
- Method `private` chỉ gọi được từ trong class khai báo nó. (Slide về method ghi "class định nghĩa *thuộc tính*", lỗi chép từ slide về thuộc tính.)
- Đổi thứ đã `public` là phải lo tương thích ngược.
- Từ Java 9, module system (`module-info.java`) thêm một tầng: package `public` mà không được `exports` thì module khác vẫn không dùng được.

:::pitfall[`protected` còn mở quyền truy cập cho cả package]{level=junior}
`protected` cho truy cập từ cùng package, không chỉ từ lớp con. Nhiều người không để ý.
:::

## Bài tập

Đề đã viết lại ngắn gọn. Code đã chạy thử trên JDK 21.

### 1. Class `Circle`: bán kính, chu vi, diện tích

```java
public final class Circle {
    private final double radius;

    public Circle(double radius) {
        if (radius < 0) throw new IllegalArgumentException("radius must be >= 0");
        this.radius = radius;
    }

    public double perimeter() { return 2 * Math.PI * radius; }
    public double area() { return Math.PI * radius * radius; }

    public static void main(String[] args) {
        Circle c = new Circle(5.5);
        System.out.printf("Chu vi: %.2f, diện tích: %.2f%n", c.perimeter(), c.area()); // 34.56, 95.03
    }
}
```

Hành vi nằm trong object (đóng gói), object bất biến, dữ liệu kiểm tra ngay trong constructor.

### 2. Class `Student`

Yêu cầu: sinh viên có họ tên, địa chỉ, email, số điện thoại, mã sinh viên (gồm chữ và số); có các hành động đi học, làm bài tập, nộp học phí, làm bài kiểm tra, in thông tin; có constructor có và không có tham số, getter và setter; tạo vài sinh viên rồi gọi các hành động.

::::deep[Lời giải Bài 2: class Student]
```java
public class Student {
    private static final Pattern CODE = Pattern.compile("[A-Z]\\d{2}[A-Z]{4}\\d{3}");   // ví dụ B22DCCN175
    private static final Pattern EMAIL = Pattern.compile("^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$");

    private String code;
    private String fullName;
    private String address;
    private String email;
    private String phone;
    private boolean tuitionPaid;

    public Student() { }    // đề yêu cầu có; framework như Jackson/JPA cũng cần constructor này

    public Student(String code, String fullName, String address, String email, String phone) {
        setCode(code);
        setFullName(fullName);
        this.address = address;
        setEmail(email);
        this.phone = phone;
    }

    public void attendClass(String subject) { System.out.println(fullName + " đi học môn " + subject); }
    public void doHomework(String title)    { System.out.println(fullName + " làm bài: " + title); }
    public void takeExam(String subject)    { System.out.println(fullName + " kiểm tra môn " + subject); }

    public void payTuition(BigDecimal amount) {
        if (amount.signum() <= 0) throw new IllegalArgumentException("Số tiền phải > 0");
        tuitionPaid = true;
        System.out.println(fullName + " đã nộp " + amount);
    }

    public String getCode() { return code; }
    public void setCode(String code) {
        if (code == null || !CODE.matcher(code).matches())
            throw new IllegalArgumentException("Mã sinh viên không hợp lệ: " + code);
        this.code = code;
    }
    public String getFullName() { return fullName; }
    public void setFullName(String fullName) {
        if (fullName == null || fullName.isBlank()) throw new IllegalArgumentException("Thiếu họ tên");
        this.fullName = fullName.strip();
    }
    public String getEmail() { return email; }
    public void setEmail(String email) {
        if (email == null || !EMAIL.matcher(email).matches())
            throw new IllegalArgumentException("Email không hợp lệ: " + email);
        this.email = email;
    }
    public String getAddress() { return address; }
    public void setAddress(String address) { this.address = address; }
    public String getPhone() { return phone; }
    public void setPhone(String phone) { this.phone = phone; }
    public boolean isTuitionPaid() { return tuitionPaid; }   // không có setter: chỉ đổi qua payTuition

    @Override public String toString() {
        return "Student[%s, %s, %s, %s, %s, đã nộp học phí=%b]"
                .formatted(code, fullName, address, email, phone, tuitionPaid);
    }

    public static void main(String[] args) {
        Student s = new Student("B22DCCN175", "Nguyễn Văn A", "Hà Nội", "a@example.com", "0900000000");
        s.attendClass("Java");
        s.doHomework("OOP");
        s.payTuition(new BigDecimal("15000000"));
        s.takeExam("Java");
        System.out.println(s);
    }
}
```

Đề bắt có setter cho mọi field, nhưng mình vẫn đặt kiểm tra dữ liệu trong setter. `tuitionPaid` không cho đặt từ ngoài, vì trạng thái đó chỉ đổi qua hành vi `payTuition`. Đó là đóng gói thật sự, không chỉ là getter/setter.
::::

### 3. Lab 04: class `Employee` đóng gói trong package `model`

**Đề (diễn giải):** tạo package `lab04` với hai package con: `model` chứa class `Employee`, package còn lại chứa `main`. `Employee` có các field `private`: tên, tuổi, phòng ban, lương, công ty; một constructor nhận 4 tham số (không có công ty), getter/setter, một method in thông tin và một method tăng lương 15% khi đầu vào hợp lệ. Trong `main`, tạo hai nhân viên, in thông tin, tăng lương rồi in lại. Kèm bài thử access modifier: từ một package khác, truy cập lần lượt field `private`, default, `protected`, `public` để xem dòng nào biên dịch được.

Kết quả bài thử access modifier, từ class `Main` ở package `lab04.app` (khác package, không phải lớp con) truy cập field của một `Employee` khai báo đủ bốn mức:

| Field | Biên dịch được? | Thông báo của `javac` |
| --- | --- | --- |
| `private String name` | Không | `name has private access in Employee` |
| `int age` (default) | Không | `age is not public in Employee; cannot be accessed from outside package` |
| `protected String department` | Không | `department has protected access in Employee` |
| `public double salary` | Có | |

::::deep[Lời giải Lab 04: Employee, Main và output]
Hai file, biên dịch bằng `javac -d out $(find src -name '*.java')` rồi chạy `java -cp out lab04.app.Main`.

```java
// src/lab04/model/Employee.java
package lab04.model;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.Objects;

public final class Employee {
    public static final String DEFAULT_COMPANY = "ABC Corporation";
    private static final BigDecimal HUNDRED = BigDecimal.valueOf(100);

    private String name;
    private int age;
    private String department;
    private BigDecimal salary;
    private String company;

    public Employee(String name, int age, String department, BigDecimal salary) {
        this(name, age, department, salary, DEFAULT_COMPANY);
    }

    public Employee(String name, int age, String department, BigDecimal salary, String company) {
        setName(name);
        setAge(age);
        setDepartment(department);
        if (salary == null || salary.signum() < 0) throw new IllegalArgumentException("salary must be >= 0");
        this.salary = salary;
        setCompany(company);
    }

    /** Tăng lương theo phần trăm, ví dụ raiseSalary(15) là +15%. */
    public void raiseSalary(double percent) {
        if (percent <= 0) throw new IllegalArgumentException("percent must be > 0, got " + percent);
        BigDecimal factor = BigDecimal.ONE.add(BigDecimal.valueOf(percent).divide(HUNDRED));
        salary = salary.multiply(factor).setScale(2, RoundingMode.HALF_UP);
    }

    public void showInfo() {
        System.out.printf("Name: %s%nAge: %d%nDepartment: %s%nSalary: %s%nCompany: %s%n-------------------------%n",
                name, age, department, salary.toPlainString(), company);
    }

    public String getName() { return name; }
    public void setName(String name) {
        if (name == null || name.isBlank()) throw new IllegalArgumentException("name is required");
        this.name = name.strip();
    }
    public int getAge() { return age; }
    public void setAge(int age) {
        if (age < 18 || age > 70) throw new IllegalArgumentException("age out of range: " + age);
        this.age = age;
    }
    public String getDepartment() { return department; }
    public void setDepartment(String department) { this.department = Objects.requireNonNull(department, "department"); }
    public BigDecimal getSalary() { return salary; }   // không có setSalary: lương chỉ đổi qua raiseSalary
    public String getCompany() { return company; }
    public void setCompany(String company) { this.company = Objects.requireNonNull(company, "company"); }
}
```

```java
// src/lab04/app/Main.java
package lab04.app;

import java.math.BigDecimal;
import java.util.List;
import lab04.model.Employee;

public class Main {
    public static void main(String[] args) {
        List<Employee> staff = List.of(
                new Employee("Lan", 25, "Sales", new BigDecimal("8000")),
                new Employee("Minh", 30, "IT", new BigDecimal("10000")));

        System.out.println("== BEFORE RAISE ==");
        staff.forEach(Employee::showInfo);

        staff.forEach(e -> e.raiseSalary(15));

        System.out.println("== AFTER RAISE ==");
        staff.forEach(Employee::showInfo);

        try {
            staff.get(0).raiseSalary(-5);
        } catch (IllegalArgumentException ex) {
            System.out.println("Rejected: " + ex.getMessage());
        }
        // staff.get(0).name;     // lỗi biên dịch: name has private access in lab04.model.Employee
        // staff.get(0).salary;   // lỗi biên dịch tương tự
    }
}
```

```text
== BEFORE RAISE ==
Name: Lan
Age: 25
Department: Sales
Salary: 8000
Company: ABC Corporation
-------------------------
Name: Minh
Age: 30
Department: IT
Salary: 10000
Company: ABC Corporation
-------------------------
== AFTER RAISE ==
Name: Lan
...
Salary: 9200.00
...
Name: Minh
...
Salary: 11500.00
...
Rejected: percent must be > 0, got -5.0
```

Vì sao viết vậy:

- **Constructor chaining cho công ty mặc định:** đề cho constructor 4 tham số nhưng class có 5 field, output mẫu cho mọi người ở "ABC Corporation". Constructor 4 tham số gọi `this(..., DEFAULT_COMPANY)`. Nếu giá trị **luôn** giống nhau cho mọi object thì nên là hằng `static final`; ở đây công ty có thể khác sau này, nên vẫn là field instance có giá trị mặc định.
- **Đổi tên tham số:** đề đặt `raiseSalary(double amount)` nhưng lại "tăng 15%", tên nói một đằng, hành vi một nẻo. Mình đổi thành `raiseSalary(double percent)` và gọi với `15`. Tên tham số là một phần của API.
- **Đầu vào sai thì ném lỗi:** `IllegalArgumentException` thay vì lặng lẽ bỏ qua, người gọi biết ngay.
- **Không có `setSalary`:** lương chỉ đổi qua `raiseSalary`, đó mới là đóng gói (xem [phần 3](/posts/ke-thua-dong-goi-va-da-hinh)). Tiền dùng `BigDecimal`, làm tròn 2 chữ số.
- **Constructor gọi setter để dùng chung kiểm tra:** chỉ an toàn vì class là `final`. Nếu lớp con override được setter, constructor sẽ gọi bản của lớp con khi lớp con chưa khởi tạo xong (xem [phần 4](/posts/abstract-class-va-interface)).
::::

:::pitfall[`protected` ở package khác chỉ dùng được qua tham chiếu kiểu lớp con]{level=mid}
Lớp con ở package khác đọc được field `protected` của lớp cha qua `this` (hoặc biến có kiểu chính lớp con), nhưng **không** qua biến kiểu lớp cha:

```java
package test;
class Sub extends model.Emp {
    void f(model.Emp other) {
        System.out.println(this.department);   // OK
        System.out.println(other.department);  // lỗi: department has protected access in Emp
    }
}
```

Lý do: `protected` cho lớp con quyền với phần "của chính nó" trong cây kế thừa, không phải quyền đọc mọi object của lớp cha. Trong cùng package thì không có giới hạn này, vì `protected` bao gồm quyền package.
:::

::::deep[Một senior sẽ sửa thêm gì ở Lab 04]
- Tuổi nên tính từ `LocalDate birthDate`: lưu số tuổi thì sang năm là sai.
- Công ty nên là tham chiếu tới entity `Company`, không phải chuỗi.
- Tăng lương là nghiệp vụ cần audit (ai duyệt, khi nào, mức cũ và mới): thuộc về một service và lưu lịch sử, không chỉ ghi đè một field.
- `showInfo()` in thẳng ra console nên đổi thành `toString()` hoặc trả về DTO để test được.
::::

## Ghi nhớ

- Phân biệt được class, object, instance, và giải thích vì sao định danh làm `==` khác `equals`.
- Biết khi nào default constructor biến mất và vì sao JPA/Jackson cần constructor không tham số.
- Giải thích được khi nào nên dùng `static` và vì sao static mutable state nguy hiểm trong Spring.
- Vẽ lại được bảng bốn access modifier, và nói được hai bẫy của `protected` (mở cả package; ở package khác chỉ qua tham chiếu kiểu lớp con).
- Biết vì sao constructor gọi setter chỉ an toàn khi class là `final`.

## Câu hỏi phỏng vấn

### Junior

:::interview[Class và object khác nhau thế nào?]{level=junior}
**Class là bản thiết kế, object là một instance cụ thể tạo từ class bằng `new`.**

Class định nghĩa field và method. Object có trạng thái riêng nằm trên heap. Một class tạo ra được nhiều object.
:::

:::interview[Constructor khác method thường ở những điểm nào? Default constructor xuất hiện khi nào?]{level=junior}
**Constructor trùng tên class, không có kiểu trả về, chỉ chạy khi tạo object. Default constructor chỉ được sinh khi class không khai báo constructor nào.**

Đã viết một constructor có tham số mà vẫn cần constructor không tham số thì phải tự viết thêm.
:::

:::interview[Bốn access modifier trong Java là gì?]{level=junior}
**`private` (trong class), default/package-private (cùng package), `protected` (cùng package và lớp con), `public` (mọi nơi).**

Class top-level chỉ được là `public` hoặc default.
:::

:::interview[Method static gọi trực tiếp được method instance không? Vì sao `main` là static?]{level=junior}
**Không: method static không gắn với object nên không có `this`; muốn gọi method instance phải có object (`new App().run()`). `main` là static vì JVM gọi nó khi chưa có object nào.**

Chiều ngược lại thoải mái: method instance gọi method static bình thường. Biến static chỉ có một bản cho cả class, khởi tạo một lần khi class được nạp.
:::

:::interview[Ngoài `new`, còn cách nào tạo object? Class `Object` có những method nào?]{level=junior}
**Ngoài `new` còn có reflection (`Constructor.newInstance`), `clone()`, deserialization, và gián tiếp qua static factory (`List.of`, `valueOf`) hay builder (bên trong vẫn là `new`).**

`clone()` và deserialization tạo object mà **không** chạy constructor của class đó, nên dễ bỏ qua validate. Spring tạo bean bằng reflection.

Method của `Object`: `equals`, `hashCode`, `toString`, `getClass`, `clone` (protected), `finalize` (protected, deprecated), `wait` (ba bản), `notify`, `notifyAll`. Hay override nhất là `equals`/`hashCode`/`toString`; `getClass`, `wait`, `notify`, `notifyAll` là `final`.
:::

### Mid

:::interview[`protected` cho phép truy cập từ đâu? Lớp con ở package khác đọc field `protected` qua một biến kiểu lớp cha được không?]{level=mid}
**`protected` = quyền package-private cộng lớp con ở package khác. Qua biến kiểu lớp cha thì không được.**

- Trong cùng package, mọi class đều đọc được như mức default.
- Lớp con ở package khác chỉ truy cập qua `this` hoặc tham chiếu có kiểu chính lớp con; qua `Parent other` là lỗi `has protected access`.
- Vì mở cả package, `protected` rộng hơn nhiều người nghĩ; thường để field `private` và chỉ mở method `protected` cho lớp con.
:::

### Senior

:::interview[Static mutable state gây ra vấn đề gì trong một ứng dụng Spring?]{level=senior}
**Đó là trạng thái toàn cục dùng chung giữa mọi request và thread, nên dễ race condition, khó test và rò bộ nhớ.**

- Dữ liệu rò từ test này sang test khác, không mock được.
- Map cứ lớn dần gây rò bộ nhớ; trong môi trường nhiều classloader có thể không giải phóng được.
- Thay bằng bean singleton do container quản lý, cache có giới hạn (Caffeine), hoặc kho ngoài như Redis, database.
:::

:::interview[Một constructor gọi được cả `this(...)` và `super(...)` không?]{level=junior}
**Không; mỗi constructor chỉ gọi được một trong hai, và lời gọi đó là "lời gọi constructor tường minh" duy nhất của nó.**

Lý do: chuỗi khởi tạo phải đi đúng một đường lên tới `Object`. Constructor gọi `this(...)` giao việc gọi `super(...)` cho constructor được gọi; nếu được gọi cả hai, phần lớp cha sẽ bị khởi tạo hai lần. Không viết gì thì compiler chèn `super()` không tham số. Trước Java 25, lời gọi này phải là lệnh đầu tiên; từ Java 25 (JEP 513) được đặt lệnh kiểm tra tham số phía trước, miễn là không đụng tới `this`, xem [kế thừa](/posts/ke-thua-dong-goi-va-da-hinh).
:::

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu dùng khi phỏng vấn |
| --- | --- | --- | --- |
| instance | /ˈɪnstəns/ | thể hiện cụ thể của một class | "Each instance has its own copy of the instance fields." |
| constructor chaining | /kənˈstrʌktər ˈtʃeɪnɪŋ/ | constructor gọi lẫn nhau qua this()/super() | "Constructor chaining keeps validation in one place." |
| invariant | /ɪnˈveriənt/ | ràng buộc luôn đúng | "The constructor enforces the invariant that the denominator is never zero." |
| access modifier | /ˈækses ˈmɑːdɪfaɪər/ | phạm vi truy cập | "I start with the most restrictive access modifier and widen it only when needed." |
| package-private | | phạm vi trong package | "Package-private classes keep implementation details out of the public API." |
| namespace | /ˈneɪmspeɪs/ | không gian tên | "Packages give each class a namespace, so two classes can share a simple name." |
| static member | /ˈstætɪk ˈmembər/ | thành viên thuộc về class | "A static member is shared by all instances and has no `this`." |
| default constructor | /dɪˈfɔːlt kənˈstrʌktər/ | constructor mặc định do compiler sinh | "Once you declare any constructor, the default constructor disappears." |

---

Ghi chép dựa trên khoá Fundamentals of Backend (Ronin Engineer) và tài liệu Java Core của Hỏi Dân IT, cộng thêm kiến thức tự tìm hiểu, viết lại theo cách hiểu của mình. Sách tham khảo của slide: Y. Daniel Liang, *Introduction to Java Programming and Data Structures* (bản 11), nhiều sơ đồ trong slide lấy từ sách này.
