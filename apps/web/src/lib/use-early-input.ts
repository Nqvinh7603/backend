import { useEffectEvent, useImperativeHandle, useLayoutEffect, useRef, type ChangeEvent, type Ref } from "react";

type Field = HTMLInputElement | HTMLTextAreaElement;
type Controlled<T extends Field> = { value?: string | number | readonly string[]; onChange?: (event: ChangeEvent<T>) => void };

const plain = (text: string) => text.replace(/\s+/g, " ").trim();

// Ô có chữ mà state chưa biết. Chỉ khác khoảng trắng hay kiểu xuống dòng thì không tính: trình duyệt tự đổi \r\n thành \n.
export function hasEarlyText(inField: string, known: string): boolean {
  const typed = plain(inField);
  return typed !== "" && typed !== plain(known);
}

// Kiểu ô không chứa chữ người dùng gõ: không so với state.
const NOT_TEXT = new Set(["checkbox", "radio", "file", "range", "color"]);

// Chữ gõ, dán hay trình duyệt tự điền trước khi trang chạy xong (điện thoại chậm) đã nằm trong ô nhưng state chưa biết: lần vẽ kế tiếp
// React đặt ô về giá trị của state và chữ biến mất (24/12/2026: email, mật khẩu, tin tuyển dụng ở /jd/). Hook này báo cho state một
// lần lúc gắn, trước mọi lần vẽ lại (layout effect). Ô dựng ở trình duyệt thì hai giá trị luôn bằng nhau, không có gì xảy ra.
// outer: ref của nơi dùng, vẫn trỏ đúng ô.
export function useEarlyInput<T extends Field>({ value, onChange }: Controlled<T>, outer?: Ref<T>) {
  const field = useRef<T>(null);
  const report = useEffectEvent((element: T) => {
    if (value === undefined || !onChange || NOT_TEXT.has(element.type) || !hasEarlyText(element.value, String(value))) return;
    onChange({ target: element, currentTarget: element } as unknown as ChangeEvent<T>);
  });
  useLayoutEffect(() => {
    if (field.current) report(field.current);
  }, []);
  useImperativeHandle(outer, () => field.current as T, []);
  return field;
}
