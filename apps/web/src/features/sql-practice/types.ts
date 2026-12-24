import type { ResultSet } from "./compare";

// Dạng dữ liệu của bài SQL đi tới trình duyệt. Ba phần, ba mức lộ:
//   SqlExerciseView  trong HTML trang bài (ai đăng nhập cũng thấy): đề, bảng liên quan, code mẫu. Không có đáp án.
//   SqlCheck         JSON /practice/sql/data/<slug>/: kết quả đúng + gợi ý + vì sao sai của vài câu hay gặp (chỉ dấu vân tay
//                    của kết quả sai, không có câu SQL đó). Bài pro: proxy chỉ trả cho Pro.
//   SqlSolution      JSON /practice/sql/solution/<slug>/: lời giải + giải thích. Trình duyệt chỉ hỏi sau khi làm đúng
//                    hoặc sai 3 lần (luật như bài Java); bài pro: chỉ Pro.
export type Difficulty = "easy" | "medium" | "hard";
export type Access = "free" | "pro" | "pro_only";
export type Kind = "write" | "fix";

export type SqlColumn = { name: string; type: string; nullable: boolean };
export type SqlTable = { name: string; rows: number; columns: SqlColumn[] };
// Vài dòng đầu của một bảng, dạng chữ như psql in ra (NULL là null).
export type SqlSample = { columns: string[]; rows: (string | null)[][] };

export type SqlExerciseSummary = { slug: string; order: number; title: string; difficulty: Difficulty; minutes: number; access: Access; kind: Kind };
export type SqlExerciseView = SqlExerciseSummary & { prompt: string; tables: string[]; orderMatters: boolean; starter: string; hintCount: number };
export type SqlMistake = { fingerprint: string; why: string };
export type SqlCheck = { expected: ResultSet; orderMatters: boolean; hints: string[]; mistakes: SqlMistake[] };
export type SqlSolution = { solution: string; explain: string };
