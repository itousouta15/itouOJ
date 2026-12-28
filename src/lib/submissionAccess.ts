import type { Session } from "@/lib/auth";

// 能否在主站查看他人的提交（程式碼、編譯錯誤、比賽中的戰績）。
// OJ_ADMIN_REQUIRE_HOST=1 時，主站會把管理員降為 USER，只留 canSignInToAdmin。
// 這裡只放行「讀取提交」；寫入與其他管理功能仍必須從後台網域登入。
export function canViewAllSubmissions(session: Session | null): boolean {
  return session?.role === "ADMIN" || session?.canSignInToAdmin === true;
}
