import type { ReactNode } from "react";
import { GlassNav } from "@/components/glass/GlassNav";
import { VerticalDock } from "@/components/glass/VerticalDock";

export default function AuthenticatedAppLayout({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-dvh bg-abyss text-inkLight relative">
      <GlassNav />
      <VerticalDock />
      <main className="pt-24 pb-24 lg:pb-12 px-4 sm:px-6 lg:pl-28 lg:pr-10 mx-auto max-w-[1440px]">
        {children}
      </main>
    </div>
  );
}
