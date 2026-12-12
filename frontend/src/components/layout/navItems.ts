import {
  BookOpen,
  Inbox,
  KanbanSquare,
  LineChart,
  type LucideIcon,
  Mic,
  MessageSquare,
  Settings,
  Sparkles,
  TrendingUp,
  Wallet,
} from "lucide-react";

export interface NavItem {
  label: string;
  to: string;
  icon: LucideIcon;
}

// ui-spec mục 3 — thứ tự và tên mục sidebar cố định.
export const NAV_ITEMS: NavItem[] = [
  { label: "Hôm nay", to: "/", icon: Sparkles },
  { label: "Inbox", to: "/jobs", icon: Inbox },
  { label: "Tracker", to: "/tracker", icon: KanbanSquare },
  { label: "Thị trường", to: "/market", icon: TrendingUp },
  { label: "Lương", to: "/salary", icon: Wallet },
  { label: "Câu chuyện", to: "/stories", icon: BookOpen },
  { label: "Phỏng vấn", to: "/interview", icon: MessageSquare },
  { label: "Mock interview", to: "/mock", icon: Mic },
  { label: "Tiến độ của tôi", to: "/me", icon: LineChart },
  { label: "Cài đặt", to: "/settings", icon: Settings },
];
