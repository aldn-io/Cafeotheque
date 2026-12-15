import type { ReactNode, SVGProps } from "react";

/**
 * Line icons from the design canvas: 24 × 24 grid, 2 px stroke, round caps.
 * Colour follows `currentColor`. Icons are decorative (aria-hidden): the
 * button or link around them carries the aria-label.
 */
type IconProps = Omit<SVGProps<SVGSVGElement>, "children"> & {
  size?: number;
  strokeWidth?: number;
};

function Icon({
  size = 22,
  strokeWidth = 2,
  children,
  ...rest
}: IconProps & { children: ReactNode }) {
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      {...rest}
    >
      {children}
    </svg>
  );
}

export const CloseIcon = (p: IconProps) => (
  <Icon {...p}>
    <path d="M6 6l12 12M18 6L6 18" />
  </Icon>
);

export const ArrowLeftIcon = (p: IconProps) => (
  <Icon size={16} {...p}>
    <path d="M19 12H5M11 6l-6 6 6 6" />
  </Icon>
);

export const ArrowRightIcon = (p: IconProps) => (
  <Icon size={18} {...p}>
    <path d="M5 12h14M13 6l6 6-6 6" />
  </Icon>
);

export const ChevronLeftIcon = (p: IconProps) => (
  <Icon size={18} {...p}>
    <path d="M15 5l-7 7 7 7" />
  </Icon>
);

export const ChevronRightIcon = (p: IconProps) => (
  <Icon size={18} {...p}>
    <path d="M9 5l7 7-7 7" />
  </Icon>
);

export const ChevronUpIcon = (p: IconProps) => (
  <Icon size={18} {...p}>
    <path d="M5 15l7-7 7 7" />
  </Icon>
);

export const TimerIcon = (p: IconProps) => (
  <Icon size={20} {...p}>
    <circle cx="12" cy="13" r="8" />
    <path d="M12 13V9M10 2h4" />
  </Icon>
);

export const PencilIcon = (p: IconProps) => (
  <Icon {...p}>
    <path d="M4 20h4L19 9l-4-4L4 16z" />
  </Icon>
);

export const SortIcon = (p: IconProps) => (
  <Icon size={16} {...p}>
    <path d="M7 4v16M3 16l4 4 4-4M17 20V4M13 8l4-4 4 4" />
  </Icon>
);

export const MinusIcon = (p: IconProps) => (
  <Icon size={20} strokeWidth={2.4} {...p}>
    <path d="M5 12h14" />
  </Icon>
);

export const PlusIcon = (p: IconProps) => (
  <Icon size={20} strokeWidth={2.4} {...p}>
    <path d="M12 5v14M5 12h14" />
  </Icon>
);

export const CheckIcon = (p: IconProps) => (
  <Icon size={18} strokeWidth={2.4} {...p}>
    <path d="M5 12.5l4.5 4.5L19 7.5" />
  </Icon>
);

/** An outline; `fill="currentColor"` fills it. */
export const StarIcon = (p: IconProps) => (
  <Icon size={16} {...p}>
    <path d="M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.8L12 16.8l-5.2 2.8 1-5.8-4.3-4.1 5.9-.8z" />
  </Icon>
);

export const DragHandleIcon = ({ size = 16, ...rest }: Omit<IconProps, "strokeWidth">) => (
  <svg
    aria-hidden="true"
    focusable="false"
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="currentColor"
    {...rest}
  >
    <circle cx="9" cy="6" r="1.6" />
    <circle cx="15" cy="6" r="1.6" />
    <circle cx="9" cy="12" r="1.6" />
    <circle cx="15" cy="12" r="1.6" />
    <circle cx="9" cy="18" r="1.6" />
    <circle cx="15" cy="18" r="1.6" />
  </svg>
);

export const icons = {
  CloseIcon,
  ArrowLeftIcon,
  ArrowRightIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  ChevronUpIcon,
  TimerIcon,
  PencilIcon,
  SortIcon,
  MinusIcon,
  PlusIcon,
  CheckIcon,
  StarIcon,
  DragHandleIcon,
} as const;
