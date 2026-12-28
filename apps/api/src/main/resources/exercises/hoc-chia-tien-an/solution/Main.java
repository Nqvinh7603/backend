void main() {
    int total = Integer.parseInt(IO.readln());
    int people = Integer.parseInt(IO.readln());
    int each = total / people;
    int left = total % people;
    IO.println(each + " x " + people + " + " + left + " = " + total);
}
