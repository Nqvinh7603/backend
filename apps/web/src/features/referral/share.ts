// Link mời (05/12/2026): API trả link đầy đủ (https://steelreed.com/?ref=r-<mã>). Ở đây chỉ dựng link chia sẻ thuần
// (không SDK, không script bên thứ ba). Zalo không có link chia sẻ công khai cho web: nút Zalo dùng bảng chia sẻ của
// máy (Web Share API), máy không có thì chép link để dán vào Zalo.

export type MyReferral = {
  code: string;
  link: string;
  joined: number;
  pending: number;
  daysEarned: number;
  daysLeft: number;
  monthRewardsLeft: number;
  rewardDays: number;
  dayCap: number;
  minQuestions: number;
  minActiveDays: number;
  windowDays: number;
};

export function threadsShareUrl(link: string, message: string): string {
  return `https://www.threads.net/intent/post?text=${encodeURIComponent(`${message} ${link}`)}`;
}

export function facebookShareUrl(link: string): string {
  return `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(link)}`;
}

/** Ngày thưởng còn nhận được (tối đa 60 ngày cả thảy); hết lượt tháng này (10 lời mời) thì 0 tới tháng sau. */
export function daysAvailable(referral: Pick<MyReferral, "daysLeft" | "monthRewardsLeft">): number {
  return referral.monthRewardsLeft > 0 ? referral.daysLeft : 0;
}
