void main() {
    int month = Integer.parseInt(IO.readln());

    int days = switch (month) {
        case 2 -> 28;
        case 4, 6, 9, 11 -> 30;
        case 1, 3, 5, 7, 8, 10, 12 -> 31;
        default -> 0;
    };

    IO.println(days);
}
