import {
  ArrowLeft,
  ArrowUpRight,
  Check,
  CircleCheck,
  CircleHelp,
  Flower2,
  Gift,
  Heart,
  Leaf,
  LockKeyhole,
  Mail,
  Menu,
  Minus,
  Pencil,
  PackageCheck,
  Plus,
  QrCode,
  RefreshCw,
  Search,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Star,
  Truck,
  Trash2,
  UserRound,
  X,
  type LucideIcon,
} from "lucide-react";

const icons = {
  arrowLeft: ArrowLeft,
  arrowUpRight: ArrowUpRight,
  check: Check,
  circleCheck: CircleCheck,
  circleHelp: CircleHelp,
  flower: Flower2,
  gift: Gift,
  heart: Heart,
  leaf: Leaf,
  lock: LockKeyhole,
  mail: Mail,
  menu: Menu,
  minus: Minus,
  edit: Pencil,
  package: PackageCheck,
  plus: Plus,
  qrCode: QrCode,
  refresh: RefreshCw,
  search: Search,
  shield: ShieldCheck,
  bag: ShoppingBag,
  sparkles: Sparkles,
  star: Star,
  truck: Truck,
  trash: Trash2,
  user: UserRound,
  close: X,
} satisfies Record<string, LucideIcon>;

export type IconName = keyof typeof icons;

export function Icon({
  name,
  size = 18,
  strokeWidth = 1.7,
  className,
}: {
  name: IconName;
  size?: number;
  strokeWidth?: number;
  className?: string;
}) {
  const Component = icons[name];
  return <Component aria-hidden="true" focusable="false" className={className ? `ui-icon ${className}` : "ui-icon"} size={size} strokeWidth={strokeWidth} />;
}
