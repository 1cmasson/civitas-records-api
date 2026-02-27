"use client";

import * as React from "react";
import { cn } from "@/lib/utils";

interface CheckboxProps extends Omit<React.InputHTMLAttributes<HTMLInputElement>, "type"> {
  label?: string;
}

const Checkbox = React.forwardRef<HTMLInputElement, CheckboxProps>(
  ({ className, label, id, ...props }, ref) => {
    const innerId = id || React.useId();
    return (
      <div className="flex items-center space-x-2">
        <input
          type="checkbox"
          ref={ref}
          id={innerId}
          className={cn(
            "h-4 w-4 rounded border border-input text-primary focus:ring-2 focus:ring-ring",
            className
          )}
          {...props}
        />
        {label && (
          <label htmlFor={innerId} className="text-sm font-medium leading-none cursor-pointer">
            {label}
          </label>
        )}
      </div>
    );
  }
);
Checkbox.displayName = "Checkbox";

export { Checkbox };
