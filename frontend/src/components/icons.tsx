/** Small stroke icons for controls. Decorative: the button carries the label. */

import type { ReactNode } from 'react'

function Icon({ children, filled = false }: { children: ReactNode; filled?: boolean }) {
  return (
    <svg
      viewBox="0 0 16 16"
      width={16}
      height={16}
      aria-hidden="true"
      fill={filled ? 'currentColor' : 'none'}
      stroke="currentColor"
      strokeWidth={1.5}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {children}
    </svg>
  )
}

export const GripIcon = () => (
  <Icon filled>
    {[4, 8, 12].flatMap((y) => [6, 10].map((x) => <circle key={`${x}${y}`} cx={x} cy={y} r={0.6} />))}
  </Icon>
)

export const PinIcon = ({ filled }: { filled?: boolean }) => (
  <Icon filled={filled}>
    <path d="M5.5 2h5M6.5 2v4L4 9h8L9.5 6V2M8 9v5" />
  </Icon>
)

export const CloseIcon = () => (
  <Icon>
    <path d="m4 4 8 8M12 4l-8 8" />
  </Icon>
)
