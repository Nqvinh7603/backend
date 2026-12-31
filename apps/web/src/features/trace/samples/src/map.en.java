import java.util.*;

public class Main {
  public static void main(String[] args) {
    Scanner input = new Scanner(System.in);
    Map<String, Integer> counts = new HashMap<>();
    List<String> order = new ArrayList<>();
    while (input.hasNext()) {
      String word = input.next();
      if (!counts.containsKey(word)) {
        order.add(word);
      }
      counts.put(word, counts.getOrDefault(word, 0) + 1);
    }
    for (String word : order) {
      System.out.println(word + ": " + counts.get(word));
    }
  }
}
