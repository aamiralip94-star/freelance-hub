import { toast as notify } from 'sonner';
export function toast({ title, description, variant, ...options }) {
  return (variant === 'destructive' ? notify.error : notify)(title, { description, ...options });
}
export function useToast() { return { toast, dismiss: notify.dismiss }; }
