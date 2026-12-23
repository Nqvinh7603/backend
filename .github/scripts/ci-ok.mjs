// Phán quyết của ci-ok từ toJSON(needs). Đỏ khi có job lỗi hay bị huỷ, khi changes không xanh, hoặc khi một job test mà kế
// hoạch (ci-plan.sh) bảo phải chạy lại không xanh, vd. bị bỏ qua. tested = các app vừa test xanh trong chính lần chạy này.
export const TEST_JOBS = { web: "web-check", api: "api-test", runner: "runner-test" };

export function verdict(needs) {
  const errors = [];
  const bad = Object.keys(needs).filter((job) => needs[job].result !== "success" && needs[job].result !== "skipped");
  if (bad.length) errors.push(`failed or cancelled: ${bad.join(", ")}`);
  if (needs.changes?.result !== "success") errors.push("changes did not succeed");
  const tested = [];
  for (const [app, job] of Object.entries(TEST_JOBS)) {
    const plan = needs.changes?.outputs?.[`${app}_tests`];
    const result = needs[job]?.result;
    if (plan === "run" && result === "success") tested.push(app);
    else if (!((plan === "none" || plan === "proven") && result === "skipped")) errors.push(`${job} is "${result}" but the plan says "${plan}"`);
  }
  return { errors, tested: errors.length ? [] : tested };
}
