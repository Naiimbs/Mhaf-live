import { EmbedBridge } from "@/components/embed-bridge";
import { BookingLanguageProvider } from "@/lib/i18n/booking-language";

export default function BookLayout({ children }: { children: React.ReactNode }) {
  return (
    <BookingLanguageProvider>
      <EmbedBridge />
      {children}
    </BookingLanguageProvider>
  );
}
