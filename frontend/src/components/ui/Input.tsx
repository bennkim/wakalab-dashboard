import { forwardRef, type InputHTMLAttributes, type ReactNode } from 'react';

interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  helperText?: string;
  error?: string;
  icon?: ReactNode;
}

export const Input = forwardRef<HTMLInputElement, InputProps>(
  ({ label, helperText, error, icon, className = '', ...rest }, ref) => {
    return (
      <div className="w-full">
        {label && <label className="block text-sm font-medium text-gray-500 mb-1.5">{label}</label>}
        <div className="relative">
          {icon && (
            <div className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400">
              {icon}
            </div>
          )}
          <input
            ref={ref}
            className={`w-full border rounded-lg px-3.5 py-2.5 text-sm text-gray-700 transition-colors ${
              icon ? 'pl-9' : ''
            } ${
              error
                ? 'border-red-300 focus:ring-2 focus:ring-red-500/10 focus:border-red-400'
                : 'border-gray-200 focus:ring-2 focus:ring-gray-900/10 focus:border-gray-300'
            } focus:outline-none ${className}`}
            {...rest}
          />
        </div>
        {error && <p className="text-xs text-red-600 mt-1">{error}</p>}
        {!error && helperText && <p className="text-xs text-gray-400 mt-1">{helperText}</p>}
      </div>
    );
  },
);

Input.displayName = 'Input';
export default Input;
