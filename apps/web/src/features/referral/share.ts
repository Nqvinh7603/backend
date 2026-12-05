// Link mời (05/12/2026): API trả link đầy đủ (https://steelreed.com/?ref=r-<mã>). Ở đây chỉ dựng link chia sẻ thuần
// (không SDK, không script bên thứ ba). Zalo không có link chia sẻ công khai cho web: nút Zalo dùng bảng chia sẻ của
// máy (Web Share API), máy không có thì chép link để dán vào Zalo.

export type MyReferral = {
  code: string;
  link: string;
  joined: number;
  pending: number;
  daysEarned: number;
  monthDaysLeft: number;
  monthRewardsLeft: number;
  rewardDays: number;
  monthDayCap: number;
};

export function threadsShareUrl(link: string, message: string): string {
  return `https://www.threads.net/intent/post?text=${encodeURIComponent(`${message} ${link}`)}`;
}

export function facebookShareUrl(link: string): string {
  return `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(link)}`;
}

/** Ngày thưởng còn nhận được tháng này: hết lượt (10 lời mời) thì 0 dù còn ngày. */
export function monthDaysAvailable(referral: Pick<MyReferral, "monthDaysLeft" | "monthRewardsLeft">): number {
  return referral.monthRewardsLeft > 0 ? referral.monthDaysLeft : 0;
}
