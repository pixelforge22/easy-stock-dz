import { motion } from 'framer-motion';

interface EasyLogoProps {
  size?: 'sm' | 'md' | 'lg';
  showText?: boolean;
  subtitle?: string;
  inverted?: boolean;
}

export function EasyLogo({
  size = 'md',
  showText = true,
  subtitle,
  inverted = false,
}: EasyLogoProps) {
  const boxSize = size === 'sm' ? 'h-8 w-8' : size === 'lg' ? 'h-11 w-11' : 'h-9 w-9';
  const textSize = size === 'sm' ? 'text-base' : size === 'lg' ? 'text-xl' : 'text-lg';

  return (
    <div className="inline-flex items-center gap-2.5 select-none">
      <motion.div
        whileHover={{ scale: 1.04 }}
        transition={{ type: 'spring', stiffness: 400, damping: 25 }}
        className={`relative flex shrink-0 items-center justify-center rounded-xl ${boxSize} ${
          inverted
            ? 'bg-amber-300 text-orange-700 shadow-sm'
            : 'bg-orange-600 text-white shadow-xs ring-1 ring-orange-500/20'
        }`}
      >
        <svg
          viewBox="0 0 32 32"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          className="h-5 w-5"
          aria-hidden="true"
        >
          {/* Minimalist precision stepped ledger lines forming an abstract "E" */}
          <rect
            x="7"
            y="8"
            width="18"
            height="3.2"
            rx="1.6"
            fill="currentColor"
          />
          <rect
            x="7"
            y="14.4"
            width="12.5"
            height="3.2"
            rx="1.6"
            fill={inverted ? '#EA580C' : '#FACC15'}
          />
          <rect
            x="7"
            y="20.8"
            width="18"
            height="3.2"
            rx="1.6"
            fill="currentColor"
          />
          <circle cx="23.4" cy="16" r="1.8" fill={inverted ? '#EA580C' : '#FACC15'} />
        </svg>
      </motion.div>

      {showText && (
        <div className="flex flex-col leading-none">
          <div className="flex items-baseline gap-1.5">
            <span
              className={`font-extrabold tracking-tight ${textSize} ${
                inverted ? 'text-white' : 'text-stone-900'
              }`}
            >
              Easy
            </span>
            <span className="rounded-md bg-amber-200/80 px-1.5 py-0.5 text-[10px] font-bold tracking-wide text-orange-800">
              سهل
            </span>
          </div>
          {subtitle && (
            <span
              className={`mt-0.5 text-[11px] font-medium ${
                inverted ? 'text-amber-100' : 'text-stone-500'
              }`}
            >
              {subtitle}
            </span>
          )}
        </div>
      )}
    </div>
  );
}
