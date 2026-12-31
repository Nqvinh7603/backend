import java.util.*;

public class Main {
  static void addItem(List<String> items, String item) {
    items = new ArrayList<>();
    items.add(item);
    System.out.println("In the method: " + items.size() + " item");
  }

  public static void main(String[] args) {
    List<String> cart = new ArrayList<>();
    addItem(cart, "Book");
    addItem(cart, "Pen");
    System.out.println("In main: " + cart);
  }
}
