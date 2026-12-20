import React from 'react';
import * as Primitive from '@radix-ui/react-tabs';
import { cn } from '@/lib/utils';
export const Tabs = Primitive.Root;
export const TabsList = React.forwardRef(({ className, ...props }, ref) => <Primitive.List ref={ref} className={cn('inline-flex items-center justify-center rounded-lg bg-muted p-1 text-muted-foreground', className)} {...props} />);
export const TabsTrigger = React.forwardRef(({ className, ...props }, ref) => <Primitive.Trigger ref={ref} className={cn('inline-flex items-center justify-center whitespace-nowrap rounded-md px-3 py-1.5 text-sm font-medium data-[state=active]:bg-background data-[state=active]:text-foreground data-[state=active]:shadow', className)} {...props} />);
export const TabsContent = React.forwardRef(({ className, ...props }, ref) => <Primitive.Content ref={ref} className={cn('mt-2 focus-visible:outline-none', className)} {...props} />);
