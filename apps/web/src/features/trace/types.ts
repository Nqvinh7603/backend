// "Chạy từng dòng" cho code của người học. Dạng dữ liệu trên dây (Wire*) là thứ tracer in ra trong sandbox
// (apps/api/src/main/java/com/vinhnq/tracer/Probe.java): mỗi bước chỉ ghi phần đổi. replay.ts dựng lại trạng thái đầy đủ.

// Giá trị: chữ đã định dạng sẵn (số, "chuỗi", 'c', true, tên enum), số nguyên là id của một object trong heap, hoặc null.
export type WireValue = string | number | null;
export type WirePair = [string, WireValue];
// k: a mảng, l danh sách, s tập hợp, m map, o object có field, x object chỉ có chữ mô tả. n: số phần tử thật (e bị cắt ở 50).
export type WireObject = { i: number; t: string; k: "a" | "l" | "s" | "m" | "o" | "x"; n?: number; e?: (WireValue | [WireValue, WireValue])[]; f?: WirePair[]; x?: string };
// l dòng sắp chạy (0: không có dòng nào), c [cột đầu, cột sau cuối] của phần sắp chạy trên dòng đó, d độ sâu stack,
// m tên hàm khi ngăn mới mở (kèm v: mọi biến của ngăn), n danh sách tên biến khi nó đổi, u các biến mới hoặc đổi giá trị,
// t tên luồng (khác main), s biến static, h các object đổi, o chữ vừa in, k "r" hàm sắp trả về r / "e" kết thúc,
// x exception vừa bị một khối catch bắt.
export type WireStep = { l: number; c?: [number, number]; d: number; m?: string; t?: string; v?: WirePair[]; n?: string[]; u?: WirePair[]; s?: WirePair[]; h?: WireObject[]; o?: string; k?: "r" | "e"; r?: WireValue; x?: string };
export type TraceStatus = "done" | "limit" | "time" | "error" | "compile" | "exit" | "nomain";
export type CompileError = { line: number; column: number; message: string };
export type RuntimeError = { type: string; message: string; line: number };
// partial: có lớp tracer không chèn được đầy đủ, nên có thể thiếu biến hoặc thiếu bước.
export type WireTrace = { trace: 1; status: TraceStatus; file: string; partial?: boolean; steps: WireStep[]; error?: RuntimeError; errors?: CompileError[] };

export type Frame = { name: string; line: number; vars: WirePair[] };
// Một bước đã dựng đầy đủ. line 0 = không có dòng nào sắp chạy (hàm sắp xong, hoặc chương trình đã kết thúc).
export type Snapshot = {
  line: number;
  columns?: [number, number];
  kind: "line" | "return" | "end";
  thread: string;
  frames: Frame[];
  statics: WirePair[];
  // Các object còn tới được từ biến đang sống, theo thứ tự id (thứ tự tạo ra).
  heap: WireObject[];
  out: string;
  printed: string;
  returned?: WireValue;
  caught?: string;
  opened: boolean;
};
