import { Mail, MessageSquare, Phone } from "lucide-react";
import type { PreferredContactMethod } from "@/lib/types";

export function PreferredContactMethodIcon({
  method,
  className = "h-4 w-4 shrink-0",
}: {
  method: PreferredContactMethod;
  className?: string;
}) {
  if (method === "text") {
    return <MessageSquare className={className} aria-hidden="true" />;
  }
  if (method === "phone") {
    return <Phone className={className} aria-hidden="true" />;
  }
  return <Mail className={className} aria-hidden="true" />;
}
