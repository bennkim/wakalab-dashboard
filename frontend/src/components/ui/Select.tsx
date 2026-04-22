import { forwardRef, type SelectHTMLAttributes } from 'react';

interface SelectOption {
  value: string;
  label: string;
}

interface SelectProps extends Omit<SelectHTMLAttributes<HTMLSelectElement>, 'children'> {
  options: SelectOption[];
  label?: string;
  placeholder?: string;
  error?: string;
}

export const Select = forwardRef<HTMLSelectElement, SelectProps>(
  ({ options, label, placeholder, error, className = '', ...rest }, ref) => {
    return (
      <div>
        {label && <label className="block text-sm font-medium text-gray-500 mb-1.5">{label}</label>}
        <select
          ref={ref}
          className={`border rounded-lg px-3.5 py-2.5 text-sm text-gray-700 bg-white transition-colors ${
            error
              ? 'border-red-300 focus:ring-2 focus:ring-red-500/10 focus:border-red-400'
              : 'border-gray-200 focus:ring-2 focus:ring-gray-900/10 focus:border-gray-300'
          } focus:outline-none ${className}`}
          {...rest}
        >
          {placeholder && <option value="">{placeholder}</option>}
          {options.map((o) => (
            <option key={o.value} value={o.value}>{o.label}</option>
          ))}
        </select>
        {error && <p className="text-xs text-red-600 mt-1">{error}</p>}
      </div>
    );
  },
);

Select.displayName = 'Select';
export default Select;
