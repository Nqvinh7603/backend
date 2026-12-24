import type { Locale } from "@/lib/i18n";
import type { Wanted } from "./schedule";
import { productNamed } from "./skills";

// 16 tin backend Java đang mở, đọc từng tin ngày 24/12/2026 (13 tin VietnamWorks, 3 tin CareerViet; 12 công ty). Đếm bằng readJd trên
// chữ gốc rồi soi lại tay: count là số tin có ghi kỹ năng đó, mỗi tin một lần. Đọc lại thì thay cả khối này, không cộng dồn.

// brands: trong số tin đó, bao nhiêu tin gọi đích danh. id: mã ở skills.ts.
export type AdSkill = { id: string; name: Record<Locale, string>; count: number; brands?: readonly [name: string, count: number][] };

const same = (name: string): Record<Locale, string> => ({ vi: name, en: name });

export const OPEN_ADS: { total: number; read: string; skills: readonly AdSkill[] } = {
  total: 16,
  read: "2026-12-24",
  skills: [
    { id: "sql", name: same("SQL, database"), count: 15, brands: [["Oracle", 11], ["PostgreSQL", 9], ["MySQL", 5]] },
    { id: "spring-boot", name: same("Spring"), count: 13, brands: [["Spring Boot", 11]] },
    { id: "messaging", name: same("Message queue"), count: 11, brands: [["Kafka", 9], ["RabbitMQ", 7]] },
    { id: "rest", name: same("API"), count: 10 },
    { id: "cicd", name: same("CI/CD"), count: 10 },
    { id: "docker", name: same("Docker"), count: 9 },
    { id: "concurrency", name: { vi: "Bất đồng bộ, đa luồng", en: "Async, concurrency" }, count: 8 },
    { id: "security", name: { vi: "Bảo mật", en: "Security" }, count: 8 },
    { id: "redis", name: same("Redis, cache"), count: 7 },
    { id: "nosql", name: same("MongoDB"), count: 7 },
    { id: "git", name: same("Git"), count: 7 },
    { id: "kubernetes", name: same("Kubernetes"), count: 7 },
    { id: "testing", name: same("Unit test"), count: 7 },
    { id: "ai", name: { vi: "Làm việc với AI", en: "Working with AI" }, count: 7 },
    { id: "microservices", name: same("Microservices"), count: 5 },
    { id: "jpa", name: same("JPA, Hibernate"), count: 3 },
    { id: "jvm", name: same("JVM"), count: 1 },
    { id: "dsa", name: { vi: "Giải thuật", en: "Algorithms" }, count: 0 },
  ],
};

// Lịch ôn theo các tin này: Java core và thứ ít nhất nửa số tin ghi là bắt buộc, thứ hơn một phần tư ghi là ưu tiên, còn lại bỏ. Sản phẩm
// ít nhất nửa số tin gọi đích danh thì tính như JD có gọi tên.
export function openAdsWanted({ total, skills }: Pick<typeof OPEN_ADS, "total" | "skills"> = OPEN_ADS): Wanted[] {
  const isCommon = (count: number) => count >= total / 2;
  const counted = skills
    .filter((skill) => skill.count > total / 4)
    .map(({ id, count, brands = [] }): Wanted => {
      const named = brands.filter(([, own]) => isCommon(own)).map(([name]) => name);
      return { id, strength: isCommon(count) ? "must" : "plus", product: productNamed(id, named) };
    });
  return [{ id: "java", strength: "must" }, ...counted];
}
