// Tên file, URL và lệnh của bộ mã một chặng MiniWallet: giao diện (phase-kit.tsx) và route tải về dùng chung.
export const phaseZipName = (phaseId: string) => `miniwallet-${phaseId}.zip`;
export const phaseKitUrl = (phaseId: string) => `/downloads/miniwallet/${phaseZipName(phaseId)}`;
export const phaseKitCommand = (phaseId: string) => `cd miniwallet-${phaseId}/starter && ./mvnw verify`;
