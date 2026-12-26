"use client";

import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { SETUP_OS, type SetupOs } from "./setup";

// Ba hệ điều hành, ba tab. HTML của cả ba đã có sẵn từ server.
export function SetupTabs({ guides, names, label }: { guides: Record<SetupOs, string>; names: Record<SetupOs, string>; label: string }) {
  return (
    <Tabs defaultValue="windows" className="gap-6">
      <TabsList aria-label={label} className="h-11! w-full sm:w-96">
        {SETUP_OS.map((os) => (
          <TabsTrigger key={os} value={os} className="text-ui">
            {names[os]}
          </TabsTrigger>
        ))}
      </TabsList>
      {SETUP_OS.map((os) => (
        <TabsContent key={os} value={os} forceMount className="min-w-0 text-base data-[state=inactive]:hidden">
          <div className="prose" dangerouslySetInnerHTML={{ __html: guides[os] }} />
        </TabsContent>
      ))}
    </Tabs>
  );
}
