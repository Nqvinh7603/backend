public class Main {
  static void swap(int[] array, int i, int j) {
    int temp = array[i];
    array[i] = array[j];
    array[j] = temp;
  }

  public static void main(String[] args) {
    int[] numbers = {5, 2, 8, 1};
    for (int i = 0; i < numbers.length - 1; i++) {
      int smallest = i;
      for (int j = i + 1; j < numbers.length; j++) {
        if (numbers[j] < numbers[smallest]) {
          smallest = j;
        }
      }
      swap(numbers, i, smallest);
    }
    System.out.println(java.util.Arrays.toString(numbers));
  }
}
