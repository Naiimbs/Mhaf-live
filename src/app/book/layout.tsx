import { EmbedBridge } from "@/components/embed-bridge";

export default function BookLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <EmbedBridge />
      {children}
    </>
  );
}
