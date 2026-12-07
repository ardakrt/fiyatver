import {
  Activity,
  Boxes,
  Car,
  LayoutGrid,
  ListChecks,
  RefreshCw,
  ScrollText,
  Server,
  Tag,
  Users,
  type LucideIcon,
} from 'lucide-react';
import type { NavIcon } from '../_lib/nav';

export const NAV_ICON: Record<NavIcon, LucideIcon> = {
  overview: LayoutGrid,
  sync: RefreshCw,
  quality: ListChecks,
  brands: Tag,
  models: Car,
  trims: Boxes,
  users: Users,
  logs: ScrollText,
  system: Server,
};

export { Activity };
