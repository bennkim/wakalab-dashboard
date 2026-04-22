import { forwardRef, type HTMLAttributes, type ReactNode } from 'react';
import { cn } from '../../lib/utils';

type CardPadding = 'none' | 'sm' | 'md' | 'lg';

interface CardHeaderShortcut {
  title: string;
  description?: string;
  action?: ReactNode;
}

interface CardProps extends HTMLAttributes<HTMLDivElement> {
  hover?: boolean;
  padding?: CardPadding;
  header?: CardHeaderShortcut;
  children: ReactNode;
}

const paddingClasses: Record<CardPadding, string> = {
  none: '',
  sm: 'p-3',
  md: 'p-5',
  lg: 'p-6',
};

/**
 * shadcn-style Card with backward-compatible header/padding shortcut props.
 * 기존 사용처와 100% 호환되며 cn() 기반으로 className 병합.
 */
export const Card = forwardRef<HTMLDivElement, CardProps>(
  ({ hover, padding = 'md', header, className, children, ...rest }, ref) => {
    return (
      <div
        ref={ref}
        className={cn(
          'bg-white border border-gray-200/60 rounded-xl',
          paddingClasses[padding],
          hover && 'hover:shadow-md transition-shadow',
          className,
        )}
        {...rest}
      >
        {header && (
          <div className={cn('flex items-center justify-between mb-3', padding === 'none' && 'px-5 py-3')}>
            <div>
              <h3 className="text-sm font-bold text-gray-900">{header.title}</h3>
              {header.description && <p className="text-xs text-gray-500 mt-0.5">{header.description}</p>}
            </div>
            {header.action}
          </div>
        )}
        {children}
      </div>
    );
  },
);

Card.displayName = 'Card';

/* shadcn 표준 sub-components — 점진 도입용 */
export const CardHeader = forwardRef<HTMLDivElement, HTMLAttributes<HTMLDivElement>>(
  ({ className, ...props }, ref) => (
    <div ref={ref} className={cn('flex flex-col space-y-1.5 pb-4', className)} {...props} />
  ),
);
CardHeader.displayName = 'CardHeader';

export const CardTitle = forwardRef<HTMLHeadingElement, HTMLAttributes<HTMLHeadingElement>>(
  ({ className, ...props }, ref) => (
    <h3 ref={ref} className={cn('text-base font-semibold text-gray-900 leading-none', className)} {...props} />
  ),
);
CardTitle.displayName = 'CardTitle';

export const CardDescription = forwardRef<HTMLParagraphElement, HTMLAttributes<HTMLParagraphElement>>(
  ({ className, ...props }, ref) => (
    <p ref={ref} className={cn('text-xs text-gray-500', className)} {...props} />
  ),
);
CardDescription.displayName = 'CardDescription';

export const CardContent = forwardRef<HTMLDivElement, HTMLAttributes<HTMLDivElement>>(
  ({ className, ...props }, ref) => <div ref={ref} className={cn('', className)} {...props} />,
);
CardContent.displayName = 'CardContent';

export const CardFooter = forwardRef<HTMLDivElement, HTMLAttributes<HTMLDivElement>>(
  ({ className, ...props }, ref) => (
    <div ref={ref} className={cn('flex items-center pt-4', className)} {...props} />
  ),
);
CardFooter.displayName = 'CardFooter';

export default Card;
