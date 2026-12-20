import React from 'react';
import * as Primitive from '@radix-ui/react-switch';
import { cn } from '@/lib/utils';
export const Switch = React.forwardRef(({ className, ...props }, ref) => <Primitive.Root ref={ref} className={cn('inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full bg-input data-[state=checked]:bg-primary disabled:opacity-50', className)} {...props}><Primitive.Thumb className="block h-5 w-5 rounded-full bg-background shadow transition-transform data-[state=checked]:translate-x-5 data-[state=unchecked]:translate-x-0.5" /></Primitive.Root>);
