void main() {
    int price = Integer.parseInt(IO.readln());
    int age = Integer.parseInt(IO.readln());

    int fare = price;
    if (age < 6) {
        fare = 0;
    } else if (age <= 15 || age >= 60) {
        fare = price / 2;
    }

    IO.println(fare);
}
