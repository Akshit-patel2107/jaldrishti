import type { ReactNode } from "react";
import { GlassNav } from "@/components/glass/GlassNav";
import { VerticalDock } from "@/components/glass/VerticalDock";

export default function AuthenticatedAppLayout({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-dvh bg-abyss text-inkLight relative overflow-x-hidden">
      <GlassNav />
      <VerticalDock />
      <main className="pt-24 sm:pt-28 pb-28 lg:pb-12 px-4 sm:px-6 lg:pl-24 lg:pr-10 mx-auto max-w-[1440px] w-full min-w-0">
        {children}
      </main>
    </div>
  );
}
