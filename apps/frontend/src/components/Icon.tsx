import {
  Bell,
  Bookmark,
  ChevronDown,
  ChevronUp,
  Filter,
  Folder,
  GripVertical,
  Hash,
  LayoutGrid,
  List,
  LogOut,
  MessageSquareText,
  Plus,
  Search,
  Settings,
  Users,
  X,
  type LucideIcon,
} from "lucide-react";

const icons = {
  bell: Bell,
  bookmark: Bookmark,
  "chevron-down": ChevronDown,
  "chevron-up": ChevronUp,
  close: X,
  filter: Filter,
  folder: Folder,
  grid: LayoutGrid,
  grip: GripVertical,
  hash: Hash,
  list: List,
  logout: LogOut,
  message: MessageSquareText,
  plus: Plus,
  search: Search,
  settings: Settings,
  users: Users,
} satisfies Record<string, LucideIcon>;

interface IconProps {
  name: keyof typeof icons;
  size?: number;
}

export function Icon({ name, size = 18 }: IconProps) {
  const LucideIcon = icons[name];

  return (
    <LucideIcon
      aria-hidden="true"
      className="icon"
      size={size}
      strokeWidth={1.8}
    />
  );
}
