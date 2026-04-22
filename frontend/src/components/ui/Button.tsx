import { forwardRef, type ButtonHTMLAttributes, type ReactNode, type ElementType } from 'react';
import { Slot } from '@radix-ui/react-slot';
import { cva, type VariantProps } from 'class-variance-authority';
import { Loader2 } from 'lucide-react';
import { cn } from '../../lib/utils';

/**
 * shadcn-backed Button.
 * 기존 API(`variant`/`size`/`loading`/`fullWidth`) 100% 호환.
 * 추가: `asChild` (Radix Slot 패턴).
 */
const buttonVariants = cva(
  'inline-flex items-center justify-center gap-2 font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gray-900/20 disabled:opacity-40 disabled:pointer-events-none whitespace-nowrap',
  {
    variants: {
      variant: {
        primary: 'bg-gray-900 text-white hover:bg-gray-800 rounded-full',
        secondary: 'border border-gray-200 text-gray-700 hover:bg-gray-50 rounded-full',
        ghost: 'text-gray-500 hover:text-gray-900 hover:bg-gray-50 rounded-lg',
        danger: 'bg-red-600 text-white hover:bg-red-700 rounded-full',
      },
      size: {
        sm: 'px-3 py-1.5 text-sm',
        md: 'px-5 py-2.5 text-sm',
        lg: 'px-8 py-3.5 text-base',
      },
    },
    defaultVariants: {
      variant: 'primary',
      size: 'md',
    },
  },
);

export interface ButtonProps
  extends ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  loading?: boolean;
  fullWidth?: boolean;
  asChild?: boolean;
  children: ReactNode;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  (
    { variant, size, loading, fullWidth, disabled, asChild, className, children, ...rest },
    ref,
  ) => {
    const Comp: ElementType = asChild ? Slot : 'button';
    const isDisabled = disabled || loading;
    return (
      <Comp
        ref={ref}
        disabled={isDisabled}
        className={cn(buttonVariants({ variant, size }), fullWidth && 'w-full', className)}
        {...rest}
      >
        {loading && <Loader2 className="w-4 h-4 animate-spin" />}
        {children}
      </Comp>
    );
  },
);

Button.displayName = 'Button';
export { buttonVariants };
export default Button;
