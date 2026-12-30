public class Main {
  static class Student {
    String name;
    int score;

    Student(String name, int score) {
      this.name = name;
      this.score = score;
    }
  }

  public static void main(String[] args) {
    Student ann = new Student("Ann", 7);
    Student copy = ann;
    copy.score = 10;
    System.out.println(ann.score);

    Student ben = new Student("Ann", 7);
    System.out.println(ann == ben);
  }
}
